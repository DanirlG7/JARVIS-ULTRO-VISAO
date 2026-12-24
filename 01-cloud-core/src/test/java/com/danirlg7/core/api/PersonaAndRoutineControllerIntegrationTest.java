package com.danirlg7.core.api;

import com.danirlg7.core.ai.AiCallOptions;
import com.danirlg7.core.ai.AiGenerationResult;
import com.danirlg7.core.ai.GeminiClient;
import com.danirlg7.core.ai.LocalWorkerOllamaClient;
import com.danirlg7.core.finops.AiProviderPool;
import com.danirlg7.core.finops.AiProviderPoolRepository;
import com.danirlg7.core.finops.AiTokenLedgerRepository;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.finops.ProviderStatus;
import com.danirlg7.core.finops.ProviderTier;
import com.danirlg7.core.node.NodeHeartbeat;
import com.danirlg7.core.node.NodeHeartbeatRepository;
import com.danirlg7.core.orchestrator.ChatConversationRepository;
import com.danirlg7.core.orchestrator.ChatMessage;
import com.danirlg7.core.orchestrator.ChatMessageRepository;
import com.danirlg7.core.persona.PersonaProfileRepository;
import com.danirlg7.core.scheduler.BackupHistoryRepository;
import com.danirlg7.core.scheduler.DailyEventInbox;
import com.danirlg7.core.scheduler.DailyEventInboxRepository;
import com.danirlg7.core.scheduler.DailyRoutineRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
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
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class PersonaAndRoutineControllerIntegrationTest {

    private static final String TEST_PASSWORD = "JarvisPersona#2026!";
    private static final String TEST_PASSWORD_HASH = new BCryptPasswordEncoder().encode(TEST_PASSWORD);
    private static final String WORKER_KEY = "test-worker-api-key-0123456789abcdef";

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("app.security.admin-user", () -> "daniel");
        registry.add("app.security.admin-password-hash", () -> TEST_PASSWORD_HASH);
        registry.add("app.security.worker-api-key", () -> WORKER_KEY);
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private PersonaProfileRepository profileRepo;

    @Autowired
    private DailyRoutineRepository routineRepo;

    @Autowired
    private BackupHistoryRepository backupRepo;

    @Autowired
    private DailyEventInboxRepository inboxRepo;

    @Autowired
    private AiProviderPoolRepository providerRepo;

    @Autowired
    private AiTokenLedgerRepository ledgerRepo;

    @Autowired
    private ChatConversationRepository conversationRepo;

    @Autowired
    private ChatMessageRepository messageRepo;

    @Autowired
    private NodeHeartbeatRepository heartbeatRepo;

    @MockitoBean
    private GeminiClient geminiClient;

    @MockitoBean
    private LocalWorkerOllamaClient localWorkerOllamaClient;

    @BeforeEach
    void setUp() {
        inboxRepo.deleteAll();
        backupRepo.deleteAll();
        routineRepo.deleteAll();
        profileRepo.deleteAll();
        messageRepo.deleteAll();
        conversationRepo.deleteAll();
        ledgerRepo.deleteAll();
        heartbeatRepo.deleteAll();
        providerRepo.deleteAll();

        Instant reset = Instant.now().plus(1, ChronoUnit.DAYS);
        providerRepo.save(new AiProviderPool(
                "google:gemini-3.5-flash-lite", ProviderTier.FREE_POOL, null, 500, 15, 250_000, ProviderStatus.ACTIVE, reset
        ));
        providerRepo.save(new AiProviderPool(
                "ollama-qwen-7b", ProviderTier.LOCAL, null, null, null, null, ProviderStatus.ACTIVE, reset
        ));
    }

    @Test
    void enforcesJwtAndApiKeyOnNewEndpointsAndAllowsProfileEditingWithMemoryAndFailClosedSensitiveDefault() throws Exception {
        mockMvc.perform(get("/api/personas")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/routines")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/routines/today")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/backups")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/internal/backups")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fileName\":\"ultron.sql.gz\"}"))
                .andExpect(status().isUnauthorized());

        String token = authenticateAndGetToken();

        // 1) Lista 3 perfis semeados automaticamente
        mockMvc.perform(get("/api/personas").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].slug").value("jarvis"))
                .andExpect(jsonPath("$[1].slug").value("ultron"))
                .andExpect(jsonPath("$[2].slug").value("visao"));

        // 2) Rejeita temperatura fora da faixa (0.00..2.00)
        mockMvc.perform(put("/api/personas/jarvis")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "J.A.R.V.I.S.",
                                  "subtitle": "Mordomo Customizado",
                                  "accentTheme": "CYAN",
                                  "systemPrompt": "Prompt customizado",
                                  "temperature": 2.50,
                                  "maxOutputTokens": 2048,
                                  "defaultComplexity": "NORMAL",
                                  "sensitiveByDefault": false,
                                  "tone": "Direto",
                                  "verbosity": "CONCISE",
                                  "sarcasmLevel": "SURGICAL",
                                  "addressing": "Senhor",
                                  "userContext": "TRAEL 07:30 e UNIC 19:00"
                                }
                                """))
                .andExpect(status().isBadRequest());

        // 3) Atualiza perfil JARVIS com parametros personalizados
        mockMvc.perform(put("/api/personas/jarvis")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "J.A.R.V.I.S. Mk2",
                                  "subtitle": "Mordomo Customizado",
                                  "accentTheme": "CYAN",
                                  "systemPrompt": "PROMPT_CUSTOM_JARVIS",
                                  "temperature": 0.15,
                                  "maxOutputTokens": 2048,
                                  "defaultComplexity": "NORMAL",
                                  "sensitiveByDefault": false,
                                  "tone": "Tecnico e seco",
                                  "verbosity": "BALANCED",
                                  "sarcasmLevel": "SURGICAL",
                                  "addressing": "Daniel",
                                  "userContext": "FICHA_CUSTOM_TRAEL_UNIC"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("J.A.R.V.I.S. Mk2"))
                .andExpect(jsonPath("$.temperature").value(0.15))
                .andExpect(jsonPath("$.maxOutputTokens").value(2048));

        // Adiciona item privado na inbox para provar que FREE_POOL nao recebe texto cru quando sensitive=false
        inboxRepo.save(new DailyEventInbox("HUD", "FATURA", "SENHA_BANCARIA_SECRETA", Instant.now(), "HIGH", false));

        // 4) Turno 1 com JARVIS: verifica systemPrompt customizado + AiCallOptions + isolamento de inbox
        when(geminiClient.generateWithMetadata(eq("google:gemini-3.5-flash-lite"), eq(Persona.JARVIS), anyString(), anyString(), any()))
                .thenReturn(new AiGenerationResult("google:gemini-3.5-flash-lite", "gemini-3.5-flash-lite",
                        "Entendido, Daniel. Monitorando TRAEL.", 25, 12, 50, 1, 200, 0));

        MvcResult turn1 = mockMvc.perform(post("/api/ask")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"persona":"JARVIS","message":"Qual minha rotina principal?","sensitive":false}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.persona").value("JARVIS"))
                .andReturn();
        long convId = objectMapper.readTree(turn1.getResponse().getContentAsString()).get("conversationId").asLong();

        ArgumentCaptor<String> sysCaptor = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<AiCallOptions> optCaptor = ArgumentCaptor.forClass(AiCallOptions.class);
        verify(geminiClient).generateWithMetadata(
                eq("google:gemini-3.5-flash-lite"), eq(Persona.JARVIS), sysCaptor.capture(), anyString(), optCaptor.capture()
        );
        assertThat(sysCaptor.getValue())
                .contains("PROMPT_CUSTOM_JARVIS")
                .contains("FICHA_CUSTOM_TRAEL_UNIC")
                .contains("Inbox pendente: 1 item(ns)")
                .doesNotContain("SENHA_BANCARIA_SECRETA");
        assertThat(optCaptor.getValue().temperature()).isEqualTo(0.15);
        assertThat(optCaptor.getValue().maxOutputTokens()).isEqualTo(2048);

        // 5) Turno 2 no mesmo fio com handoff @ultron: envia memoria real do turno 1 para o ULTRON
        when(geminiClient.generateWithMetadata(eq("google:gemini-3.5-flash-lite"), eq(Persona.ULTRON), anyString(), anyString(), any()))
                .thenReturn(new AiGenerationResult("google:gemini-3.5-flash-lite", "gemini-3.5-flash-lite",
                        "Auditoria concluida.", 30, 10, 45, 1, 200, 0));

        mockMvc.perform(post("/api/ask")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"persona":"JARVIS","message":"@ultron revise o que falamos acima","conversationId":%d,"allowPersonaHandoff":true}
                                """.formatted(convId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.conversationId").value(convId))
                .andExpect(jsonPath("$.persona").value("ULTRON"));

        ArgumentCaptor<String> ultronPromptCaptor = ArgumentCaptor.forClass(String.class);
        verify(geminiClient).generateWithMetadata(
                eq("google:gemini-3.5-flash-lite"), eq(Persona.ULTRON), anyString(), ultronPromptCaptor.capture(), any()
        );
        assertThat(ultronPromptCaptor.getValue())
                .contains("<historico_conversa_somente_leitura>")
                .contains("Qual minha rotina principal?")
                .contains("Entendido, Daniel. Monitorando TRAEL.");

        List<ChatMessage> msgs = messageRepo.findByConversationIdOrderByCreatedAtAscIdAsc(convId);
        assertThat(msgs).extracting(ChatMessage::getPersona)
                .containsExactly("JARVIS", "JARVIS", "ULTRON", "ULTRON");

        // 6) sensitiveByDefault=true no perfil forca fail-closed local mesmo sem flag no request
        mockMvc.perform(put("/api/personas/jarvis")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "displayName": "J.A.R.V.I.S. Mk2",
                                  "subtitle": "Mordomo Customizado",
                                  "accentTheme": "CYAN",
                                  "systemPrompt": "PROMPT_CUSTOM_JARVIS",
                                  "temperature": 0.15,
                                  "maxOutputTokens": 2048,
                                  "defaultComplexity": "NORMAL",
                                  "sensitiveByDefault": true,
                                  "tone": "Tecnico e seco",
                                  "verbosity": "BALANCED",
                                  "sarcasmLevel": "SURGICAL",
                                  "addressing": "Daniel",
                                  "userContext": "FICHA_CUSTOM_TRAEL_UNIC"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sensitiveByDefault").value(true));

        // PC offline -> 503 fail-closed
        mockMvc.perform(post("/api/ask")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"persona":"JARVIS","message":"Ler detalhes da fatura"}
                                """))
                .andExpect(status().isServiceUnavailable());

        // PC IDLE -> usa Ollama local e recebe resumo da inbox com seguranca
        heartbeatRepo.save(new NodeHeartbeat("pc-cuiaba", "IDLE", Instant.now()));
        when(localWorkerOllamaClient.generateWithMetadata(eq("ollama-qwen-7b"), eq(Persona.JARVIS), anyString(), anyString(), any()))
                .thenReturn(new AiGenerationResult("ollama-qwen-7b", "qwen2.5-coder:7b", "Lido localmente.", 40, 12, 60, 1, 200, 0));

        mockMvc.perform(post("/api/ask")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"persona":"JARVIS","message":"Ler detalhes da fatura"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.provider").value("ollama-qwen-7b"));

        ArgumentCaptor<String> localSysCaptor = ArgumentCaptor.forClass(String.class);
        verify(localWorkerOllamaClient).generateWithMetadata(
                eq("ollama-qwen-7b"), eq(Persona.JARVIS), localSysCaptor.capture(), anyString(), any()
        );
        assertThat(localSysCaptor.getValue()).contains("SENHA_BANCARIA_SECRETA");

        // 7) Reset restaura o perfil padrao do JARVIS (modo livre sem TRAEL)
        mockMvc.perform(post("/api/personas/jarvis/reset")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("J.A.R.V.I.S."))
                .andExpect(jsonPath("$.subtitle").value("Secretário Executivo Sênior e Radar de Urgências"))
                .andExpect(jsonPath("$.sensitiveByDefault").value(false))
                .andExpect(jsonPath("$.userContext").value(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("TRAEL"))));
    }

    @Test
    void managesDailyRoutinesBackupHistoryAndFeedsEnrichedBriefing() throws Exception {
        String token = authenticateAndGetToken();

        // 1) Registra rotina diaria e valida /api/routines/today
        MvcResult createRoutine = mockMvc.perform(post("/api/routines")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Revisar ponto na TRAEL",
                                  "category": "TRAEL",
                                  "scheduleType": "DAILY",
                                  "targetTime": "07:30",
                                  "priority": "HIGH",
                                  "active": true,
                                  "notes": "Checar banco de horas"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.category").value("TRAEL"))
                .andReturn();
        long routineId = objectMapper.readTree(createRoutine.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(get("/api/routines/today").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.routines[0].title").value("Revisar ponto na TRAEL"));

        // 2) Registra backup via rota interna (X-API-Key) e lista em /api/backups
        mockMvc.perform(post("/api/internal/backups")
                        .header("X-API-Key", WORKER_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "backupDate": "2026-12-06",
                                  "fileName": "ultron_2026-12-06.sql.gz",
                                  "sizeBytes": 4085,
                                  "remoteSynced": true,
                                  "verifiedRestore": true,
                                  "status": "SUCCESS"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.fileName").value("ultron_2026-12-06.sql.gz"));

        mockMvc.perform(get("/api/backups").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("SUCCESS"));

        // 3) Gera briefing matinal combinando rotina + backup
        when(geminiClient.generateWithMetadata(eq("google:gemini-3.5-flash-lite"), eq(Persona.JARVIS), anyString(), anyString(), any()))
                .thenReturn(new AiGenerationResult("google:gemini-3.5-flash-lite", "gemini-3.5-flash-lite",
                        "Briefing executivo gerado.", 20, 12, 40, 1, 200, 0));

        mockMvc.perform(post("/api/briefings/run")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"MORNING\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary").value(org.hamcrest.Matchers.containsString("Revisar ponto na TRAEL")))
                .andExpect(jsonPath("$.summary").value(org.hamcrest.Matchers.containsString("ultron_2026-12-06.sql.gz")));

        // 4) Atualiza e remove rotina
        mockMvc.perform(put("/api/routines/" + routineId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Ponto TRAEL Atualizado",
                                  "category": "TRAEL",
                                  "scheduleType": "DAILY",
                                  "targetTime": "07:45",
                                  "priority": "NORMAL",
                                  "active": true
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetTime").value("07:45"));

        mockMvc.perform(delete("/api/routines/" + routineId).header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());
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
