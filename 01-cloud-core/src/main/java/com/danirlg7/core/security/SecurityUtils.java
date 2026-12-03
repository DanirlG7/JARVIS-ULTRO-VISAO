package com.danirlg7.core.security;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

final class SecurityUtils {

    private SecurityUtils() {
    }

    static boolean constantTimeEquals(String provided, String expected) {
        if (provided == null || expected == null || provided.isBlank() || expected.isBlank()) {
            return false;
        }
        byte[] providedDigest = sha256(provided);
        byte[] expectedDigest = sha256(expected);
        return MessageDigest.isEqual(providedDigest, expectedDigest);
    }

    private static byte[] sha256(String value) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", ex);
        }
    }
}
