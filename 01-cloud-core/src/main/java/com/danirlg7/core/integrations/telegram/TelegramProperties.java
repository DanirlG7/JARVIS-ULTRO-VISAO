package com.danirlg7.core.integrations.telegram;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

@ConfigurationProperties(prefix = "app.telegram")
public class TelegramProperties {

    private static final Pattern SAFE_CHAT_ID = Pattern.compile("^-?\\d{1,20}$");
    private static final Pattern SAFE_BOT_TOKEN = Pattern.compile("^[A-Za-z0-9_:-]{10,128}$");
    private static final Set<String> PLACEHOLDERS = Set.of(
            "",
            "seu-token-do-botfather",
            "seu-chat-id",
            "gerar-com-openssl-rand-hex-32",
            "changeme",
            "troque-esta-senha-simples-sem-aspas"
    );

    private boolean enabled = true;
    private String botToken = "";
    private String chatId = "";
    private String baseUrl = "https://api.telegram.org";
    private boolean pollingEnabled = true;
    private int pollTimeoutSeconds = 15;
    private long pollIntervalMs = 2000L;
    private long pollInitialDelayMs = 3000L;
    private int sendTimeoutSeconds = 10;
    private int maxMessageLength = 4000;

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public String getBotToken() {
        return botToken;
    }

    public void setBotToken(String botToken) {
        this.botToken = botToken;
    }

    public String getChatId() {
        return chatId;
    }

    public void setChatId(String chatId) {
        this.chatId = chatId;
    }

    public String getBaseUrl() {
        return baseUrl;
    }

    public void setBaseUrl(String baseUrl) {
        this.baseUrl = baseUrl;
    }

    public boolean isPollingEnabled() {
        return pollingEnabled;
    }

    public void setPollingEnabled(boolean pollingEnabled) {
        this.pollingEnabled = pollingEnabled;
    }

    public int getPollTimeoutSeconds() {
        return pollTimeoutSeconds;
    }

    public void setPollTimeoutSeconds(int pollTimeoutSeconds) {
        this.pollTimeoutSeconds = pollTimeoutSeconds;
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

    public int getSendTimeoutSeconds() {
        return sendTimeoutSeconds;
    }

    public void setSendTimeoutSeconds(int sendTimeoutSeconds) {
        this.sendTimeoutSeconds = sendTimeoutSeconds;
    }

    public int getMaxMessageLength() {
        return maxMessageLength;
    }

    public void setMaxMessageLength(int maxMessageLength) {
        this.maxMessageLength = maxMessageLength;
    }

    public boolean hasValidToken() {
        if (botToken == null) {
            return false;
        }
        String trimmed = botToken.trim();
        if (trimmed.isEmpty() || PLACEHOLDERS.contains(trimmed.toLowerCase(Locale.ROOT))) {
            return false;
        }
        return SAFE_BOT_TOKEN.matcher(trimmed).matches();
    }

    public boolean hasValidChatId() {
        return isValidChatIdFormat(chatId);
    }

    public boolean isConfigured() {
        return enabled && hasValidToken() && hasValidChatId();
    }

    public boolean isPollingActive() {
        return isConfigured() && pollingEnabled;
    }

    public String getNormalizedBaseUrl() {
        if (baseUrl == null || baseUrl.isBlank()) {
            return "https://api.telegram.org";
        }
        String trimmed = baseUrl.trim();
        while (trimmed.endsWith("/")) {
            trimmed = trimmed.substring(0, trimmed.length() - 1);
        }
        return trimmed.isEmpty() ? "https://api.telegram.org" : trimmed;
    }

    public int getBoundedPollTimeoutSeconds() {
        return Math.max(0, Math.min(30, pollTimeoutSeconds));
    }

    public int getBoundedSendTimeoutSeconds() {
        return Math.max(1, Math.min(60, sendTimeoutSeconds));
    }

    public int getBoundedMaxMessageLength() {
        return Math.max(200, Math.min(4096, maxMessageLength));
    }

    public static boolean isValidChatIdFormat(String rawChatId) {
        if (rawChatId == null) {
            return false;
        }
        String trimmed = rawChatId.trim();
        if (trimmed.isEmpty() || PLACEHOLDERS.contains(trimmed.toLowerCase(Locale.ROOT))) {
            return false;
        }
        return SAFE_CHAT_ID.matcher(trimmed).matches();
    }
}
