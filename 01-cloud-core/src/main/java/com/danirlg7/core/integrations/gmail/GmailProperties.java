package com.danirlg7.core.integrations.gmail;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.boot.context.properties.ConfigurationProperties;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

@ConfigurationProperties(prefix = "app.gmail")
public class GmailProperties {

    private static final Set<String> PLACEHOLDERS = Set.of(
            "",
            "changeme",
            "seu-client-id",
            "seu-client-secret",
            "seu-refresh-token"
    );

    public record ResolvedCredentials(String clientId, String clientSecret, String refreshToken) {
    }

    private boolean enabled = false;
    private String clientId = "";
    private String clientSecret = "";
    private String refreshToken = "";
    private String credentialsFile = "/app/vault/gmail_credentials.json";
    private String tokenFile = "/app/vault/gmail_token.json";
    private String oauthTokenUrl = "https://oauth2.googleapis.com/token";
    private String apiBaseUrl = "https://gmail.googleapis.com";
    private String query = "is:unread newer_than:3d";
    private int maxResults = 5;
    private long pollIntervalMs = 1_800_000L;
    private long pollInitialDelayMs = 180_000L;
    private int timeoutSeconds = 20;

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public String getClientId() {
        return clientId;
    }

    public void setClientId(String clientId) {
        this.clientId = clientId;
    }

    public String getClientSecret() {
        return clientSecret;
    }

    public void setClientSecret(String clientSecret) {
        this.clientSecret = clientSecret;
    }

    public String getRefreshToken() {
        return refreshToken;
    }

    public void setRefreshToken(String refreshToken) {
        this.refreshToken = refreshToken;
    }

    public String getCredentialsFile() {
        return credentialsFile;
    }

    public void setCredentialsFile(String credentialsFile) {
        this.credentialsFile = credentialsFile;
    }

    public String getTokenFile() {
        return tokenFile;
    }

    public void setTokenFile(String tokenFile) {
        this.tokenFile = tokenFile;
    }

    public String getOauthTokenUrl() {
        return oauthTokenUrl;
    }

    public void setOauthTokenUrl(String oauthTokenUrl) {
        this.oauthTokenUrl = oauthTokenUrl;
    }

    public String getApiBaseUrl() {
        return apiBaseUrl;
    }

    public void setApiBaseUrl(String apiBaseUrl) {
        this.apiBaseUrl = apiBaseUrl;
    }

    public String getQuery() {
        return query;
    }

    public void setQuery(String query) {
        this.query = query;
    }

    public int getMaxResults() {
        return maxResults;
    }

    public void setMaxResults(int maxResults) {
        this.maxResults = maxResults;
    }

    public long getPollIntervalMs() {
        return pollIntervalMs;
    }

    public void setPollIntervalMs(long pollIntervalMs) {
        this.pollIntervalMs = pollIntervalMs;
    }

    public long getPollInitialDelayMs() {
        return pollInitialDelayMs;
    }

    public void setPollInitialDelayMs(long pollInitialDelayMs) {
        this.pollInitialDelayMs = pollInitialDelayMs;
    }

    public int getTimeoutSeconds() {
        return timeoutSeconds;
    }

    public void setTimeoutSeconds(int timeoutSeconds) {
        this.timeoutSeconds = timeoutSeconds;
    }

    public int getBoundedMaxResults() {
        return Math.max(1, Math.min(15, maxResults));
    }

    public int getBoundedTimeoutSeconds() {
        return Math.max(2, Math.min(60, timeoutSeconds));
    }

    public String getNormalizedApiBaseUrl() {
        return normalizeUrl(apiBaseUrl, "https://gmail.googleapis.com");
    }

    public String getNormalizedOauthTokenUrl() {
        return normalizeUrl(oauthTokenUrl, "https://oauth2.googleapis.com/token");
    }

    public Optional<ResolvedCredentials> resolveCredentials(ObjectMapper objectMapper) {
        if (!enabled) {
            return Optional.empty();
        }
        String cid = cleanValid(clientId);
        String csec = cleanValid(clientSecret);
        String rtok = cleanValid(refreshToken);

        if ((cid == null || csec == null) && credentialsFile != null && !credentialsFile.isBlank()) {
            JsonNode credJson = readJsonFileSafely(Path.of(credentialsFile.trim()), objectMapper);
            if (credJson != null) {
                JsonNode root = credJson.has("installed") ? credJson.path("installed")
                        : (credJson.has("web") ? credJson.path("web") : credJson);
                if (cid == null) {
                    cid = cleanValid(firstNonBlank(root.path("client_id").asText(null), root.path("clientId").asText(null)));
                }
                if (csec == null) {
                    csec = cleanValid(firstNonBlank(root.path("client_secret").asText(null), root.path("clientSecret").asText(null)));
                }
                if (rtok == null) {
                    rtok = cleanValid(firstNonBlank(root.path("refresh_token").asText(null), root.path("refreshToken").asText(null)));
                }
            }
        }

        if ((rtok == null || cid == null || csec == null) && tokenFile != null && !tokenFile.isBlank()) {
            JsonNode tokJson = readJsonFileSafely(Path.of(tokenFile.trim()), objectMapper);
            if (tokJson != null) {
                if (cid == null) {
                    cid = cleanValid(firstNonBlank(tokJson.path("client_id").asText(null), tokJson.path("clientId").asText(null)));
                }
                if (csec == null) {
                    csec = cleanValid(firstNonBlank(tokJson.path("client_secret").asText(null), tokJson.path("clientSecret").asText(null)));
                }
                if (rtok == null) {
                    rtok = cleanValid(firstNonBlank(tokJson.path("refresh_token").asText(null), tokJson.path("refreshToken").asText(null)));
                }
            }
        }

        if (cid == null || csec == null || rtok == null) {
            return Optional.empty();
        }
        return Optional.of(new ResolvedCredentials(cid, csec, rtok));
    }

    public boolean isConfigured(ObjectMapper objectMapper) {
        return resolveCredentials(objectMapper).isPresent();
    }

    private static JsonNode readJsonFileSafely(Path path, ObjectMapper objectMapper) {
        try {
            if (!Files.isRegularFile(path)) {
                return null;
            }
            return objectMapper.readTree(Files.readString(path));
        } catch (IOException ex) {
            return null;
        }
    }

    private static String firstNonBlank(String a, String b) {
        if (a != null && !a.isBlank()) {
            return a;
        }
        return (b != null && !b.isBlank()) ? b : null;
    }

    private static String cleanValid(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        if (trimmed.isEmpty() || PLACEHOLDERS.contains(trimmed.toLowerCase(Locale.ROOT))) {
            return null;
        }
        return trimmed;
    }

    private static String normalizeUrl(String raw, String fallback) {
        String base = (raw == null || raw.isBlank()) ? fallback : raw.trim();
        while (base.endsWith("/")) {
            base = base.substring(0, base.length() - 1);
        }
        return base;
    }
}
