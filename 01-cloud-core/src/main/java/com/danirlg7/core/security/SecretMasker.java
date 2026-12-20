package com.danirlg7.core.security;

import java.util.regex.Pattern;

/**
 * Mascara centralizada de segredos para logs e mensagens de erro (trava 4).
 * Redige X-API-Key, X-Cron-Secret, tokens Telegram (/bot<TOKEN>/ e padrao numerico),
 * chaves Gemini (AIza..., ?key=), headers Authorization/Bearer e credenciais OAuth.
 */
public final class SecretMasker {

    public static final String REDACTED = "[REDACTED]";
    private static final int DEFAULT_MAX_LENGTH = 220;

    private static final Pattern TELEGRAM_URL_TOKEN = Pattern.compile("(?i)(/bot)[^/\\s?&#]+");
    private static final Pattern TELEGRAM_RAW_TOKEN = Pattern.compile("\\b\\d{6,12}(?::|%3A)[A-Za-z0-9_-]{20,}\\b");
    private static final Pattern GOOGLE_API_KEY = Pattern.compile("AIza[0-9A-Za-z_-]{10,}");
    private static final Pattern PROVIDER_TOKENS = Pattern.compile("(?:gsk_[0-9A-Za-z_-]{10,}|sk-[0-9A-Za-z_-]{10,}|ya29\\.[0-9A-Za-z_.-]{10,})");
    private static final Pattern HEADER_SECRETS = Pattern.compile(
            "(?i)(x-api-key|x-cron-secret|x-goog-api-key|authorization|bearer)\\s*[:=]?\\s*\\S+"
    );
    private static final Pattern QUERY_OR_FORM_SECRETS = Pattern.compile(
            "(?i)([?&](?:key|api_key|token|access_token|refresh_token|client_secret)=)[^&\\s]+"
    );
    private static final Pattern FORM_KV_SECRETS = Pattern.compile(
            "(?i)(\\b(?:client_secret|refresh_token|access_token|id_token|cron_secret|api_key)\\s*[:=]\\s*\"?)[^\\s&\",}]+"
    );

    private SecretMasker() {
    }

    public static String mask(String raw, String... explicitSecrets) {
        return mask(raw, DEFAULT_MAX_LENGTH, explicitSecrets);
    }

    public static String mask(String raw, int maxLength, String... explicitSecrets) {
        if (raw == null || raw.isBlank()) {
            return "none";
        }
        String sanitized = raw.replace('\r', ' ').replace('\n', ' ');
        if (explicitSecrets != null) {
            for (String secret : explicitSecrets) {
                if (secret != null && !secret.isBlank()) {
                    sanitized = sanitized.replace(secret.trim(), REDACTED);
                }
            }
        }
        sanitized = TELEGRAM_URL_TOKEN.matcher(sanitized).replaceAll("$1" + REDACTED);
        sanitized = TELEGRAM_RAW_TOKEN.matcher(sanitized).replaceAll(REDACTED);
        sanitized = GOOGLE_API_KEY.matcher(sanitized).replaceAll(REDACTED);
        sanitized = PROVIDER_TOKENS.matcher(sanitized).replaceAll(REDACTED);
        sanitized = HEADER_SECRETS.matcher(sanitized).replaceAll("$1=" + REDACTED);
        sanitized = QUERY_OR_FORM_SECRETS.matcher(sanitized).replaceAll("$1" + REDACTED);
        sanitized = FORM_KV_SECRETS.matcher(sanitized).replaceAll("$1" + REDACTED);
        sanitized = sanitized.trim();
        if (maxLength > 0 && sanitized.length() > maxLength) {
            sanitized = sanitized.substring(0, maxLength) + "...";
        }
        return sanitized;
    }

    public static String maskCauseChain(Throwable ex, String... explicitSecrets) {
        if (ex == null) {
            return "none";
        }
        StringBuilder sb = new StringBuilder();
        Throwable current = ex;
        int depth = 0;
        while (current != null && depth < 5) {
            if (depth > 0) {
                sb.append(" -> ");
            }
            sb.append(current.getClass().getSimpleName());
            String msg = current.getMessage();
            if (msg != null && !msg.isBlank()) {
                sb.append(": ").append(mask(msg, 140, explicitSecrets));
            }
            current = current.getCause();
            depth++;
        }
        return sb.toString();
    }
}
