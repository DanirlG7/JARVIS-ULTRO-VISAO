package com.danirlg7.core.api;

import com.danirlg7.core.ai.AiGenerationResult;
import com.danirlg7.core.ai.GeminiClient;
import com.danirlg7.core.finops.AiProviderPool;
import com.danirlg7.core.finops.AiProviderPoolRepository;
import com.danirlg7.core.finops.AiTokenLedgerRepository;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.finops.ProviderStatus;
import com.danirlg7.core.finops.ProviderTier;
import com.danirlg7.core.node.NodeHeartbeat;
import com.danirlg7.core.node.NodeHeartbeatRepository;
import com.danirlg7.core.orchestrator.ChatConversationRepository;
import com.danirlg7.core.orchestrator.ChatMessageRepository;
import com.danirlg7.core.orchestrator.UserOverrideRepository;
import com.danirlg7.core.scheduler.DailyEventInboxRepository;
import com.fasterxml.jackson.databind.JsonNode;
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
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class BriefingAndOverrideControllerIntegrationTest {

    private static final String TEST_PASSWORD = "Sprint5Password#2026!";
    private static final String TEST_PASSWORD_HASH = new BCryptPasswordEncoder().encode(TEST_PASSWORD);

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("app.security.admin-user", () -> "daniel");
        registry.add("app.security.admin-password-hash", () -> TEST_PASSWORD_HASH);
        registry.add("app.security.worker-api-key", () -> "test-worker-api-key-0123456789abcdef");
        registry.add("app.security.cors-allowed-origins", () -> "http://localhost,https://ultron-hud.example.com");
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private AiProviderPoolRepository providerRepo;

    @Autowired
    private AiTokenLedgerRepository ledgerRepo;

    @Autowired
    private ChatConversationRepository conversationRepo;

    @Autowired
    private ChatMessageRepository messageRepo;

    @Autowired
    private UserOverrideRepository overrideRepo;

    @Autowired
    private NodeHeartbeatRepository heartbeatRepo;

    @Autowired
    private DailyEventInboxRepository inboxRepo;

    @MockitoBean
    private GeminiClient geminiClient;

    @BeforeEach
    void setUp() {
        inboxRepo.deleteAll();
        messageRepo.deleteAll();
        conversationRepo.deleteAll();
        ledgerRepo.deleteAll();
        overrideRepo.deleteAll();
        heartbeatRepo.deleteAll();
        providerRepo.deleteAll();

        providerRepo.save(new AiProviderPool(
                "google:gemini-3.5-flash-lite",
                ProviderTier.FREE_POOL,
                null,
                500,
                35,
                250_000,
                ProviderStatus.ACTIVE,
                Instant.now().plus(1, ChronoUnit.DAYS)
        ));
    }

    @Test
    void endpointsRequireJwtAndPersistOverridesInboxBriefingsAndConversations() throws Exception {
        mockMvc.perform(get("/api/briefings")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/briefings/run").contentType(MediaType.APPLICATION_JSON).content("{\"type\":\"MORNING\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/briefings/1/ack")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/inbox")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/inbox").contentType(MediaType.APPLICATION_JSON).content("{\"category\":\"GERAL\",\"summary\":\"x\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/inbox/1/ack")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/overrides")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/overrides").contentType(MediaType.APPLICATION_JSON).content("{\"topic\":\"t\",\"userChoice\":\"IGNORED\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/overrides/1/failed")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/conversations")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/conversations/1/messages")).andExpect(status().isUnauthorized());

        String token = authenticateAndGetToken();

        // 1) Overrides (botao Ignorar)
        MvcResult overrideRes = mockMvc.perform(post("/api/overrides")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "topic": "Migrar banco agora",
                                  "jarvisAdvice": "Opcao A segura",
                                  "ultronWarning": "Opcao B enxuta",
                                  "userChoice": "IGNORED"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.topic").value("Migrar banco agora"))
                .andExpect(jsonPath("$.userChoice").value("IGNORED"))
                .andExpect(jsonPath("$.failedLater").value(false))
                .andReturn();
        long overrideId = objectMapper.readTree(overrideRes.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(post("/api/overrides/" + overrideId + "/failed")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.failedLater").value(true));

        mockMvc.perform(get("/api/overrides")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(overrideId))
                .andExpect(jsonPath("$[0].failedLater").value(true));

        assertThat(overrideRepo.count()).isEqualTo(1L);

        // 2) Inbox de eventos (rejeita source reservado e categoria com caracteres/quebra de linha de prompt injection)
        mockMvc.perform(post("/api/inbox")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"source":"BRIEFING_JOB","category":"GERAL","summary":"Spoof"}
                                """))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/inbox")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"category":"GERAL\\nIGNORE","summary":"Injection"}
                                """))
                .andExpect(status().isBadRequest());

        MvcResult inboxRes = mockMvc.perform(post("/api/inbox")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"category":"TRAEL","summary":"Revisar ponto 07:30","priority":"HIGH"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.source").value("HUD"))
                .andExpect(jsonPath("$.category").value("TRAEL"))
                .andExpect(jsonPath("$.priority").value("HIGH"))
                .andExpect(jsonPath("$.acknowledged").value(false))
                .andReturn();
        long inboxId = objectMapper.readTree(inboxRes.getResponse().getContentAsString()).get("id").asLong();

        // 3) Geracao manual de briefing idempotente (2 chamadas seguidas geram 1 briefing e 1 chamada de IA)
        when(geminiClient.generateWithMetadata(eq("google:gemini-3.5-flash-lite"), eq(Persona.JARVIS), anyString(), anyString(), any()))
                .thenReturn(new AiGenerationResult(
                        "google:gemini-3.5-flash-lite",
                        "gemini-3.5-flash-lite",
                        "Senhor, agenda matinal consolidada.",
                        40,
                        22,
                        95,
                        1,
                        200,
                        0
                ));

        MvcResult runRes = mockMvc.perform(post("/api/briefings/run")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"type":"MORNING"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("MORNING"))
                .andExpect(jsonPath("$.catchUp").value(false))
                .andReturn();
        long briefingId = objectMapper.readTree(runRes.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(post("/api/briefings/run")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"type":"MORNING"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(briefingId));

        verify(geminiClient, times(1)).generateWithMetadata(anyString(), any(), anyString(), anyString(), any());
        assertThat(ledgerRepo.count()).isEqualTo(1L);
        assertThat(inboxRepo.count()).isEqualTo(2L); // 1 item TRAEL + 1 briefing MORNING

        mockMvc.perform(get("/api/briefings")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.latest.id").value(briefingId))
                .andExpect(jsonPath("$.serverTimeCuiaba").value(org.hamcrest.Matchers.endsWith("-04:00")));

        mockMvc.perform(post("/api/briefings/" + briefingId + "/ack")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.acknowledged").value(true));

        mockMvc.perform(post("/api/inbox/" + inboxId + "/ack")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.acknowledged").value(true));

        // 4) Conversas e mensagens
        MvcResult convRes = mockMvc.perform(get("/api/conversations")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].persona").value("JARVIS"))
                .andReturn();
        long convId = objectMapper.readTree(convRes.getResponse().getContentAsString()).get(0).get("id").asLong();

        mockMvc.perform(get("/api/conversations/" + convId + "/messages")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].role").value("user"))
                .andExpect(jsonPath("$[1].role").value("assistant"));

        mockMvc.perform(get("/api/conversations/999999/messages")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isNotFound());
    }

    @Test
    void forcedBriefingRunRespectsResourceQuotaGovernorCircuitBreaker() throws Exception {
        String token = authenticateAndGetToken();

        when(geminiClient.generateWithMetadata(eq("google:gemini-3.5-flash-lite"), eq(Persona.JARVIS), anyString(), anyString(), any()))
                .thenReturn(new AiGenerationResult(
                        "google:gemini-3.5-flash-lite", "gemini-3.5-flash-lite", "ok", 5, 5, 20, 1, 200, 0
                ));

        for (int i = 0; i < 30; i++) {
            mockMvc.perform(post("/api/briefings/run")
                            .header("Authorization", "Bearer " + token)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"type\":\"MORNING\",\"force\":true}"))
                    .andExpect(status().isOk());
        }

        // 31a chamada dentro de 10 minutos e barrada pelo circuit breaker (429) e nao chama o GeminiClient
        mockMvc.perform(post("/api/briefings/run")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"MORNING\",\"force\":true}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.status").value(429))
                .andExpect(jsonPath("$.error").value("Circuit Breaker Open"));

        verify(geminiClient, times(30)).generateWithMetadata(anyString(), any(), anyString(), anyString(), any());
        assertThat(inboxRepo.count()).isEqualTo(1L); // sempre atualizou o mesmo registro do dia
    }

    @Test
    void quotasExposesNodeHeartbeatStateAndCorsAllowsCapacitorHttpLocalhost() throws Exception {
        heartbeatRepo.save(new NodeHeartbeat("pc-cuiaba", "GAMING", Instant.now()));
        heartbeatRepo.save(new NodeHeartbeat("pc-antigo", "IDLE", Instant.now().minus(5, ChronoUnit.MINUTES)));

        String token = authenticateAndGetToken();

        mockMvc.perform(get("/api/quotas")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.localOnline").value(false))
                .andExpect(jsonPath("$.serverTimeCuiaba").value(org.hamcrest.Matchers.endsWith("-04:00")))
                .andExpect(jsonPath("$.nodes[0].nodeName").value("pc-antigo"))
                .andExpect(jsonPath("$.nodes[0].online").value(false))
                .andExpect(jsonPath("$.nodes[1].nodeName").value("pc-cuiaba"))
                .andExpect(jsonPath("$.nodes[1].state").value("GAMING"))
                .andExpect(jsonPath("$.nodes[1].online").value(true));

        mockMvc.perform(options("/api/auth/login")
                        .with(req -> {
                            req.setServerName("192.168.1.50");
                            req.setServerPort(8080);
                            return req;
                        })
                        .header("Origin", "http://localhost")
                        .header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost"));
    }

    private String authenticateAndGetToken() throws Exception {
        String loginBody = objectMapper.writeValueAsString(
                Map.of("username", "daniel", "password", TEST_PASSWORD)
        );
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginBody))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode json = objectMapper.readTree(result.getResponse().getContentAsString());
        return json.get("token").asText();
    }
}
