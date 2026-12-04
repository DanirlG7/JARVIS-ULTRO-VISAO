package com.danirlg7.core.security;

import com.danirlg7.core.finops.MutableClock;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.Test;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtServiceTest {

    private static final String VALID_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

    @Test
    void rejectsMissingShortOrPlaceholderSecretOnStartup() {
        SecurityProperties emptyProps = new SecurityProperties();
        assertThatThrownBy(() -> new JwtService(emptyProps, new MutableClock(Instant.now())))
                .isInstanceOf(IllegalStateException.class);

        SecurityProperties shortProps = new SecurityProperties();
        shortProps.setJwtSecret("too-short-secret");
        assertThatThrownBy(() -> new JwtService(shortProps, new MutableClock(Instant.now())))
                .isInstanceOf(IllegalStateException.class);

        SecurityProperties placeholderProps = new SecurityProperties();
        placeholderProps.setJwtSecret("gerar-com-openssl-rand-hex-32-placeholder-valor");
        assertThatThrownBy(() -> new JwtService(placeholderProps, new MutableClock(Instant.now())))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void generatesHs256JwtAndRejectsExpiredTamperedUnsignedOrWrongAlgToken() {
        Instant now = Instant.parse("2026-12-02T14:00:00Z");
        MutableClock clock = new MutableClock(now);
        SecurityProperties props = new SecurityProperties();
        props.setJwtSecret(VALID_SECRET);
        props.setJwtExpirationMinutes(30);

        JwtService jwtService = new JwtService(props, clock);
        String token = jwtService.generateToken("daniel");

        String headerJson = new String(Base64.getUrlDecoder().decode(token.split("\\.")[0]), StandardCharsets.UTF_8);
        assertThat(headerJson).contains("\"alg\":\"HS256\"");

        assertThat(jwtService.parseValidSubject(token)).contains("daniel");
        assertThat(jwtService.parseValidSubject(token + "tampered")).isEmpty();

        // Rejeita token sem assinatura (alg=none)
        String unsignedHeader = Base64.getUrlEncoder().withoutPadding()
                .encodeToString("{\"alg\":\"none\",\"typ\":\"JWT\"}".getBytes(StandardCharsets.UTF_8));
        String unsignedPayload = Base64.getUrlEncoder().withoutPadding()
                .encodeToString("{\"sub\":\"daniel\",\"role\":\"ADMIN\"}".getBytes(StandardCharsets.UTF_8));
        assertThat(jwtService.parseValidSubject(unsignedHeader + "." + unsignedPayload + ".")).isEmpty();

        // Rejeita token assinado com HS512 mesmo com a mesma chave (algoritmo fixado em HS256)
        SecretKey key = Keys.hmacShaKeyFor(VALID_SECRET.getBytes(StandardCharsets.UTF_8));
        String hs512Token = Jwts.builder()
                .subject("daniel")
                .claim("role", "ADMIN")
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(Duration.ofMinutes(15))))
                .signWith(key, Jwts.SIG.HS512)
                .compact();
        assertThat(jwtService.parseValidSubject(hs512Token)).isEmpty();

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
