package com.danirlg7.core.integrations.telegram;

import com.danirlg7.core.ai.AiGenerationResult;
import com.danirlg7.core.ai.GeminiClient;
import com.danirlg7.core.finops.AiProviderPool;
import com.danirlg7.core.finops.AiProviderPoolRepository;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.finops.ProviderStatus;
import com.danirlg7.core.finops.ProviderTier;
import com.danirlg7.core.scheduler.DailyEventInboxRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class TelegramControllerIntegrationTest {

    private static final String TEST_PASSWORD = "TelegramPassword#2026!";
    private static final String TEST_PASSWORD_HASH = new BCryptPasswordEncoder().encode(TEST_PASSWORD);
    private static final String WORKER_API_KEY = "test-worker-api-key-0123456789abcdef";
    private static final String BOT_TOKEN = "123456789:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef123";
    private static final String CHAT_ID = "987654321";

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("app.security.admin-user", () -> "daniel");
        registry.add("app.security.admin-password-hash", () -> TEST_PASSWORD_HASH);
        registry.add("app.security.worker-api-key", () -> WORKER_API_KEY);
        registry.add("app.telegram.enabled", () -> "true");
        registry.add("app.telegram.bot-token", () -> BOT_TOKEN);
        registry.add("app.telegram.chat-id", () -> CHAT_ID);
        registry.add("app.telegram.polling-enabled", () -> "false");
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private TelegramClient telegramClient;

    @MockitoBean
    private GeminiClient geminiClient;

    @Autowired
    private AiProviderPoolRepository providerRepo;

    @Autowired
    private DailyEventInboxRepository inboxRepo;

    @BeforeEach
    void setUp() {
        inboxRepo.deleteAll();
        providerRepo.deleteAll();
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

    @Test
    void endpointsRequireJwtNeverLeakSecretsAndSendTestMessage() throws Exception {
        mockMvc.perform(get("/api/integrations/telegram/status")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/integrations/telegram/test")).andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/integrations/telegram/status")
                        .header("X-API-Key", WORKER_API_KEY))
                .andExpect(status().isUnauthorized());

        String token = authenticateAndGetToken();

        MvcResult statusRes = mockMvc.perform(get("/api/integrations/telegram/status")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(true))
                .andExpect(jsonPath("$.configured").value(true))
                .andExpect(jsonPath("$.pollingEnabled").value(false))
                .andExpect(jsonPath("$.pollingActive").value(false))
                .andReturn();

        assertThat(statusRes.getResponse().getContentAsString())
                .doesNotContain(BOT_TOKEN)
                .doesNotContain(CHAT_ID);

        doNothing().when(telegramClient).sendMessage(eq(CHAT_ID), eq("Ping de validacao"));
        mockMvc.perform(post("/api/integrations/telegram/test")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"Ping de validacao\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.configured").value(true))
                .andExpect(jsonPath("$.sent").value(true));

        verify(telegramClient).sendMessage(CHAT_ID, "Ping de validacao");

        doThrow(new TelegramClientException("Telegram API retornou HTTP 502", 502, false))
                .when(telegramClient).sendMessage(eq(CHAT_ID), eq("Falha simulada"));

        MvcResult failedRes = mockMvc.perform(post("/api/integrations/telegram/test")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"Falha simulada\"}"))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.configured").value(true))
                .andExpect(jsonPath("$.sent").value(false))
                .andReturn();

        assertThat(failedRes.getResponse().getContentAsString())
                .doesNotContain(BOT_TOKEN)
                .doesNotContain(CHAT_ID);

        when(geminiClient.generateWithMetadata(eq("google:gemini-3.5-flash-lite"), eq(Persona.JARVIS), anyString(), anyString(), any()))
                .thenReturn(new AiGenerationResult(
                        "google:gemini-3.5-flash-lite", "gemini-3.5-flash-lite", "Briefing enviado ao Telegram.",
                        20, 12, 40, 1, 200, 0
                ));
        doNothing().when(telegramClient).sendMessage(eq(CHAT_ID), contains("Briefing Matinal"));

        mockMvc.perform(post("/api/briefings/run")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"MORNING\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("MORNING"));

        mockMvc.perform(post("/api/briefings/run")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"MORNING\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("MORNING"));

        verify(telegramClient, times(1)).sendMessage(eq(CHAT_ID), contains("Briefing Matinal"));
    }

    private String authenticateAndGetToken() throws Exception {
        String body = objectMapper.writeValueAsString(Map.of("username", "daniel", "password", TEST_PASSWORD));
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("token").asText();
    }
}
