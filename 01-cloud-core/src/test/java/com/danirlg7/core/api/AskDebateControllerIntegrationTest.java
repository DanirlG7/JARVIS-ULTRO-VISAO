package com.danirlg7.core.api;

import com.danirlg7.core.ai.AiGenerationResult;
import com.danirlg7.core.ai.AiProviderException;
import com.danirlg7.core.ai.GeminiClient;
import com.danirlg7.core.ai.LocalWorkerOllamaClient;
import com.danirlg7.core.finops.AiProviderPool;
import com.danirlg7.core.finops.AiProviderPoolRepository;
import com.danirlg7.core.finops.AiTokenLedger;
import com.danirlg7.core.finops.AiTokenLedgerRepository;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.finops.ProviderStatus;
import com.danirlg7.core.finops.ProviderTier;
import com.danirlg7.core.node.NodeHeartbeat;
import com.danirlg7.core.node.NodeHeartbeatRepository;
import com.danirlg7.core.orchestrator.ChatConversationRepository;
import com.danirlg7.core.orchestrator.ChatMessage;
import com.danirlg7.core.orchestrator.ChatMessageRepository;
import com.danirlg7.core.orchestrator.UserOverride;
import com.danirlg7.core.orchestrator.UserOverrideRepository;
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
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClientException;

import java.net.SocketTimeoutException;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class AskDebateControllerIntegrationTest {

    private static final String TEST_PASSWORD = "AskDebatePassword#2026!";
    private static final String TEST_PASSWORD_HASH = new BCryptPasswordEncoder().encode(TEST_PASSWORD);

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("app.security.admin-user", () -> "daniel");
        registry.add("app.security.admin-password-hash", () -> TEST_PASSWORD_HASH);
        registry.add("app.security.worker-api-key", () -> "test-worker-api-key-0123456789abcdef");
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

    @MockitoBean
    private GeminiClient geminiClient;

    @MockitoBean
    private LocalWorkerOllamaClient localWorkerOllamaClient;

    @BeforeEach
    void setUp() {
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
                35, // permite testar circuit breaker de 30 chamadas antes de bater RPM
                250_000,
                ProviderStatus.ACTIVE,
                Instant.now().plus(1, ChronoUnit.DAYS)
        ));
    }

    @Test
    void askRequiresJwtAndPersistsConversationMessagesAndLedger() throws Exception {
        mockMvc.perform(post("/api/ask")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"persona\":\"JARVIS\",\"message\":\"Status?\"}"))
                .andExpect(status().isUnauthorized());

        String token = authenticateAndGetToken();

        when(geminiClient.generateWithMetadata(eq("google:gemini-3.5-flash-lite"), eq(Persona.JARVIS), anyString(), anyString(), any()))
                .thenReturn(new AiGenerationResult(
                        "google:gemini-3.5-flash-lite",
                        "gemini-3.5-flash-lite",
                        "Senhor, backup concluido.",
                        35,
                        18,
                        120,
                        1,
                        200,
                        0
                ));

        mockMvc.perform(post("/api/ask")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"persona":"JARVIS","message":"Status do backup?"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.persona").value("JARVIS"))
                .andExpect(jsonPath("$.provider").value("google:gemini-3.5-flash-lite"))
                .andExpect(jsonPath("$.reply").value("Senhor, backup concluido."))
                .andExpect(jsonPath("$.tokensIn").value(35))
                .andExpect(jsonPath("$.tokensOut").value(18));

        assertThat(conversationRepo.count()).isEqualTo(1L);
        List<ChatMessage> messages = messageRepo.findAll();
        assertThat(messages).hasSize(2);
        assertThat(messages).extracting(ChatMessage::getRole).containsExactly("user", "assistant");

        List<AiTokenLedger> ledgers = ledgerRepo.findAll();
        assertThat(ledgers).hasSize(1);
        assertThat(ledgers.getFirst().getPersona()).isEqualTo(Persona.JARVIS);
        assertThat(ledgers.getFirst().getTokensIn()).isEqualTo(35);
        assertThat(ledgers.getFirst().getTokensOut()).isEqualTo(18);
        assertThat(ledgers.getFirst().getHttpStatus()).isEqualTo(200);

        AiProviderPool pool = providerRepo.findByProviderName("google:gemini-3.5-flash-lite").orElseThrow();
        assertThat(pool.getRequestsUsedToday()).isEqualTo(1);
        assertThat(pool.getTokensUsedToday()).isEqualTo(53L);
    }

    @Test
    void askValidatesPersonaAndSupportsCriticalManualHandoff() throws Exception {
        String token = authenticateAndGetToken();

        mockMvc.perform(post("/api/ask")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"persona":"INVALIDA","message":"Oi"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        mockMvc.perform(post("/api/ask")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"persona":"ULTRON","message":"Refatorar nucleo","complexity":"CRITICAL"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.provider").value("manual-handoff"));

        verify(geminiClient, never()).generateWithMetadata(anyString(), any(), anyString(), anyString(), any());
    }

    @Test
    void askRecords429InLedgerMovesProviderToCooldownAndReturns503WithoutStackTrace() throws Exception {
        String token = authenticateAndGetToken();

        when(geminiClient.generateWithMetadata(anyString(), any(Persona.class), anyString(), anyString(), any()))
                .thenThrow(new AiProviderException(
                        "Erro HTTP 429 na chamada ao modelo gemini-3.5-flash-lite",
                        "google:gemini-3.5-flash-lite",
                        429,
                        1,
                        1,
                        85
                ));

        MvcResult res = mockMvc.perform(post("/api/ask")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"persona":"JARVIS","message":"Teste 429"}
                                """))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.status").value(503))
                .andExpect(jsonPath("$.error").value("Service Unavailable"))
                .andReturn();

        assertThat(res.getResponse().getContentAsString()).doesNotContain("AiProviderException", "stackTrace");

        List<AiTokenLedger> ledgers = ledgerRepo.findAll();
        assertThat(ledgers).hasSize(1);
        assertThat(ledgers.getFirst().getHttpStatus()).isEqualTo(429);
        assertThat(ledgers.getFirst().getRateLimited429Count()).isEqualTo(1);

        AiProviderPool pool = providerRepo.findByProviderName("google:gemini-3.5-flash-lite").orElseThrow();
        assertThat(pool.getStatus()).isEqualTo(ProviderStatus.COOLDOWN);
        assertThat(pool.getRequestsUsedToday()).isEqualTo(1);
    }

    @Test
    void debateRecordsThreeIndividualLedgerRowsAndLoadsUserOverridesFromDb() throws Exception {
        overrideRepo.save(new UserOverride(
                "Deploy sem backup",
                "Fazer dump antes",
                "Mark I fragil",
                "Deploy direto",
                true,
                Instant.now().minus(1, ChronoUnit.HOURS)
        ));

        String token = authenticateAndGetToken();

        when(geminiClient.generateWithMetadata(anyString(), eq(Persona.JARVIS), anyString(), anyString(), any()))
                .thenReturn(new AiGenerationResult("google:gemini-3.5-flash-lite", "gemini-3.5-flash-lite", "Opcao A segura", 20, 10, 80, 1, 200, 0));
        when(geminiClient.generateWithMetadata(anyString(), eq(Persona.ULTRON), anyString(), contains("Deploy sem backup"), any()))
                .thenReturn(new AiGenerationResult("google:gemini-3.5-flash-lite", "gemini-3.5-flash-lite", "Opcao B enxuta", 30, 15, 90, 1, 200, 0));
        when(geminiClient.generateWithMetadata(anyString(), eq(Persona.VISAO), anyString(), anyString(), any()))
                .thenReturn(new AiGenerationResult("google:gemini-3.5-flash-lite", "gemini-3.5-flash-lite", "2 caminhos", 25, 12, 70, 1, 200, 0));

        mockMvc.perform(post("/api/debate")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"idea":"Automatizar deploy"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.optionA").value("Opcao A segura"))
                .andExpect(jsonPath("$.optionB").value("Opcao B enxuta"))
                .andExpect(jsonPath("$.synthesis").value("2 caminhos"))
                .andExpect(jsonPath("$.callsCount").value(3))
                .andExpect(jsonPath("$.totalTokensIn").value(75))
                .andExpect(jsonPath("$.totalTokensOut").value(37));

        List<AiTokenLedger> ledgers = ledgerRepo.findAll();
        assertThat(ledgers).hasSize(3);
        assertThat(ledgers).extracting(AiTokenLedger::getPersona)
                .containsExactly(Persona.JARVIS, Persona.ULTRON, Persona.VISAO);

        AiProviderPool pool = providerRepo.findByProviderName("google:gemini-3.5-flash-lite").orElseThrow();
        assertThat(pool.getRequestsUsedToday()).isEqualTo(3);
        assertThat(pool.getTokensUsedToday()).isEqualTo(112L);
    }

    @Test
    void circuitBreakerBlocks31stAskCallWithin10Minutes() throws Exception {
        String token = authenticateAndGetToken();

        when(geminiClient.generateWithMetadata(anyString(), any(Persona.class), anyString(), anyString(), any()))
                .thenReturn(new AiGenerationResult("google:gemini-3.5-flash-lite", "gemini-3.5-flash-lite", "ok", 5, 5, 10, 1, 200, 0));

        for (int i = 0; i < 30; i++) {
            mockMvc.perform(post("/api/ask")
                            .header("Authorization", "Bearer " + token)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"persona":"JARVIS","message":"Ping"}
                                    """))
                    .andExpect(status().isOk());
        }

        mockMvc.perform(post("/api/ask")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"persona":"JARVIS","message":"Ping 31"}
                                """))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.status").value(429))
                .andExpect(jsonPath("$.error").value("Circuit Breaker Open"));
    }

    @Test
    void lowComplexityRoutesToLocalWhenOnlineFallsBackToGoogleWhenOfflineAndSensitiveIsFailClosed() throws Exception {
        Instant reset = Instant.now().plus(1, ChronoUnit.DAYS);
        providerRepo.save(new AiProviderPool(
                "ollama-qwen-7b", ProviderTier.LOCAL, null, null, null, null, ProviderStatus.ACTIVE, reset
        ));
        providerRepo.save(new AiProviderPool(
                "groq:allam-2-7b", ProviderTier.FREE_POOL, 500_000L, 7_000, 30, 6_000, ProviderStatus.ACTIVE, reset
        ));
        heartbeatRepo.save(new NodeHeartbeat("pc-cuiaba", "IDLE", Instant.now()));

        String token = authenticateAndGetToken();
        when(localWorkerOllamaClient.generateWithMetadata(eq("ollama-qwen-7b"), eq(Persona.JARVIS), anyString(), anyString(), any()))
                .thenReturn(new AiGenerationResult("ollama-qwen-7b", "qwen2.5-coder:7b", "Resposta local ok", 18, 9, 55, 1, 200, 0));
        when(geminiClient.generateWithMetadata(eq("google:gemini-3.5-flash-lite"), eq(Persona.JARVIS), anyString(), anyString(), any()))
                .thenReturn(new AiGenerationResult("google:gemini-3.5-flash-lite", "gemini-3.5-flash-lite", "Rota Google ok", 12, 8, 40, 1, 200, 0));

        // 1) Nao sensivel em LOW com worker online usa ollama-qwen-7b local (groq segue fora ate cliente proprio)
        mockMvc.perform(post("/api/ask")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"persona":"JARVIS","message":"Resumo rapido","complexity":"LOW","sensitive":false}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.provider").value("ollama-qwen-7b"))
                .andExpect(jsonPath("$.reply").value("Resposta local ok"));

        // 2) Dado sensivel em NORMAL usa estritamente ollama-qwen-7b e nunca chama GeminiClient
        mockMvc.perform(post("/api/ask")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"persona":"JARVIS","message":"Fatura confidencial","complexity":"NORMAL","sensitive":true}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.provider").value("ollama-qwen-7b"));

        verify(geminiClient, never()).generateWithMetadata(anyString(), any(), anyString(), anyString(), any());

        // 3) Se worker entrar em GAMING/offline e responder 503 para dado sensivel, falha fechado (503) sem fallback para Google
        when(localWorkerOllamaClient.generateWithMetadata(eq("ollama-qwen-7b"), eq(Persona.JARVIS), anyString(), anyString(), any()))
                .thenThrow(new AiProviderException("Worker Ollama local indisponivel", "ollama-qwen-7b", 503, false, 1, 0, 20, null));

        mockMvc.perform(post("/api/ask")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"persona":"JARVIS","message":"Outro dado sensivel","complexity":"NORMAL","sensitive":true}
                                """))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.status").value(503));

        verify(geminiClient, never()).generateWithMetadata(anyString(), any(), anyString(), anyString(), any());

        // 4) Com no local em GAMING, nao sensivel em LOW faz fallback para Google, mas dado sensivel (mesmo CRITICAL) bloqueia em 503
        heartbeatRepo.deleteAll();
        heartbeatRepo.save(new NodeHeartbeat("pc-cuiaba", "GAMING", Instant.now()));

        mockMvc.perform(post("/api/ask")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"persona":"JARVIS","message":"Pergunta nao sensivel durante jogo","complexity":"LOW","sensitive":false}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.provider").value("google:gemini-3.5-flash-lite"));

        mockMvc.perform(post("/api/ask")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"persona":"ULTRON","message":"Segredo durante jogo","complexity":"CRITICAL","sensitive":true}
                                """))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.status").value(503));

        // 5) Debate sensivel com no offline falha fechado (503) sem tocar no GeminiClient
        mockMvc.perform(post("/api/debate")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"idea":"Decisao financeira sigilosa","sensitive":true}
                                """))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.status").value(503));

        // Apenas a chamada nao-sensivel (item 4) atingiu o GeminiClient
        verify(geminiClient).generateWithMetadata(eq("google:gemini-3.5-flash-lite"), eq(Persona.JARVIS), anyString(), anyString(), any());
    }

    @Test
    void askMapsRestClientExceptionTo502RecordsLedgerAndReturnsHelpful400WithUtf8() throws Exception {
        String token = authenticateAndGetToken();

        // P2: complexity invalida retorna 400 com mensagem util dos valores aceitos e charset UTF-8
        MvcResult badComplexity = mockMvc.perform(post("/api/ask")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"persona":"JARVIS","message":"Teste","complexity":"SIMPLE"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.error").value("Complexidade invalida: use LOW, NORMAL, MEDIUM ou CRITICAL"))
                .andReturn();
        assertThat(badComplexity.getResponse().getHeader("Content-Type")).containsIgnoringCase("UTF-8");

        // P1: RestClientException inesperado e mapeado para 502 uniforme, gravado no ledger e incrementa pool
        when(geminiClient.generateWithMetadata(anyString(), any(Persona.class), anyString(), anyString(), any()))
                .thenThrow(new RestClientException("Falha simulada de transporte"));

        MvcResult upstreamFailure = mockMvc.perform(post("/api/ask")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"persona":"JARVIS","message":"Teste falha provedor","complexity":"NORMAL"}
                                """))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.status").value(502))
                .andExpect(jsonPath("$.error").value("Bad Gateway"))
                .andReturn();

        assertThat(upstreamFailure.getResponse().getHeader("Content-Type")).containsIgnoringCase("UTF-8");
        assertThat(upstreamFailure.getResponse().getContentAsString())
                .doesNotContain("RestClientException", "stackTrace", "Falha simulada");

        List<AiTokenLedger> ledgers = ledgerRepo.findAll();
        assertThat(ledgers).hasSize(1);
        assertThat(ledgers.getFirst().getHttpStatus()).isEqualTo(502);
        assertThat(ledgers.getFirst().getRateLimited429Count()).isZero();

        AiProviderPool pool = providerRepo.findByProviderName("google:gemini-3.5-flash-lite").orElseThrow();
        assertThat(pool.getRequestsUsedToday()).isEqualTo(1);
        assertThat(pool.getStatus()).isEqualTo(ProviderStatus.ACTIVE);
    }

    @Test
    void askMapsTimeoutTo504RecordsNullHttpStatusInLedgerAndRetryUsesSingleCircuitBreakerSlot() throws Exception {
        String token = authenticateAndGetToken();

        // P1: timeout/ResourceAccessException retorna 504 uniforme, grava tokens 0/0 e http_status NULL no ledger
        when(geminiClient.generateWithMetadata(anyString(), any(Persona.class), anyString(), anyString(), any()))
                .thenThrow(new ResourceAccessException("Read timed out", new SocketTimeoutException("Read timed out")));

        MvcResult timeoutResult = mockMvc.perform(post("/api/ask")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"persona":"JARVIS","message":"Teste timeout","complexity":"NORMAL"}
                                """))
                .andExpect(status().isGatewayTimeout())
                .andExpect(jsonPath("$.status").value(504))
                .andExpect(jsonPath("$.error").value("Gateway Timeout"))
                .andReturn();

        assertThat(timeoutResult.getResponse().getHeader("Content-Type")).containsIgnoringCase("UTF-8");
        assertThat(timeoutResult.getResponse().getContentAsString())
                .doesNotContain("ResourceAccessException", "SocketTimeoutException", "stackTrace");

        List<AiTokenLedger> afterTimeout = ledgerRepo.findAll();
        assertThat(afterTimeout).hasSize(1);
        assertThat(afterTimeout.getFirst().getTokensIn()).isZero();
        assertThat(afterTimeout.getFirst().getTokensOut()).isZero();
        assertThat(afterTimeout.getFirst().getHttpStatus()).isNull();
        assertThat(afterTimeout.getFirst().getAttemptCount()).isEqualTo(1);

        // P2: chamada com retry (attemptCount=2) consome apenas 1 unidade do circuit breaker por tentativa logica
        when(geminiClient.generateWithMetadata(anyString(), any(Persona.class), anyString(), anyString(), any()))
                .thenReturn(new AiGenerationResult("google:gemini-3.5-flash-lite", "gemini-3.5-flash-lite", "ok retry", 10, 5, 45, 2, 200, 0))
                .thenReturn(new AiGenerationResult("google:gemini-3.5-flash-lite", "gemini-3.5-flash-lite", "ok", 10, 5, 20, 1, 200, 0));

        for (int i = 0; i < 29; i++) {
            mockMvc.perform(post("/api/ask")
                            .header("Authorization", "Bearer " + token)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"persona":"JARVIS","message":"Ping logico","complexity":"NORMAL"}
                                    """))
                    .andExpect(status().isOk());
        }

        // 31a chamada logica (1 timeout + 29 sucesso) dispara o circuit breaker de 30 chamadas/10min
        mockMvc.perform(post("/api/ask")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"persona":"JARVIS","message":"Ping 31","complexity":"NORMAL"}
                                """))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.status").value(429));

        List<AiTokenLedger> allLedgers = ledgerRepo.findAll();
        assertThat(allLedgers).hasSize(30);
        assertThat(allLedgers.get(1).getAttemptCount()).isEqualTo(2);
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
