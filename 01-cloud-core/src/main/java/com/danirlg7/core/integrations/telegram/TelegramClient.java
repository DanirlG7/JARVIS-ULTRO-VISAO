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

    public record TelegramCallbackQuery(
            String id,
            String chatId,
            Long senderId,
            String data
    ) {
    }

    public record TelegramUpdate(
            long updateId,
            TelegramMessage message,
            TelegramCallbackQuery callbackQuery
    ) {
        public TelegramUpdate(long updateId, TelegramMessage message) {
            this(updateId, message, null);
        }
    }

    public record InlineButton(
            String text,
            String url,
            String callbackData
    ) {
        public static final int MAX_CALLBACK_DATA_BYTES = 64;

        public InlineButton {
            if (text == null || text.isBlank()) {
                throw new IllegalArgumentException("Texto do botao Telegram obrigatorio");
            }
            boolean hasUrl = url != null && !url.isBlank();
            boolean hasCb = callbackData != null && !callbackData.isBlank();
            if (hasUrl == hasCb) {
                throw new IllegalArgumentException("Botao Telegram exige exatamente um entre url ou callbackData");
            }
            if (hasCb && callbackData.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > MAX_CALLBACK_DATA_BYTES) {
                throw new IllegalArgumentException("callback_data excede limite de " + MAX_CALLBACK_DATA_BYTES + " bytes (trava 15)");
            }
        }

        public static InlineButton urlButton(String text, String url) {
            return new InlineButton(text, url, null);
        }

        public static InlineButton callbackButton(String text, String callbackData) {
            return new InlineButton(text, null, callbackData);
        }

        Map<String, Object> toTelegramMap() {
            if (url != null && !url.isBlank()) {
                return Map.of("text", text, "url", url);
            }
            return Map.of("text", text, "callback_data", callbackData);
        }
    }

    private static final Logger log = LoggerFactory.getLogger(TelegramClient.class);
    private static final List<String> ALLOWED_UPDATES = List.of("message", "callback_query");
    private static final int TELEGRAM_HARD_LIMIT = 4096;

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
        validateSendInputs(chatId, text);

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

    /**
     * Envia mensagem formatada em HTML (parse_mode=HTML) com teclado inline opcional (trava 15).
     * Conteudo dinamico de vagas deve ser escapado com escapeHtml() antes de montar as tags.
     * Se exceder o limite de 4096 chars, trunca com seguranca sem quebrar tags HTML.
     */
    public void sendHtmlMessage(String chatId, String htmlText, List<List<InlineButton>> inlineKeyboard) {
        validateSendInputs(chatId, htmlText);

        String token = properties.getBotToken().trim();
        String targetChat = chatId.trim();
        int limit = Math.min(TELEGRAM_HARD_LIMIT, properties.getBoundedMaxMessageLength());
        String safeHtml = truncateHtmlSafely(htmlText.trim(), limit);

        Map<String, Object> body = new java.util.LinkedHashMap<>();
        body.put("chat_id", targetChat);
        body.put("text", safeHtml);
        body.put("parse_mode", "HTML");
        body.put("disable_web_page_preview", true);

        if (inlineKeyboard != null && !inlineKeyboard.isEmpty()) {
            List<List<Map<String, Object>>> rows = new ArrayList<>();
            for (List<InlineButton> row : inlineKeyboard) {
                if (row == null || row.isEmpty()) {
                    continue;
                }
                List<Map<String, Object>> mappedRow = new ArrayList<>();
                for (InlineButton btn : row) {
                    if (btn != null) {
                        mappedRow.add(btn.toTelegramMap());
                    }
                }
                if (!mappedRow.isEmpty()) {
                    rows.add(mappedRow);
                }
            }
            if (!rows.isEmpty()) {
                body.put("reply_markup", Map.of("inline_keyboard", rows));
            }
        }

        JsonNode response = executePost(sendRestClient, token, "sendMessage", body);
        if (response == null || !response.path("ok").asBoolean(false)) {
            String desc = response == null ? "resposta vazia" : sanitizeSecrets(response.path("description").asText("erro"), token);
            throw new TelegramClientException("Falha no Telegram sendMessage HTML: " + desc, 502, false);
        }
    }

    public static String escapeHtml(String raw) {
        if (raw == null || raw.isEmpty()) {
            return "";
        }
        return raw.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;");
    }

    /**
     * Trunca HTML mantendo tags balanceadas e respeitando maxLength (<= 4096).
     */
    static String truncateHtmlSafely(String html, int maxLength) {
        int limit = Math.max(64, Math.min(TELEGRAM_HARD_LIMIT, maxLength));
        if (html == null || html.length() <= limit) {
            return html != null ? html : "";
        }
        int cut = limit - 3;
        // Nao cortar dentro de uma tag (<...>) ou entidade (&...;)
        int lastLt = html.lastIndexOf('<', cut);
        int lastGt = html.lastIndexOf('>', cut);
        if (lastLt > lastGt) {
            cut = lastLt;
        }
        int lastAmp = html.lastIndexOf('&', cut);
        int lastSemi = html.lastIndexOf(';', cut);
        if (lastAmp > lastSemi && (cut - lastAmp) < 10) {
            cut = lastAmp;
        }
        String prefix = html.substring(0, Math.max(0, cut)).trim();
        java.util.Deque<String> openTags = new java.util.ArrayDeque<>();
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("<(/?)([a-zA-Z0-9]+)(?:\\s[^>]*)?>").matcher(prefix);
        while (m.find()) {
            boolean closing = "/".equals(m.group(1));
            String tag = m.group(2).toLowerCase(java.util.Locale.ROOT);
            if (!closing) {
                openTags.push(tag);
            } else if (!openTags.isEmpty() && openTags.peek().equals(tag)) {
                openTags.pop();
            }
        }
        StringBuilder closingSuffix = new StringBuilder("...");
        while (!openTags.isEmpty()) {
            closingSuffix.append("</").append(openTags.pop()).append('>');
        }
        int maxPrefixLen = Math.max(0, limit - closingSuffix.length());
        if (prefix.length() > maxPrefixLen) {
            prefix = prefix.substring(0, maxPrefixLen);
            int lt = prefix.lastIndexOf('<');
            int gt = prefix.lastIndexOf('>');
            if (lt > gt) {
                prefix = prefix.substring(0, lt);
            }
        }
        return prefix + closingSuffix;
    }

    private void validateSendInputs(String chatId, String text) {
        if (!properties.hasValidToken()) {
            throw new TelegramClientException("TELEGRAM_BOT_TOKEN nao configurado", 503, false);
        }
        if (!TelegramProperties.isValidChatIdFormat(chatId)) {
            throw new TelegramClientException("TELEGRAM_CHAT_ID invalido", 400, false);
        }
        if (text == null || text.isBlank()) {
            throw new TelegramClientException("Mensagem vazia para envio ao Telegram", 400, false);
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
            TelegramCallbackQuery callbackQuery = parseCallbackQuery(item.get("callback_query"));
            updates.add(new TelegramUpdate(updateId, message, callbackQuery));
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

    private static TelegramCallbackQuery parseCallbackQuery(JsonNode cbNode) {
        if (cbNode == null || cbNode.isNull() || !cbNode.isObject()) {
            return null;
        }
        String id = cbNode.hasNonNull("id") ? cbNode.get("id").asText() : null;
        JsonNode fromNode = cbNode.get("from");
        Long senderId = (fromNode != null && fromNode.hasNonNull("id")) ? fromNode.get("id").asLong() : null;
        JsonNode msgNode = cbNode.get("message");
        String chatId = (msgNode != null && msgNode.has("chat") && msgNode.get("chat").hasNonNull("id"))
                ? msgNode.get("chat").get("id").asText()
                : null;
        String data = cbNode.hasNonNull("data") ? cbNode.get("data").asText() : null;
        return new TelegramCallbackQuery(id, chatId, senderId, data);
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
        return com.danirlg7.core.security.SecretMasker.mask(raw, 180, botToken);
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
