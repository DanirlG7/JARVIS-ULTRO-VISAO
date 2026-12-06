package com.danirlg7.core.integrations.telegram;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Service
public class TelegramClient {

    public record TelegramMessage(
            long messageId,
            String chatId,
            Long senderId,
            boolean senderIsBot,
            String text
    ) {
    }

    public record TelegramUpdate(
            long updateId,
            TelegramMessage message
    ) {
    }

    private static final Logger log = LoggerFactory.getLogger(TelegramClient.class);
    private static final List<String> ALLOWED_UPDATES = List.of("message");

    private final TelegramProperties properties;
    private final RestClient sendRestClient;
    private final RestClient pollRestClient;

    @Autowired
    public TelegramClient(TelegramProperties properties, RestClient.Builder baseBuilder) {
        this.properties = properties;
        String baseUrl = properties.getNormalizedBaseUrl();
        int sendTimeout = properties.getBoundedSendTimeoutSeconds();
        int pollReadTimeout = properties.getBoundedPollTimeoutSeconds() + 10;

        this.sendRestClient = buildClient(baseBuilder, baseUrl, sendTimeout);
        this.pollRestClient = buildClient(baseBuilder, baseUrl, pollReadTimeout);
    }

    TelegramClient(TelegramProperties properties, RestClient sendRestClient, RestClient pollRestClient) {
        this.properties = properties;
        this.sendRestClient = sendRestClient;
        this.pollRestClient = pollRestClient;
    }

    public void sendMessage(String chatId, String text) {
        if (!properties.hasValidToken()) {
            throw new TelegramClientException("TELEGRAM_BOT_TOKEN nao configurado", 503, false);
        }
        if (!TelegramProperties.isValidChatIdFormat(chatId)) {
            throw new TelegramClientException("TELEGRAM_CHAT_ID invalido", 400, false);
        }
        if (text == null || text.isBlank()) {
            throw new TelegramClientException("Mensagem vazia para envio ao Telegram", 400, false);
        }

        String token = properties.getBotToken().trim();
        String targetChat = chatId.trim();
        List<String> chunks = splitMessage(text, properties.getBoundedMaxMessageLength());

        for (String chunk : chunks) {
            Map<String, Object> body = Map.of(
                    "chat_id", targetChat,
                    "text", chunk
            );
            JsonNode response = executePost(sendRestClient, token, "sendMessage", body);
            if (response == null || !response.path("ok").asBoolean(false)) {
                String desc = response == null ? "resposta vazia" : sanitizeSecrets(response.path("description").asText("erro"), token);
                throw new TelegramClientException("Falha no Telegram sendMessage: " + desc, 502, false);
            }
        }
    }

    public List<TelegramUpdate> getUpdates(long offset, int timeoutSeconds) {
        if (!properties.hasValidToken()) {
            throw new TelegramClientException("TELEGRAM_BOT_TOKEN nao configurado", 503, false);
        }

        String token = properties.getBotToken().trim();
        int boundedTimeout = Math.max(0, Math.min(30, timeoutSeconds));
        Map<String, Object> body = Map.of(
                "offset", Math.max(0L, offset),
                "timeout", boundedTimeout,
                "allowed_updates", ALLOWED_UPDATES
        );

        JsonNode response = executePost(pollRestClient, token, "getUpdates", body);
        if (response == null || !response.path("ok").asBoolean(false)) {
            String desc = response == null ? "resposta vazia" : sanitizeSecrets(response.path("description").asText("erro"), token);
            throw new TelegramClientException("Falha no Telegram getUpdates: " + desc, 502, false);
        }

        JsonNode result = response.path("result");
        if (!result.isArray()) {
            return List.of();
        }

        List<TelegramUpdate> updates = new ArrayList<>();
        for (JsonNode item : result) {
            if (!item.hasNonNull("update_id")) {
                continue;
            }
            long updateId = item.get("update_id").asLong();
            TelegramMessage message = parseMessage(item.get("message"));
            updates.add(new TelegramUpdate(updateId, message));
        }
        return updates;
    }

    private JsonNode executePost(RestClient client, String token, String method, Map<String, Object> body) {
        try {
            return client.post()
                    .uri("/bot" + token + "/" + method)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(JsonNode.class);
        } catch (RestClientResponseException ex) {
            int status = ex.getStatusCode().value();
            String safeMsg = sanitizeSecrets(ex.getMessage(), token);
            log.warn("Telegram API HTTP error: method={}, status={}, detail={}", method, status, safeMsg);
            throw new TelegramClientException("Telegram API retornou HTTP " + status, status, status == 504);
        } catch (ResourceAccessException ex) {
            Throwable root = ex.getMostSpecificCause() != null ? ex.getMostSpecificCause() : ex;
            String safeDetail = sanitizeSecrets(root.getClass().getSimpleName() + ": " + root.getMessage(), token);
            log.warn("Telegram API timeout/rede: method={}, detail={}", method, safeDetail);
            throw new TelegramClientException("Timeout ou falha de rede na API do Telegram", null, true);
        } catch (RestClientException ex) {
            String safeDetail = sanitizeSecrets(ex.getClass().getSimpleName() + ": " + ex.getMessage(), token);
            log.warn("Telegram API erro de comunicacao: method={}, detail={}", method, safeDetail);
            throw new TelegramClientException("Falha de comunicacao com API do Telegram", 502, false);
        }
    }

    private static TelegramMessage parseMessage(JsonNode msgNode) {
        if (msgNode == null || msgNode.isNull() || !msgNode.isObject()) {
            return null;
        }
        JsonNode chatNode = msgNode.get("chat");
        if (chatNode == null || !chatNode.hasNonNull("id")) {
            return null;
        }
        long messageId = msgNode.path("message_id").asLong(0L);
        String chatId = chatNode.get("id").asText();
        JsonNode fromNode = msgNode.get("from");
        Long senderId = (fromNode != null && fromNode.hasNonNull("id")) ? fromNode.get("id").asLong() : null;
        boolean senderIsBot = fromNode != null && fromNode.path("is_bot").asBoolean(false);
        String text = msgNode.hasNonNull("text") ? msgNode.get("text").asText() : null;
        return new TelegramMessage(messageId, chatId, senderId, senderIsBot, text);
    }

    static List<String> splitMessage(String text, int maxLength) {
        String normalized = text.trim();
        int limit = Math.max(200, Math.min(4096, maxLength));
        if (normalized.length() <= limit) {
            return List.of(normalized);
        }

        List<String> chunks = new ArrayList<>();
        int start = 0;
        while (start < normalized.length()) {
            int remaining = normalized.length() - start;
            if (remaining <= limit) {
                chunks.add(normalized.substring(start).trim());
                break;
            }
            int end = start + limit;
            int minSplit = start + (limit / 2);
            int newlineBreak = normalized.lastIndexOf('\n', end);
            int spaceBreak = normalized.lastIndexOf(' ', end);
            int splitAt = (newlineBreak >= minSplit) ? newlineBreak
                    : (spaceBreak >= minSplit ? spaceBreak : end);

            String part = normalized.substring(start, splitAt).trim();
            if (!part.isEmpty()) {
                chunks.add(part);
            }
            start = splitAt;
            while (start < normalized.length() && Character.isWhitespace(normalized.charAt(start))) {
                start++;
            }
        }
        return chunks;
    }

    static String sanitizeSecrets(String raw, String botToken) {
        if (raw == null || raw.isBlank()) {
            return "none";
        }
        String sanitized = raw.replace('\r', ' ').replace('\n', ' ');
        if (botToken != null && !botToken.isBlank()) {
            sanitized = sanitized.replace(botToken.trim(), "[REDACTED]");
        }
        sanitized = sanitized
                .replaceAll("(?i)(/bot)[^/\\s?]+", "$1[REDACTED]")
                .replaceAll("\\b\\d{6,12}(?::|%3A)[A-Za-z0-9_-]{20,}\\b", "[REDACTED]")
                .trim();
        if (sanitized.length() > 180) {
            sanitized = sanitized.substring(0, 180) + "...";
        }
        return sanitized;
    }

    private static RestClient buildClient(RestClient.Builder baseBuilder, String baseUrl, int readTimeoutSeconds) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(Math.max(1, readTimeoutSeconds)));
        return baseBuilder.clone()
                .baseUrl(baseUrl)
                .requestFactory(factory)
                .build();
    }
}
