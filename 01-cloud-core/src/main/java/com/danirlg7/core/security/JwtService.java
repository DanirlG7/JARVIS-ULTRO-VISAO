package com.danirlg7.core.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jws;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.Optional;

@Service
public class JwtService {

    private static final String ROLE_ADMIN = "ADMIN";
    private static final String REQUIRED_ALGORITHM = "HS256";
    private static final long MAX_EXPIRATION_MINUTES = 1440;

    private final SecretKey secretKey;
    private final long expirationMinutes;
    private final Clock clock;

    public JwtService(SecurityProperties properties, Clock clock) {
        String rawSecret = properties.getJwtSecret();
        if (properties.getJwtExpirationMinutes() <= 0 || properties.getJwtExpirationMinutes() > MAX_EXPIRATION_MINUTES) {
            throw new IllegalStateException("JWT expiration minutes must be between 1 and " + MAX_EXPIRATION_MINUTES);
        }
        SecretKey resolvedKey;
        if (!properties.isHudAuthEnabled()
                && (SecurityUtils.isPlaceholderSecret(rawSecret) || rawSecret.trim().getBytes(StandardCharsets.UTF_8).length < 32)) {
            resolvedKey = Jwts.SIG.HS256.key().build();
        } else {
            if (SecurityUtils.isPlaceholderSecret(rawSecret)) {
                throw new IllegalStateException("JWT_SECRET must be configured with a non-placeholder value");
            }
            byte[] keyBytes = rawSecret.trim().getBytes(StandardCharsets.UTF_8);
            if (keyBytes.length < 32) {
                throw new IllegalStateException("JWT_SECRET must be at least 32 bytes (256 bits)");
            }
            resolvedKey = Keys.hmacShaKeyFor(keyBytes);
        }
        this.secretKey = resolvedKey;
        this.expirationMinutes = properties.getJwtExpirationMinutes();
        this.clock = clock;
    }

    public String generateToken(String username) {
        if (username == null || username.isBlank()) {
            throw new IllegalArgumentException("Username must not be blank");
        }
        Instant now = clock.instant();
        Instant expiresAt = now.plus(Duration.ofMinutes(expirationMinutes));
        return Jwts.builder()
                .subject(username)
                .claim("role", ROLE_ADMIN)
                .issuedAt(Date.from(now))
                .expiration(Date.from(expiresAt))
                .signWith(secretKey, Jwts.SIG.HS256)
                .compact();
    }

    public long getExpirationSeconds() {
        return Duration.ofMinutes(expirationMinutes).toSeconds();
    }

    public Optional<String> parseValidSubject(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        try {
            Jws<Claims> jws = Jwts.parser()
                    .verifyWith(secretKey)
                    .clock(() -> Date.from(clock.instant()))
                    .build()
                    .parseSignedClaims(token);
            if (!REQUIRED_ALGORITHM.equals(jws.getHeader().getAlgorithm())) {
                return Optional.empty();
            }
            Claims claims = jws.getPayload();
            String subject = claims.getSubject();
            String role = claims.get("role", String.class);
            if (subject == null || subject.isBlank() || !ROLE_ADMIN.equals(role)) {
                return Optional.empty();
            }
            return Optional.of(subject);
        } catch (JwtException | IllegalArgumentException ex) {
            return Optional.empty();
        }
    }
}
