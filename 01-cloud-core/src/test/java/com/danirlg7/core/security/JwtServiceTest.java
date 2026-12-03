package com.danirlg7.core.security;

import com.danirlg7.core.finops.MutableClock;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtServiceTest {

    private static final String VALID_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

    @Test
    void rejectsMissingOrShortSecretOnStartup() {
        SecurityProperties emptyProps = new SecurityProperties();
        assertThatThrownBy(() -> new JwtService(emptyProps, new MutableClock(Instant.now())))
                .isInstanceOf(IllegalStateException.class);

        SecurityProperties shortProps = new SecurityProperties();
        shortProps.setJwtSecret("too-short-secret");
        assertThatThrownBy(() -> new JwtService(shortProps, new MutableClock(Instant.now())))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void generatesValidJwtAndRejectsExpiredOrTamperedToken() {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-02T14:00:00Z"));
        SecurityProperties props = new SecurityProperties();
        props.setJwtSecret(VALID_SECRET);
        props.setJwtExpirationMinutes(30);

        JwtService jwtService = new JwtService(props, clock);
        String token = jwtService.generateToken("daniel");

        assertThat(jwtService.parseValidSubject(token)).contains("daniel");
        assertThat(jwtService.parseValidSubject(token + "tampered")).isEmpty();

        // Outro segredo nao valida o token
        SecurityProperties otherProps = new SecurityProperties();
        otherProps.setJwtSecret("fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210");
        JwtService otherService = new JwtService(otherProps, clock);
        assertThat(otherService.parseValidSubject(token)).isEmpty();

        // Apos expirar (31 min), token e recusado
        clock.advance(Duration.ofMinutes(31));
        assertThat(jwtService.parseValidSubject(token)).isEmpty();
    }
}
