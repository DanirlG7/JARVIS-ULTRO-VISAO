package com.danirlg7.core.integrations.gmail;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Cliente Gmail API estritamente read-only (OAuth2 refresh_token + GET messages).
 * Nunca envia mensagens, nao altera labels e nao loga tokens ou segredos OAuth.
 */
@Service
public class GmailClient {

    public record GmailMessage(
            String id,
            String from,
            String subject,
            String dateHeader,
            String snippet,
            String bodyText
    ) {
    }

    public static class GmailClientException extends RuntimeException {
        private final Integer httpStatus;
        private final boolean timeout;

        public GmailClientException(String message, Integer httpStatus, boolean timeout) {
            super(message);
            this.httpStatus = httpStatus;
            this.timeout = timeout;
        }

        public Integer getHttpStatus() {
            return httpStatus;
        }

        public boolean isTimeout() {
            return timeout;
        }
    }

    private static final Logger log = LoggerFactory.getLogger(GmailClient.class);
    private static final Pattern SAFE_MESSAGE_ID = Pattern.compile("^[A-Za-z0-9_-]{1,128}$");
    private static final int MAX_BODY_CHARS = 2500;

    private final GmailProperties properties;
    private final ObjectMapper objectMapper;
    private final RestClient restClient;

    @Autowired
    public GmailClient(
            GmailProperties properties,
            ObjectMapper objectMapper,
            RestClient.Builder restClientBuilder
    ) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        int timeout = properties.getBoundedTimeoutSeconds();
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(Math.min(10, timeout)));
        factory.setReadTimeout(Duration.ofSeconds(timeout));
        this.restClient = restClientBuilder.clone().requestFactory(factory).build();
    }

    GmailClient(GmailProperties properties, ObjectMapper objectMapper, RestClient restClient) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.restClient = restClient;
    }

    public boolean isConfigured() {
        return properties.isConfigured(objectMapper);
    }

    public List<GmailMessage> fetchMessages(String queryOverride, Integer maxResultsOverride) {
        GmailProperties.ResolvedCredentials creds = properties.resolveCredentials(objectMapper)
                .orElseThrow(() -> new GmailClientException("Credenciais Gmail read-only nao configuradas", 503, false));

        String accessToken = exchangeRefreshToken(creds);
        String query = (queryOverride == null || queryOverride.isBlank())
                ? properties.getQuery()
                : queryOverride.trim();
        int maxResults = maxResultsOverride == null
                ? properties.getBoundedMaxResults()
                : Math.max(1, Math.min(15, maxResultsOverride));

        String apiBase = properties.getNormalizedApiBaseUrl();
        JsonNode listResponse;
        try {
            listResponse = restClient.get()
                    .uri(apiBase + "/gmail/v1/users/me/messages?q={q}&maxResults={maxResults}", query, maxResults)
                    .header("Authorization", "Bearer " + accessToken)
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .body(JsonNode.class);
        } catch (RestClientResponseException ex) {
            throw mapHttpError("listMessages", ex, creds, accessToken);
        } catch (ResourceAccessException ex) {
            throw mapNetworkError("listMessages", ex, creds, accessToken);
        } catch (RestClientException ex) {
            throw mapClientError("listMessages", ex, creds, accessToken);
        }

        if (listResponse == null || !listResponse.path("messages").isArray()) {
            return List.of();
        }

        List<GmailMessage> messages = new ArrayList<>();
        for (JsonNode ref : listResponse.path("messages")) {
            String id = ref.path("id").asText("").trim();
            if (id.isEmpty() || !SAFE_MESSAGE_ID.matcher(id).matches()) {
                continue;
            }
            messages.add(fetchMessageDetail(apiBase, accessToken, creds, id));
        }
        return messages;
    }

    private GmailMessage fetchMessageDetail(
            String apiBase,
            String accessToken,
            GmailProperties.ResolvedCredentials creds,
            String messageId
    ) {
        JsonNode detail;
        try {
            detail = restClient.get()
                    .uri(apiBase + "/gmail/v1/users/me/messages/{id}?format=full", messageId)
                    .header("Authorization", "Bearer " + accessToken)
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .body(JsonNode.class);
        } catch (RestClientResponseException ex) {
            throw mapHttpError("getMessage", ex, creds, accessToken);
        } catch (ResourceAccessException ex) {
            throw mapNetworkError("getMessage", ex, creds, accessToken);
        } catch (RestClientException ex) {
            throw mapClientError("getMessage", ex, creds, accessToken);
        }

        if (detail == null) {
            throw new GmailClientException("Resposta vazia ao ler mensagem Gmail", 502, false);
        }

        JsonNode payload = detail.path("payload");
        String from = extractHeader(payload, "From");
        String subject = extractHeader(payload, "Subject");
        String dateHeader = extractHeader(payload, "Date");
        String snippet = detail.path("snippet").asText("").trim();
        String bodyText = extractBodyText(payload);
        if (bodyText.isBlank()) {
            bodyText = snippet;
        }
        if (bodyText.length() > MAX_BODY_CHARS) {
            bodyText = bodyText.substring(0, MAX_BODY_CHARS);
        }

        return new GmailMessage(messageId, from, subject, dateHeader, snippet, bodyText);
    }

    private String exchangeRefreshToken(GmailProperties.ResolvedCredentials creds) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("client_id", creds.clientId());
        form.add("client_secret", creds.clientSecret());
        form.add("refresh_token", creds.refreshToken());
        form.add("grant_type", "refresh_token");

        try {
            JsonNode tokenResp = restClient.post()
                    .uri(properties.getNormalizedOauthTokenUrl())
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(form)
                    .retrieve()
                    .body(JsonNode.class);

            String accessToken = tokenResp == null ? "" : tokenResp.path("access_token").asText("").trim();
            if (accessToken.isBlank()) {
                throw new GmailClientException("OAuth2 Gmail nao retornou access_token", 502, false);
            }
            return accessToken;
        } catch (RestClientResponseException ex) {
            throw mapHttpError("oauthToken", ex, creds, null);
        } catch (ResourceAccessException ex) {
            throw mapNetworkError("oauthToken", ex, creds, null);
        } catch (RestClientException ex) {
            throw mapClientError("oauthToken", ex, creds, null);
        }
    }

    private GmailClientException mapHttpError(
            String op,
            RestClientResponseException ex,
            GmailProperties.ResolvedCredentials creds,
            String accessToken
    ) {
        int status = ex.getStatusCode().value();
        log.warn("Gmail API HTTP error: op={}, status={}, detail={}",
                op, status, sanitizeSecrets(ex.getMessage(), creds, accessToken));
        return new GmailClientException("Gmail API retornou HTTP " + status, status, status == 504);
    }

    private GmailClientException mapNetworkError(
            String op,
            ResourceAccessException ex,
            GmailProperties.ResolvedCredentials creds,
            String accessToken
    ) {
        log.warn("Gmail API timeout/rede: op={}, detail={}",
                op, sanitizeSecrets(ex.getMessage(), creds, accessToken));
        return new GmailClientException("Timeout ou falha de rede na Gmail API", null, true);
    }

    private GmailClientException mapClientError(
            String op,
            RestClientException ex,
            GmailProperties.ResolvedCredentials creds,
            String accessToken
    ) {
        log.warn("Gmail API client error: op={}, detail={}",
                op, sanitizeSecrets(ex.getMessage(), creds, accessToken));
        return new GmailClientException("Falha de comunicacao com Gmail API", 502, false);
    }

    private static String extractHeader(JsonNode payload, String headerName) {
        JsonNode headers = payload.path("headers");
        if (!headers.isArray()) {
            return "";
        }
        for (JsonNode h : headers) {
            if (headerName.equalsIgnoreCase(h.path("name").asText(""))) {
                return h.path("value").asText("").trim();
            }
        }
        return "";
    }

    private static String extractBodyText(JsonNode part) {
        if (part == null || part.isMissingNode() || part.isNull()) {
            return "";
        }
        String mimeType = part.path("mimeType").asText("").toLowerCase(Locale.ROOT);
        String encodedBody = part.path("body").path("data").asText("");
        if ("text/plain".equals(mimeType) && !encodedBody.isBlank()) {
            return decodeBase64Url(encodedBody);
        }

        StringBuilder plain = new StringBuilder();
        StringBuilder html = new StringBuilder();
        JsonNode parts = part.path("parts");
        if (parts.isArray()) {
            for (JsonNode child : parts) {
                String childMime = child.path("mimeType").asText("").toLowerCase(Locale.ROOT);
                String text = extractBodyText(child);
                if (!text.isBlank()) {
                    if (childMime.contains("html")) {
                        if (!html.isEmpty()) html.append('\n');
                        html.append(text);
                    } else {
                        if (!plain.isEmpty()) plain.append('\n');
                        plain.append(text);
                    }
                }
            }
        }
        if (!plain.isEmpty()) {
            return plain.toString().trim();
        }
        if (!html.isEmpty()) {
            return html.toString().trim();
        }
        if (!encodedBody.isBlank()) {
            String decoded = decodeBase64Url(encodedBody);
            if ("text/html".equals(mimeType)) {
                return decoded.replaceAll("<[^>]+>", " ").replaceAll("\\s+", " ").trim();
            }
            return decoded;
        }
        return "";
    }

    private static String decodeBase64Url(String raw) {
        try {
            byte[] bytes = Base64.getUrlDecoder().decode(raw.trim());
            return new String(bytes, StandardCharsets.UTF_8).trim();
        } catch (IllegalArgumentException ex) {
            return "";
        }
    }

    static String sanitizeSecrets(
            String raw,
            GmailProperties.ResolvedCredentials creds,
            String accessToken
    ) {
        if (raw == null || raw.isBlank()) {
            return "none";
        }
        String sanitized = raw.replace('\r', ' ').replace('\n', ' ');
        if (creds != null) {
            if (creds.clientSecret() != null && !creds.clientSecret().isBlank()) {
                sanitized = sanitized.replace(creds.clientSecret(), "[REDACTED]");
            }
            if (creds.refreshToken() != null && !creds.refreshToken().isBlank()) {
                sanitized = sanitized.replace(creds.refreshToken(), "[REDACTED]");
            }
        }
        if (accessToken != null && !accessToken.isBlank()) {
            sanitized = sanitized.replace(accessToken, "[REDACTED]");
        }
        sanitized = sanitized
                .replaceAll("ya29\\.[0-9A-Za-z_.-]{10,}", "[REDACTED]")
                .replaceAll("(?i)(authorization|bearer|refresh_token|client_secret|access_token)\\s*[:=]?\\s*\\S+", "$1=[REDACTED]")
                .trim();
        if (sanitized.length() > 160) {
            sanitized = sanitized.substring(0, 160) + "...";
        }
        return sanitized;
    }
}
