package com.danirlg7.core.security;

import com.danirlg7.core.finops.AiProviderPool;
import com.danirlg7.core.finops.AiProviderPoolRepository;
import com.danirlg7.core.finops.ProviderStatus;
import com.danirlg7.core.finops.ProviderTier;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class SecurityHardeningIntegrationTest {

    private static final String TEST_PASSWORD = "TestPassword#2026!";
    private static final String TEST_PASSWORD_HASH = new BCryptPasswordEncoder().encode(TEST_PASSWORD);
    private static final String TEST_API_KEY = "test-worker-api-key-0123456789abcdef";

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("app.security.admin-user", () -> "daniel");
        registry.add("app.security.admin-password-hash", () -> TEST_PASSWORD_HASH);
        registry.add("app.security.worker-api-key", () -> TEST_API_KEY);
    }

    @TestConfiguration
    static class TestEndpointsConfig {
        @Bean
        TestProbeController testProbeController() {
            return new TestProbeController();
        }
    }

    @RestController
    static class TestProbeController {
        @PostMapping("/api/internal/ping")
        public Map<String, Object> internalPing() {
            return Map.of("ok", true, "channel", "internal");
        }

        @GetMapping("/api/test/boom")
        public Map<String, Object> boom() {
            throw new IllegalStateException("Sensitive internal database detail should never leak");
        }
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private AiProviderPoolRepository providerRepo;

    @BeforeEach
    void seedProviders() {
        if (providerRepo.count() == 0) {
            providerRepo.save(new AiProviderPool(
                    "google:gemini-3.5-flash-lite",
                    ProviderTier.FREE_POOL,
                    null,
                    500,
                    15,
                    250_000,
                    ProviderStatus.ACTIVE,
                    Instant.now().plus(1, ChronoUnit.DAYS)
            ));
        }
    }

    @Test
    void healthEndpointIsPublicAndMinimal() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true))
                .andExpect(jsonPath("$.status").doesNotExist())
                .andExpect(jsonPath("$.version").doesNotExist());
    }

    @Test
    void invalidUserAndWrongPasswordReturnUniform401Response() throws Exception {
        MvcResult wrongPassword = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"daniel","password":"wrong-password"}
                                """))
                .andExpect(status().isUnauthorized())
                .andReturn();

        MvcResult unknownUser = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"unknown-user","password":"wrong-password"}
                                """))
                .andExpect(status().isUnauthorized())
                .andReturn();

        assertThat(unknownUser.getResponse().getContentAsString())
                .isEqualTo(wrongPassword.getResponse().getContentAsString());
    }

    @Test
    void loginIssuesJwtThatGrantsAccessToProtectedEndpoints() throws Exception {
        String token = authenticateAndGetToken();

        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("daniel"))
                .andExpect(jsonPath("$.role").value("ADMIN"));

        mockMvc.perform(get("/api/quotas")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.providers[0].providerName").value("google:gemini-3.5-flash-lite"))
                .andExpect(jsonPath("$.providers[0].dailyTokenLimit").doesNotExist())
                .andExpect(jsonPath("$.providers[0].dailyTokenLimitInformed").value(false));
    }

    @Test
    void protectedRoutesWithoutJwtReturn401() throws Exception {
        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.error").value("Unauthorized"));

        mockMvc.perform(get("/api/quotas"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));
    }

    @Test
    void loginRateLimitTriggers429DespiteSpoofedXForwardedFor() throws Exception {
        String badBody = """
                {"username":"daniel","password":"wrong-password"}
                """;

        for (int i = 0; i < 5; i++) {
            mockMvc.perform(post("/api/auth/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .header("X-Forwarded-For", "203.0.113." + (i + 10))
                            .content(badBody))
                    .andExpect(status().isUnauthorized());
        }

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Forwarded-For", "198.51.100.99")
                        .content(badBody))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.status").value(429));
    }

    @Test
    void internalRoutesStrictlyRequireApiKeyAndRejectJwt() throws Exception {
        String token = authenticateAndGetToken();

        // Sem X-API-Key -> 401
        mockMvc.perform(post("/api/internal/ping"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("Content-Type", containsString("UTF-8")))
                .andExpect(jsonPath("$.status").value(401));

        // X-API-Key invalida -> 401
        mockMvc.perform(post("/api/internal/ping")
                        .header("X-API-Key", "wrong-key"))
                .andExpect(status().isUnauthorized());

        // JWT nao substitui X-API-Key -> 401
        mockMvc.perform(post("/api/internal/ping")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isUnauthorized());

        // X-API-Key valida -> 200
        mockMvc.perform(post("/api/internal/ping")
                        .header("X-API-Key", TEST_API_KEY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true));

        // Rota interna inexistente com chave valida -> 404 uniforme
        mockMvc.perform(get("/api/internal/nonexistent")
                        .header("X-API-Key", TEST_API_KEY))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.error").value("Not Found"));
    }

    @Test
    void actuatorAndUnknownRoutesReturnUniform404WhetherAuthenticatedOrNot() throws Exception {
        String token = authenticateAndGetToken();
        String[] blockedOrUnknownPaths = {
                "/actuator",
                "/actuator/health",
                "/actuator/env",
                "/.env",
                "/admin",
                "/swagger-ui.html",
                "/api/does-not-exist",
                "/error"
        };

        for (String path : blockedOrUnknownPaths) {
            MvcResult unauth = mockMvc.perform(get(path))
                    .andExpect(status().isNotFound())
                    .andExpect(header().string("Content-Type", containsString("UTF-8")))
                    .andExpect(jsonPath("$.status").value(404))
                    .andExpect(jsonPath("$.error").value("Not Found"))
                    .andReturn();

            MvcResult auth = mockMvc.perform(get(path)
                            .header("Authorization", "Bearer " + token))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.status").value(404))
                    .andExpect(jsonPath("$.error").value("Not Found"))
                    .andReturn();

            assertThat(unauth.getResponse().getContentAsString())
                    .isEqualTo(auth.getResponse().getContentAsString());
        }

        // Metodo errado em endpoint existente nao autenticado tambem retorna 404 uniforme
        mockMvc.perform(get("/api/auth/login"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }

    @Test
    void serverErrorsNeverLeakStackTraceOrInternalDetails() throws Exception {
        String token = authenticateAndGetToken();

        MvcResult result = mockMvc.perform(get("/api/test/boom")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.status").value(500))
                .andExpect(jsonPath("$.error").value("Internal Server Error"))
                .andReturn();

        String body = result.getResponse().getContentAsString();
        assertThat(body).doesNotContain("IllegalStateException", "Sensitive", "stackTrace", "com.danirlg7", "java.lang");
    }

    @Test
    void corsAllowsConfiguredVercelOriginAndBlocksArbitraryOrigin() throws Exception {
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options("/api/auth/login")
                        .header("Origin", "https://ultron-hud.example.com")
                        .header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "https://ultron-hud.example.com"));

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options("/api/preferences/1/active")
                        .header("Origin", "https://ultron-hud.example.com")
                        .header("Access-Control-Request-Method", "PATCH"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "https://ultron-hud.example.com"));

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options("/api/auth/login")
                        .header("Origin", "https://evil.attacker.example")
                        .header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
    }

    private String authenticateAndGetToken() throws Exception {
        String loginBody = objectMapper.writeValueAsString(
                Map.of("username", "daniel", "password", TEST_PASSWORD)
        );
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andReturn();

        JsonNode json = objectMapper.readTree(result.getResponse().getContentAsString());
        String token = json.get("token").asText();
        assertThat(token).isNotBlank();
        return token;
    }
}
