package com.danirlg7.core.security;

import com.danirlg7.core.finops.MutableClock;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import java.time.Duration;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

class LoginRateLimiterTest {

    private MutableClock clock;
    private LoginRateLimiter limiter;

    @BeforeEach
    void setUp() {
        clock = new MutableClock(Instant.parse("2026-12-02T14:00:00Z"));
        SecurityProperties properties = new SecurityProperties();
        SecurityProperties.RateLimit rl = properties.getRateLimit();
        rl.setMaxAttemptsPerUser(5);
        rl.setUserWindowMinutes(15);
        rl.setBaseLockoutSeconds(30);
        rl.setMaxLockoutSeconds(900);
        rl.setGlobalMaxRequestsPerMinute(30);
        rl.setGlobalMaxFailuresPerWindow(15);
        rl.setGlobalWindowMinutes(2);
        rl.setGlobalLockoutSeconds(30);
        rl.setMaxGlobalLockoutSeconds(120);
        rl.setMaxTrackedUsers(50);

        limiter = new LoginRateLimiter(properties, clock);
    }

    @Test
    void spoofingXForwardedForDoesNotBypassPerUserProgressiveLockout() {
        for (int i = 0; i < 5; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/login");
            req.setRemoteAddr("127.0.0.1");
            req.addHeader("X-Forwarded-For", "198.51.100." + (i + 1));
            assertThat(limiter.checkAllowed("daniel", req).allowed()).isTrue();
            limiter.recordFailure("daniel");
        }

        // 6a tentativa com X-Forwarded-For completamente diferente continua bloqueada (30s)
        MockHttpServletRequest spoofedReq = new MockHttpServletRequest("POST", "/api/auth/login");
        spoofedReq.setRemoteAddr("127.0.0.1");
        spoofedReq.addHeader("X-Forwarded-For", "203.0.113.250");
        LoginRateLimiter.RateLimitDecision blocked = limiter.checkAllowed("DANIEL", spoofedReq);
        assertThat(blocked.allowed()).isFalse();
        assertThat(blocked.retryAfterSeconds()).isBetween(29L, 30L);

        // Passados 31s, permite 1 tentativa; nova falha dobra lockout para 60s
        clock.advance(Duration.ofSeconds(31));
        assertThat(limiter.checkAllowed("daniel", spoofedReq).allowed()).isTrue();
        limiter.recordFailure("daniel");

        LoginRateLimiter.RateLimitDecision doubledBlock = limiter.checkAllowed("daniel", spoofedReq);
        assertThat(doubledBlock.allowed()).isFalse();
        assertThat(doubledBlock.retryAfterSeconds()).isBetween(59L, 60L);
    }

    @Test
    void globalRateLimitBlocksSprayAcrossDifferentUsersAndSpoofedIps() {
        for (int i = 0; i < 15; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/login");
            req.setRemoteAddr("127.0.0.1");
            req.addHeader("X-Forwarded-For", "10.0.0." + i);
            assertThat(limiter.checkAllowed("user_" + i, req).allowed()).isTrue();
            limiter.recordFailure("user_" + i);
        }

        MockHttpServletRequest nextReq = new MockHttpServletRequest("POST", "/api/auth/login");
        nextReq.setRemoteAddr("127.0.0.1");
        nextReq.addHeader("X-Forwarded-For", "10.99.99.99");
        LoginRateLimiter.RateLimitDecision globalBlocked = limiter.checkAllowed("brand_new_user", nextReq);
        assertThat(globalBlocked.allowed()).isFalse();
        assertThat(globalBlocked.retryAfterSeconds()).isBetween(29L, 30L);
    }

    @Test
    void successfulLoginsNeverTriggerBackoffAndGlobalLockoutIsBounded() {
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/login");
        for (int i = 0; i < 25; i++) {
            assertThat(limiter.checkAllowed("daniel", req).allowed()).isTrue();
            limiter.recordSuccess("daniel");
            clock.advance(Duration.ofSeconds(3));
        }

        // Mesmo apos varios lockouts globais consecutivos, cooldown global respeita o teto de 120s
        for (int round = 0; round < 5; round++) {
            for (int i = 0; i < 15; i++) {
                limiter.recordFailure("spray_" + round + "_" + i);
            }
            clock.advance(Duration.ofSeconds(121));
        }
        for (int i = 0; i < 15; i++) {
            limiter.recordFailure("spray_final_" + i);
        }
        LoginRateLimiter.RateLimitDecision capped = limiter.checkAllowed("daniel", req);
        assertThat(capped.allowed()).isFalse();
        assertThat(capped.retryAfterSeconds()).isLessThanOrEqualTo(120L);
    }

    @Test
    void successfulLoginClearsUserFailureStreak() {
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/login");
        for (int i = 0; i < 4; i++) {
            assertThat(limiter.checkAllowed("daniel", req).allowed()).isTrue();
            limiter.recordFailure("daniel");
        }
        limiter.recordSuccess("daniel");

        // Pode errar mais 4 vezes antes de novo bloqueio (streak foi zerada)
        for (int i = 0; i < 4; i++) {
            assertThat(limiter.checkAllowed("daniel", req).allowed()).isTrue();
            limiter.recordFailure("daniel");
        }
        assertThat(limiter.checkAllowed("daniel", req).allowed()).isTrue();
    }
}
