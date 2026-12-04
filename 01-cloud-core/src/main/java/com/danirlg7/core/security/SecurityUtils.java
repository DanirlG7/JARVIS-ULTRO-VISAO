package com.danirlg7.core.security;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.List;
import java.util.Locale;

public final class SecurityUtils {

    private static final List<String> PLACEHOLDER_MARKERS = List.of(
            "gerar-com-",
            "troque-",
            "hash-bcrypt",
            "changeme",
            "placeholder",
            "replace-me"
    );

    private SecurityUtils() {
    }

    public static boolean constantTimeEquals(String provided, String expected) {
        if (provided == null || expected == null || provided.isBlank() || expected.isBlank()) {
            return false;
        }
        byte[] providedDigest = sha256(provided);
        byte[] expectedDigest = sha256(expected);
        return MessageDigest.isEqual(providedDigest, expectedDigest);
    }

    public static boolean isPlaceholderSecret(String value) {
        if (value == null || value.isBlank()) {
            return true;
        }
        String normalized = value.trim().toLowerCase(Locale.ROOT);
        return PLACEHOLDER_MARKERS.stream().anyMatch(normalized::contains);
    }

    private static byte[] sha256(String value) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", ex);
        }
    }
}
