package com.danirlg7.core.orchestrator;

import com.danirlg7.core.ai.AiEmbeddingResult;
import com.danirlg7.core.ai.AiGenerationResult;
import com.danirlg7.core.ai.AiProviderException;
import com.danirlg7.core.ai.GeminiClient;
import com.danirlg7.core.ai.LocalWorkerOllamaClient;
import com.danirlg7.core.finops.AiProviderPool;
import com.danirlg7.core.finops.AiProviderPoolRepository;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.finops.ProviderStatus;
import com.danirlg7.core.finops.ProviderTier;
import com.danirlg7.core.node.NodeHeartbeat;
import com.danirlg7.core.node.NodeHeartbeatRepository;
import com.danirlg7.core.persona.ContextBuildRequest;
import com.danirlg7.core.persona.KnowledgeRagContextContributor;
import com.danirlg7.core.persona.PersonaContextBuilder;
import com.danirlg7.core.persona.PersonaProfile;
import com.danirlg7.core.persona.PersonaProfileService;
import com.danirlg7.core.rag.KnowledgeRagService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.io.TempDir;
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

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Collections;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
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
class MemoryCompressorAndRagTest {

    private static final String TEST_PASSWORD = "MemoryRagPassword#2026!";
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
    private ChatConversationRepository conversationRepo;

    @Autowired
    private ChatMessageRepository messageRepo;

    @Autowired
    private MemoryCompressorService memoryCompressor;

    @Autowired
    private PersonaContextBuilder contextBuilder;

    @Autowired
    private PersonaProfileService profileService;

    @Autowired
    private KnowledgeRagContextContributor ragContributor;

    @Autowired
    private KnowledgeRagService ragService;

    @Autowired
    private com.danirlg7.core.rag.RagProperties ragProperties;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private AiProviderPoolRepository providerRepo;

    @Autowired
    private NodeHeartbeatRepository heartbeatRepo;

    @MockitoBean
    private LocalWorkerOllamaClient ollamaClient;

    @MockitoBean
    private GeminiClient geminiClient;

    @BeforeEach
    void setupClean() {
        messageRepo.deleteAll();
        conversationRepo.deleteAll();
        providerRepo.deleteAll();
        heartbeatRepo.deleteAll();
        jdbcTemplate.update("DELETE FROM knowledge_embeddings");
    }

    @Test
    void shouldCompressLongSensitiveConversationLocallyWithoutTouchingFreePoolAndProtectHistory() throws Exception {
        Instant now = Instant.now();
        providerRepo.save(new AiProviderPool(
                "google:gemini-3.5-flash-lite",
                ProviderTier.FREE_POOL,
                100000L,
                500,
                15,
                250000,
                ProviderStatus.ACTIVE,
                now.plus(12, ChronoUnit.HOURS)
        ));

        ChatConversation conv = new ChatConversation("Estudo FinOps Privado", Persona.VISAO, now);
        conv.setContainsSensitive(true);
        conv = conversationRepo.save(conv);

        for (int i = 1; i <= 14; i++) {
            messageRepo.save(new ChatMessage(
                    conv.getId(),
                    i % 2 == 1 ? "user" : "assistant",
                    Persona.VISAO.name(),
                    "Mensagem historica numero " + i + " com decisao privada.",
                    10,
                    10,
                    now.plusSeconds(i)
            ));
        }

        String token = loginJwt();

        mockMvc.perform(post("/api/conversations/" + conv.getId() + "/compress")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.containsSensitive").value(true))
                .andExpect(jsonPath("$.compressedMessagesCount").value(10))
                .andExpect(jsonPath("$.mode").value("DETERMINISTIC_EXTRACTIVE"));

        verify(geminiClient, never()).generateWithMetadata(anyString(), any(), anyString(), anyString(), any());

        ChatConversation reloaded = conversationRepo.findById(conv.getId()).orElseThrow();
        assertThat(reloaded.getCompressedSummary()).contains("Mensagem historica numero");
        assertThat(reloaded.getCompressedUpToMessageId()).isNotNull();

        String sensitivePrompt = contextBuilder.buildUserPromptWithMemory(conv.getId(), Persona.VISAO, "Nova pergunta", true);
        assertThat(sensitivePrompt).contains("<memoria_comprimida_visao>");
        assertThat(sensitivePrompt).contains("Mensagem historica numero 14");

        String nonSensitivePrompt = contextBuilder.buildUserPromptWithMemory(conv.getId(), Persona.VISAO, "Nova pergunta", false);
        assertThat(nonSensitivePrompt).contains("historico omitido por seguranca");
        assertThat(nonSensitivePrompt).doesNotContain("Mensagem historica");
    }

    @Test
    void shouldUpsertRagChunksViaInternalRouteAndRestrictContextContributionToSensitiveMode() throws Exception {
        List<Double> vector768 = Collections.nCopies(768, 0.05);
        Map<String, Object> upsertBody = Map.of(
                "chunks", List.of(Map.of(
                        "pillar", "01-ARQUITETURA",
                        "filePath", "01-arquitetura/governanca.md",
                        "chunkIndex", 0,
                        "contentChunk", "Regra critica do Sprint 6: todas as chaves vivem no cofre local.",
                        "embedding", vector768
                ))
        );

        mockMvc.perform(post("/api/internal/rag/upsert")
                        .header("X-API-Key", WORKER_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(upsertBody)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.upsertedCount").value(1));

        String token = loginJwt();
        mockMvc.perform(get("/api/rag/status")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalChunks").value(1))
                .andExpect(jsonPath("$.distinctFiles").value(1))
                .andExpect(jsonPath("$.pillars[0]").value("01-ARQUITETURA"));

        when(ollamaClient.embed("chaves cofre local"))
                .thenReturn(new AiEmbeddingResult("ollama-nomic-embed-text", "nomic-embed-text:latest", vector768, 768, 12, 200));

        mockMvc.perform(get("/api/rag/search")
                        .header("Authorization", "Bearer " + token)
                        .param("q", "chaves cofre local"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.vectorUsed").value(true))
                .andExpect(jsonPath("$.matches[0].pillar").value("01-ARQUITETURA"))
                .andExpect(jsonPath("$.matches[0].filePath").value("01-arquitetura/governanca.md"));

        PersonaProfile visaoProfile = profileService.getByPersona(Persona.VISAO);
        ContextBuildRequest cloudReq = new ContextBuildRequest(visaoProfile, null, "chaves cofre local", false, true, true, true);
        assertThat(ragContributor.supports(cloudReq)).isFalse();

        ContextBuildRequest localReq = new ContextBuildRequest(visaoProfile, null, "chaves cofre local", true, true, true, null);
        assertThat(ragContributor.supports(localReq)).isTrue();
        var contributed = ragContributor.contribute(localReq);
        assertThat(contributed).isPresent();
        assertThat(contributed.get().content()).contains("Regra critica do Sprint 6");
    }

    @Test
    void shouldPruneOrphanChunksWhenFileShrinksAndAvoidDoubleCountingFailedChunks(@TempDir Path tempKb) throws Exception {
        String previousDir = ragProperties.getDir();
        try {
            ragProperties.setDir(tempKb.toString());
            Path arch = tempKb.resolve("01-arquitetura");
            Files.createDirectories(arch);
            Path doc = arch.resolve("guia.md");
            String longText = "Paragrafo inicial arquitetural bem longo. ".repeat(30)
                    + "\n\n"
                    + "Segundo bloco detalhado para gerar multiplos chunks. ".repeat(30);
            Files.writeString(doc, longText, StandardCharsets.UTF_8);

            List<Double> vector768 = Collections.nCopies(768, 0.04);
            when(ollamaClient.embed(anyString()))
                    .thenReturn(new AiEmbeddingResult("ollama-nomic-embed-text", "nomic-embed-text:latest", vector768, 768, 8, 200));

            var firstRun = ragService.reindexKnowledgeBase(false);
            assertThat(firstRun.indexedChunks()).isGreaterThanOrEqualTo(2);
            assertThat(firstRun.failedChunks()).isZero();

            // Reduz o arquivo para 1 unico chunk e confirma que chunks obsoletos foram removidos
            Files.writeString(doc, "Resumo curto apos refatoracao.", StandardCharsets.UTF_8);
            var secondRun = ragService.reindexKnowledgeBase(false);
            assertThat(secondRun.indexedChunks()).isEqualTo(1);
            assertThat(ragService.status().totalChunks()).isEqualTo(1L);

            // Falha de embedding deve contar apenas 1 vez por chunk (nao em dobro)
            Files.writeString(doc, "Novo texto para falhar embedding uma unica vez.", StandardCharsets.UTF_8);
            when(ollamaClient.embed(anyString()))
                    .thenThrow(new AiProviderException("Ollama offline", "ollama-nomic-embed-text", 503, 1, 0, 5));
            var failedRun = ragService.reindexKnowledgeBase(false);
            assertThat(failedRun.failedChunks()).isEqualTo(1);
        } finally {
            ragProperties.setDir(previousDir);
        }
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
