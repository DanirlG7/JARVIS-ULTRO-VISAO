package com.danirlg7.core.integrations.obsidian;

import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.node.LocalTaskQueueRepository;
import com.danirlg7.core.node.LocalWorkerActionClient;
import com.danirlg7.core.node.ProjectReport;
import com.danirlg7.core.node.ProjectReportRepository;
import com.danirlg7.core.node.WorkerOperationException;
import com.danirlg7.core.orchestrator.ChatConversation;
import com.danirlg7.core.orchestrator.ChatConversationRepository;
import com.danirlg7.core.orchestrator.ControlledToolExecutor;
import com.danirlg7.core.persona.ContextBuildRequest;
import com.danirlg7.core.persona.KnowledgeRagContextContributor;
import com.danirlg7.core.persona.PersonaProfile;
import com.danirlg7.core.persona.PersonaProfileService;
import com.danirlg7.core.persona.UserPreferenceService;
import com.danirlg7.core.rag.KnowledgeRagService;
import com.danirlg7.core.scheduler.BriefingService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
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
class ObsidianBridgeControllerIntegrationTest {

    private static final String TEST_PASSWORD = "ObsidianPassword#2026!";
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
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private KnowledgeRagService ragService;

    @Autowired
    private LocalTaskQueueRepository taskQueueRepo;

    @Autowired
    private UserPreferenceService preferenceService;

    @Autowired
    private ChatConversationRepository conversationRepo;

    @Autowired
    private ProjectReportRepository projectReportRepo;

    @Autowired
    private ControlledToolExecutor toolExecutor;

    @Autowired
    private KnowledgeRagContextContributor ragContributor;

    @Autowired
    private PersonaProfileService profileService;

    @Autowired
    private BriefingService briefingService;

    @MockitoBean
    private LocalWorkerActionClient workerActionClient;

    @BeforeEach
    void setupClean() {
        jdbcTemplate.update("DELETE FROM knowledge_embeddings");
        taskQueueRepo.deleteAll();
        projectReportRepo.deleteAll();
        conversationRepo.deleteAll();
    }

    @Test
    void shouldExposeInternalRagHashesAndSyncPruningWithoutTouchingOtherVaults() throws Exception {
        List<Double> vec = Collections.nCopies(768, 0.02);
        ragService.upsertBatch(List.of(
                new KnowledgeRagService.UpsertChunkInput(
                        "obsidian:estudos",
                        "estudos/java.md",
                        0,
                        "Java 21 virtual threads",
                        "hash-java-0",
                        vec
                ),
                new KnowledgeRagService.UpsertChunkInput(
                        "obsidian:estudos",
                        "estudos/java.md",
                        1,
                        "Chunk antigo removido",
                        "hash-java-1",
                        vec
                ),
                new KnowledgeRagService.UpsertChunkInput(
                        "obsidian:estudos",
                        "estudos/deletado.md",
                        0,
                        "Nota apagada no Obsidian",
                        "hash-del-0",
                        vec
                ),
                new KnowledgeRagService.UpsertChunkInput(
                        "01-ARQUITETURA",
                        "01-arquitetura/core.md",
                        0,
                        "Nucleo Spring Boot",
                        "hash-core-0",
                        vec
                )
        ));

        mockMvc.perform(get("/api/internal/rag/hashes").param("prefix", "estudos/"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/internal/rag/hashes")
                        .header("X-API-Key", WORKER_KEY)
                        .param("prefix", "estudos/"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hashes['estudos/java.md']['0']").value("hash-java-0"));

        mockMvc.perform(post("/api/internal/rag/sync")
                        .header("X-API-Key", WORKER_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "prefix": "estudos/",
                                  "activeFiles": [
                                    { "filePath": "estudos/java.md", "chunkCount": 1 }
                                  ]
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deletedCount").value(2));

        assertThat(ragService.status().totalChunks()).isEqualTo(2L);
        assertThat(ragService.status().distinctFiles()).isEqualTo(2L);
    }

    @Test
    void shouldServeObsidianStatusSearchWriteDailyReindexAndSyncBrainAndRemainNonBlockingOnBriefing() throws Exception {
        String token = loginJwt();
        List<Double> vec = Collections.nCopies(768, 0.03);
        ragService.upsertBatch(List.of(
                new KnowledgeRagService.UpsertChunkInput(
                        "01-ARQUITETURA",
                        "01-arquitetura/obsidian.md",
                        0,
                        "Integracao bidirecional com Obsidian e pgvector local",
                        "hash-obs",
                        vec
                )
        ));

        when(workerActionClient.getObsidianStatus()).thenReturn(
                new LocalWorkerActionClient.ObsidianStatusResult(
                        true,
                        "ACTIVE",
                        "C:/JARVIS-ULTRO-VISAO/04-knowledge-base",
                        List.of(new LocalWorkerActionClient.ObsidianVaultInfo(
                                "04-knowledge-base",
                                "C:/JARVIS-ULTRO-VISAO/04-knowledge-base",
                                6,
                                true
                        ))
                )
        );
        when(workerActionClient.searchObsidian(eq("pgvector"), any(), any())).thenReturn(
                new LocalWorkerActionClient.ObsidianSearchResult(
                        "pgvector",
                        "ACTIVE",
                        6,
                        List.of(new LocalWorkerActionClient.ObsidianNoteMatch(
                                "04-knowledge-base",
                                "JARVIS-ULTRO-VISAO",
                                "06-Projetos/JARVIS-ULTRO-VISAO.md",
                                "C:/JARVIS-ULTRO-VISAO/04-knowledge-base/06-Projetos/JARVIS-ULTRO-VISAO.md",
                                List.of("projeto"),
                                List.of("00-Painel-Cerebro"),
                                "Integracao pgvector local",
                                "2026-12-21T05:00:00Z",
                                90
                        ))
                )
        );
        when(workerActionClient.writeObsidianNote(any(), any(), any(), any(), any(), any(), any(), any(), any()))
                .thenReturn(new LocalWorkerActionClient.ObsidianWriteResult(
                        true,
                        "CREATED",
                        "05-Jarvis-Memoria/Licoes-Aprendidas.md",
                        "C:/JARVIS-ULTRO-VISAO/04-knowledge-base/05-Jarvis-Memoria/Licoes-Aprendidas.md",
                        240,
                        true,
                        "ACTIVE"
                ));
        when(workerActionClient.appendObsidianDaily(any(), any(), any(), any(), any()))
                .thenReturn(new LocalWorkerActionClient.ObsidianWriteResult(
                        true,
                        "DAILY_APPENDED",
                        "00-Entrada-e-Diario/2026-12-21.md",
                        "C:/JARVIS-ULTRO-VISAO/04-knowledge-base/00-Entrada-e-Diario/2026-12-21.md",
                        180,
                        false,
                        "ACTIVE"
                ));

        mockMvc.perform(get("/api/obsidian/status").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.workerOnline").value(true))
                .andExpect(jsonPath("$.vaults[0].name").value("04-knowledge-base"))
                .andExpect(jsonPath("$.rag.totalChunks").value(1));

        mockMvc.perform(get("/api/obsidian/search")
                        .header("Authorization", "Bearer " + token)
                        .param("q", "pgvector"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.liveMatches[0].relativePath").value("06-Projetos/JARVIS-ULTRO-VISAO.md"))
                .andExpect(jsonPath("$.semanticMatches[0].filePath").value("01-arquitetura/obsidian.md"));

        mockMvc.perform(post("/api/obsidian/note")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"folder\":\"06-Projetos\",\"filename\":\"Teste.md\",\"content\":\"Conteudo teste\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true));

        mockMvc.perform(post("/api/obsidian/daily/append")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"heading\":\"Nota Rapida\",\"content\":\"Lembrar de revisar backup\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.action").value("DAILY_APPENDED"));

        mockMvc.perform(post("/api/obsidian/reindex").header("Authorization", "Bearer " + token))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.taskType").value("RAG_INDEX"))
                .andExpect(jsonPath("$.mode").value("ALL_VAULTS"));

        preferenceService.upsert(new UserPreferenceService.SavePreferenceCommand(
                "estilo_obsidian", "ESTILO", "Usar links wikilinks nas notas", "MANUAL", new BigDecimal("0.9"), false, true
        ));
        ChatConversation conv = new ChatConversation("Arquitetura Obsidian", Persona.VISAO, Instant.now());
        conv.setCompressedSummary("- Decidido integrar Obsidian sem mover o repo");
        conversationRepo.save(conv);
        projectReportRepo.save(new ProjectReport("Cerebro", "Prompt", "Arquitetura", "Mark II", Instant.now()));

        mockMvc.perform(post("/api/obsidian/sync-brain").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.preferencesExported").value(1))
                .andExpect(jsonPath("$.compressedMemoriesExported").value(1))
                .andExpect(jsonPath("$.projectReportsExported").value(1))
                .andExpect(jsonPath("$.writtenFiles.length()").value(3));

        // Tools no chat: search_obsidian bloqueado sem sensitive=true; liberado em sensitive=true;
        // write_obsidian_note e append_obsidian_daily exigem CONFIRMATION_REQUIRED
        String toolReply = """
                <tool_call>{"tool":"search_obsidian","args":{"query":"pgvector"}}</tool_call>
                <tool_call>{"tool":"write_obsidian_note","args":{"folder":"06-Projetos","filename":"Ideia.md","content":"Rascunho"}}</tool_call>
                <tool_call>{"tool":"append_obsidian_daily","args":{"heading":"Ideia","content":"Anotar depois"}}</tool_call>
                """;
        var cloudOutcome = toolExecutor.executeToolsInReply(toolReply, false);
        assertThat(cloudOutcome.actionsExecuted().get(0).status()).isEqualTo("BLOCKED_PRIVACY");
        assertThat(cloudOutcome.actionsExecuted().get(1).status()).isEqualTo("CONFIRMATION_REQUIRED");
        assertThat(cloudOutcome.actionsExecuted().get(1).data()).containsEntry("confirmType", "OBSIDIAN_NOTE");
        assertThat(cloudOutcome.actionsExecuted().get(2).status()).isEqualTo("CONFIRMATION_REQUIRED");
        assertThat(cloudOutcome.actionsExecuted().get(2).data()).containsEntry("confirmType", "OBSIDIAN_DAILY");

        var localOutcome = toolExecutor.executeToolsInReply(
                "<tool_call>{\"tool\":\"search_obsidian\",\"args\":{\"query\":\"pgvector\"}}</tool_call>",
                true
        );
        assertThat(localOutcome.actionsExecuted().getFirst().status()).isEqualTo("OK");

        // RAG cue no chat respeita sensitive=true e bloqueia sensitive=false
        PersonaProfile jarvisProfile = profileService.getByPersona(Persona.JARVIS);
        assertThat(ragContributor.supports(new ContextBuildRequest(jarvisProfile, null, "busque nas minhas notas do obsidian", false, true, true, null)))
                .isFalse();
        assertThat(ragContributor.supports(new ContextBuildRequest(jarvisProfile, null, "busque nas minhas notas do obsidian", true, true, true, null)))
                .isTrue();

        // Briefing nao pode quebrar mesmo se o worker estiver offline/GAMING (503)
        when(workerActionClient.appendObsidianDaily(anyString(), anyString(), any(), anyList(), anyString()))
                .thenThrow(new WorkerOperationException(503, "Worker offline"));
        var briefing = briefingService.generateMorningBriefing(false, true, false);
        assertThat(briefing.id()).isNotNull();
        verify(workerActionClient).appendObsidianDaily(eq("Briefing Matinal (06:30)"), anyString(), any(), anyList(), eq("jarvis"));
    }

    private String loginJwt() throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "daniel",
                                "password", TEST_PASSWORD
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("token").asText();
    }
}
