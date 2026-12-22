package com.danirlg7.core.security;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class LocalPasswordlessModeIntegrationTest {

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("app.security.hud-auth-enabled", () -> "false");
        registry.add("app.security.jwt-secret", () -> "");
        registry.add("app.security.admin-user", () -> "daniel");
        registry.add("app.security.admin-password-hash", () -> "");
        registry.add("app.security.worker-api-key", () -> "test-worker-api-key-0123456789abcdef");
    }

    @Autowired
    private MockMvc mockMvc;

    @Test
    void localRequestsAccessHudEndpointsWithoutJwtWhileKeepingInternalApiAndFunnelProtected() throws Exception {
        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("daniel"))
                .andExpect(jsonPath("$.role").value("ADMIN"))
                .andExpect(jsonPath("$.authEnabled").value(false));

        mockMvc.perform(get("/api/conversations"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/quotas"))
                .andExpect(status().isOk());

        // Trafego vindo via Tailscale Funnel publico nao recebe bypass mesmo com hud-auth-enabled=false
        mockMvc.perform(get("/api/auth/me")
                        .header("Tailscale-Funnel-Request", "?1"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));

        // Rotas internas continuam exigindo X-API-Key obrigatoriamente
        mockMvc.perform(post("/api/internal/heartbeat"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));

        // Hardening 404 uniforme continua ativo
        mockMvc.perform(get("/actuator"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }
}
