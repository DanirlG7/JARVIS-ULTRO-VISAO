package com.danirlg7.core.api;

import com.danirlg7.core.security.JwtService;
import com.danirlg7.core.security.LoginRateLimiter;
import com.danirlg7.core.security.SecurityProperties;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Map;
import java.util.UUID;

@RestController
public class AuthController {

    private static final Logger log = LoggerFactory.getLogger(AuthController.class);
    // Hash dummy valido de bcrypt gerado no startup para equalizar tempo quando usuario/config nao confere
    private static final String DUMMY_BCRYPT_HASH =
            new BCryptPasswordEncoder().encode(UUID.randomUUID().toString());

    public record LoginRequest(
            @NotBlank @Size(max = 120) String username,
            @NotBlank @Size(max = 256) String password
    ) {
    }

    public record LoginResponse(
            String token,
            String tokenType,
            long expiresInSeconds,
            String username
    ) {
    }

    private final SecurityProperties properties;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final LoginRateLimiter rateLimiter;

    public AuthController(
            SecurityProperties properties,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            LoginRateLimiter rateLimiter
    ) {
        this.properties = properties;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.rateLimiter = rateLimiter;
    }

    @GetMapping("/api/health")
    public Map<String, Object> health() {
        return Map.of("ok", true);
    }

    @GetMapping("/api/auth/me")
    public Map<String, Object> me(Authentication authentication) {
        return Map.of(
                "username", authentication.getName(),
                "role", "ADMIN",
                "authEnabled", properties.isHudAuthEnabled()
        );
    }

    @PostMapping("/api/auth/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequest request, HttpServletRequest httpRequest) {
        LoginRateLimiter.RateLimitDecision decision = rateLimiter.checkAllowed(request.username(), httpRequest);
        if (!decision.allowed()) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .header(HttpHeaders.RETRY_AFTER, String.valueOf(decision.retryAfterSeconds()))
                    .body(new UniformErrorResponse(429, "Too Many Requests"));
        }

        if (verifyCredentials(request.username(), request.password())) {
            String configuredUser = properties.getAdminUser().trim();
            rateLimiter.recordSuccess(request.username());
            String token = jwtService.generateToken(configuredUser);
            return ResponseEntity.ok(new LoginResponse(
                    token,
                    "Bearer",
                    jwtService.getExpirationSeconds(),
                    configuredUser
            ));
        }

        rateLimiter.recordFailure(request.username());
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(new UniformErrorResponse(401, "Unauthorized"));
    }

    private boolean verifyCredentials(String providedUser, String providedPassword) {
        String configuredUser = properties.getAdminUser();
        String configuredHash = properties.getAdminPasswordHash();

        boolean configValid = configuredUser != null && !configuredUser.isBlank()
                && isValidBcryptFormat(configuredHash);

        if (!configValid) {
            log.warn("HUD admin credentials are not validly configured");
        }

        String hashToCheck = configValid ? configuredHash : DUMMY_BCRYPT_HASH;
        boolean passwordMatch;
        try {
            passwordMatch = passwordEncoder.matches(providedPassword, hashToCheck);
        } catch (IllegalArgumentException ex) {
            log.warn("Invalid bcrypt hash format detected during login check");
            passwordMatch = false;
        }

        boolean userMatch = configValid && constantTimeEquals(providedUser.trim(), configuredUser.trim());
        return configValid && userMatch && passwordMatch;
    }

    private static boolean isValidBcryptFormat(String hash) {
        return hash != null && (hash.startsWith("$2a$") || hash.startsWith("$2b$") || hash.startsWith("$2y$"));
    }

    private static boolean constantTimeEquals(String a, String b) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return MessageDigest.isEqual(
                    md.digest(a.getBytes(StandardCharsets.UTF_8)),
                    md.digest(b.getBytes(StandardCharsets.UTF_8))
            );
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", ex);
        }
    }
}
