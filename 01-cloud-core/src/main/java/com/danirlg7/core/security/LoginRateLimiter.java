package com.danirlg7.core.security;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Comparator;
import java.util.Deque;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Protege POST /api/auth/login em memoria (ADR-009):
 * combina limite por usuario + limite global com bloqueio progressivo,
 * sem confiar em cabecalhos X-Forwarded-For fornecidos pelo cliente.
 */
@Component
public class LoginRateLimiter {

    public record RateLimitDecision(boolean allowed, long retryAfterSeconds) {
        static RateLimitDecision allow() {
            return new RateLimitDecision(true, 0);
        }

        static RateLimitDecision block(long retryAfterSeconds) {
            return new RateLimitDecision(false, Math.max(1L, retryAfterSeconds));
        }
    }

    private static final class UserAttemptState {
        Instant windowStart;
        int failures;
        Instant blockedUntil;
        Instant lastAttemptAt;

        UserAttemptState(Instant now) {
            this.windowStart = now;
            this.failures = 0;
            this.blockedUntil = Instant.EPOCH;
            this.lastAttemptAt = now;
        }
    }

    private final SecurityProperties.RateLimit config;
    private final Clock clock;
    private final Deque<Instant> globalRequestTimestamps = new ArrayDeque<>();
    private final Deque<Instant> globalFailureTimestamps = new ArrayDeque<>();
    private final Map<String, UserAttemptState> userStates = new HashMap<>();
    private Instant globalBlockedUntil = Instant.EPOCH;
    private int globalConsecutiveLockouts = 0;

    public LoginRateLimiter(SecurityProperties properties, Clock clock) {
        this.config = properties.getRateLimit();
        this.clock = clock;
    }

    /**
     * Avalia se a tentativa de login pode prosseguir.
     * Cabecalhos como X-Forwarded-For nunca relaxam ou contornam os baldes por usuario/global.
     */
    public synchronized RateLimitDecision checkAllowed(String rawUsername, HttpServletRequest request) {
        Instant now = clock.instant();

        // 1. Verifica cooldown global ativo (atras do Funnel, remoteAddr chega como 127.0.0.1)
        if (now.isBefore(globalBlockedUntil)) {
            return RateLimitDecision.block(secondsUntil(now, globalBlockedUntil));
        }

        // 2. Janela deslizante global (1 min) independente de X-Forwarded-For
        pruneOld(globalRequestTimestamps, now.minusSeconds(60));
        if (globalRequestTimestamps.size() >= config.getGlobalMaxRequestsPerMinute()) {
            globalBlockedUntil = now.plusSeconds(config.getGlobalLockoutSeconds());
            return RateLimitDecision.block(config.getGlobalLockoutSeconds());
        }

        // 3. Verifica bloqueio progressivo do usuario normalizado
        String userKey = normalizeUser(rawUsername);
        if (!userKey.isEmpty()) {
            UserAttemptState state = userStates.get(userKey);
            if (state != null && now.isBefore(state.blockedUntil)) {
                return RateLimitDecision.block(secondsUntil(now, state.blockedUntil));
            }
        }

        globalRequestTimestamps.addLast(now);
        return RateLimitDecision.allow();
    }

    public synchronized void recordFailure(String rawUsername) {
        Instant now = clock.instant();

        // Contagem global de falhas com backoff progressivo
        Duration globalWindow = Duration.ofMinutes(config.getGlobalWindowMinutes());
        pruneOld(globalFailureTimestamps, now.minus(globalWindow));
        globalFailureTimestamps.addLast(now);
        if (globalFailureTimestamps.size() >= config.getGlobalMaxFailuresPerWindow()) {
            int exp = Math.min(globalConsecutiveLockouts, 10);
            long lockoutSeconds = Math.min(
                    config.getGlobalLockoutSeconds() * (1L << exp),
                    config.getMaxGlobalLockoutSeconds()
            );
            globalConsecutiveLockouts++;
            globalBlockedUntil = now.plusSeconds(lockoutSeconds);
        }

        String userKey = normalizeUser(rawUsername);
        if (userKey.isEmpty()) {
            return;
        }

        evictIfNeeded(now);
        Duration userWindow = Duration.ofMinutes(config.getUserWindowMinutes());
        UserAttemptState state = userStates.computeIfAbsent(userKey, ignored -> new UserAttemptState(now));

        if (state.windowStart.plus(userWindow).isBefore(now) && !now.isBefore(state.blockedUntil)) {
            state.windowStart = now;
            state.failures = 0;
        }

        state.failures++;
        state.lastAttemptAt = now;

        if (state.failures >= config.getMaxAttemptsPerUser()) {
            int exponent = Math.min(state.failures - config.getMaxAttemptsPerUser(), 10);
            long lockoutSeconds = Math.min(
                    config.getBaseLockoutSeconds() * (1L << exponent),
                    config.getMaxLockoutSeconds()
            );
            state.blockedUntil = now.plusSeconds(lockoutSeconds);
        }
    }

    public synchronized void recordSuccess(String rawUsername) {
        String userKey = normalizeUser(rawUsername);
        if (!userKey.isEmpty()) {
            userStates.remove(userKey);
        }
        globalConsecutiveLockouts = 0;
    }

    private void evictIfNeeded(Instant now) {
        if (userStates.size() < config.getMaxTrackedUsers()) {
            return;
        }
        Duration expiry = Duration.ofMinutes(config.getUserWindowMinutes());
        userStates.entrySet().removeIf(entry -> {
            UserAttemptState s = entry.getValue();
            return !now.isBefore(s.blockedUntil) && s.lastAttemptAt.plus(expiry).isBefore(now);
        });
        while (userStates.size() >= config.getMaxTrackedUsers()) {
            userStates.entrySet().stream()
                    .min(Comparator.comparing(e -> e.getValue().lastAttemptAt))
                    .map(Map.Entry::getKey)
                    .ifPresent(userStates::remove);
        }
    }

    private static void pruneOld(Deque<Instant> timestamps, Instant cutoff) {
        while (!timestamps.isEmpty() && timestamps.peekFirst().isBefore(cutoff)) {
            timestamps.pollFirst();
        }
    }

    private static long secondsUntil(Instant now, Instant until) {
        long seconds = Duration.between(now, until).toSeconds();
        return Math.max(1L, seconds);
    }

    private static String normalizeUser(String rawUsername) {
        return rawUsername == null ? "" : rawUsername.trim().toLowerCase(Locale.ROOT);
    }
}
