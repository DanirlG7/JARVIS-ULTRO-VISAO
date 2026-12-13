package com.danirlg7.core.scheduler;

import com.danirlg7.core.ai.AiGenerationResult;
import com.danirlg7.core.ai.GeminiClient;
import com.danirlg7.core.finops.AiProviderPool;
import com.danirlg7.core.finops.AiProviderPoolRepository;
import com.danirlg7.core.finops.AiTokenLedger;
import com.danirlg7.core.finops.AiTokenLedgerRepository;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.finops.ProviderStatus;
import com.danirlg7.core.finops.ProviderTier;
import com.danirlg7.core.finops.ResourceQuotaGovernor;
import com.danirlg7.core.integrations.telegram.TelegramNotificationService;
import com.danirlg7.core.node.LocalTaskQueue;
import com.danirlg7.core.node.LocalTaskQueueRepository;
import com.danirlg7.core.node.NodeHeartbeat;
import com.danirlg7.core.node.NodeHeartbeatRepository;
import com.danirlg7.core.node.ProjectReport;
import com.danirlg7.core.node.ProjectReportRepository;
import com.danirlg7.core.node.TaskStatus;
import com.danirlg7.core.orchestrator.AiExecutionService;
import com.danirlg7.core.orchestrator.UserOverride;
import com.danirlg7.core.orchestrator.UserOverrideRepository;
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
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.mock;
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
class UrgencyRadarAndFinOpsContextTest {

    private static final String TEST_PASSWORD = "RadarFinOpsPassword#2026!";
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
    private DailyEventInboxRepository inboxRepo;

    @Autowired
    private AiProviderPoolRepository providerRepo;

    @Autowired
    private AiTokenLedgerRepository ledgerRepo;

    @Autowired
    private BackupHistoryRepository backupRepo;

    @Autowired
    private NodeHeartbeatRepository heartbeatRepo;

    @Autowired
    private LocalTaskQueueRepository taskQueueRepo;

    @Autowired
    private ProjectReportRepository projectReportRepo;

    @Autowired
    private UserOverrideRepository overrideRepo;

    @Autowired
    private AiExecutionService executionService;

    @Autowired
    private ResourceQuotaGovernor governor;

    @MockitoBean
    private GeminiClient geminiClient;

    @BeforeEach
    void cleanDb() {
        inboxRepo.deleteAll();
        ledgerRepo.deleteAll();
        backupRepo.deleteAll();
        taskQueueRepo.deleteAll();
        projectReportRepo.deleteAll();
        overrideRepo.deleteAll();
        providerRepo.deleteAll();
        heartbeatRepo.deleteAll();
    }

    @Test
    void shouldAggregateRealUrgenciesOnRadarAndFinOpsOnQuotas() throws Exception {
        Instant now = Instant.now();

        inboxRepo.save(new DailyEventInbox(
                "EMAIL_LOCAL",
                "FATURA",
                "Boleto vencido ontem",
                now.minus(12, ChronoUnit.HOURS),
                "HIGH",
                false
        ));
        inboxRepo.save(new DailyEventInbox(
                BriefingService.MORNING_SOURCE,
                "BRIEFING-2026-12-10",
                "Briefing matinal em atraso",
                now.minus(1, ChronoUnit.HOURS),
                BriefingService.PRIORITY_CATCH_UP,
                false
        ));

        providerRepo.save(new AiProviderPool(
                "google:gemini-3.5-flash-lite",
                ProviderTier.FREE_POOL,
                10000L,
                100,
                15,
                250000,
                ProviderStatus.ACTIVE,
                now.plus(12, ChronoUnit.HOURS)
        ));
        governor.recordExecution(
                "google:gemini-3.5-flash-lite",
                Persona.ULTRON,
                5000,
                3500,
                420,
                1,
                200,
                0
        );

        backupRepo.save(new BackupHistory(
                LocalDate.now(),
                "jarvis_fail.sql.gz",
                0L,
                false,
                false,
                "FAILED",
                "Checksum mismatch",
                now.minus(30, ChronoUnit.MINUTES)
        ));

        heartbeatRepo.save(new NodeHeartbeat("pc-windows", "GAMING", now));
        taskQueueRepo.save(new LocalTaskQueue("FILE_JANITOR", Map.of(), TaskStatus.PENDING, now));
        overrideRepo.save(new UserOverride("Deploy sem teste", "Rodar suite", "Risco alto", "Subir direto", true, now));

        String token = loginJwt();

        mockMvc.perform(get("/api/radar")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.criticalCount").value(2))
                .andExpect(jsonPath("$.warningCount").value(org.hamcrest.Matchers.greaterThanOrEqualTo(3)))
                .andExpect(jsonPath("$.pcOnline").value(false))
                .andExpect(jsonPath("$.pcState").value("GAMING"))
                .andExpect(jsonPath("$.alerts[?(@.category=='INBOX')]").isNotEmpty())
                .andExpect(jsonPath("$.alerts[?(@.category=='BACKUP')]").isNotEmpty())
                .andExpect(jsonPath("$.alerts[?(@.category=='QUOTA')]").isNotEmpty())
                .andExpect(jsonPath("$.alerts[?(@.category=='WORKER')]").isNotEmpty());

        mockMvc.perform(get("/api/quotas")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ledger24h.totalCalls").value(1))
                .andExpect(jsonPath("$.ledger24h.totalTokensIn").value(5000))
                .andExpect(jsonPath("$.ledger24h.totalTokensOut").value(3500))
                .andExpect(jsonPath("$.ledger7d.totalCalls").value(1));
    }

    @Test
    void shouldInjectRealFinOpsTelemetryAndProjectReportsIntoArenaDebateContext() {
        Instant now = Instant.now();
        providerRepo.save(new AiProviderPool(
                "google:gemini-3.5-flash-lite",
                ProviderTier.FREE_POOL,
                250000L,
                500,
                15,
                250000,
                ProviderStatus.ACTIVE,
                now.plus(12, ChronoUnit.HOURS)
        ));
        ledgerRepo.save(new AiTokenLedger(
                "google:gemini-3.5-flash-lite",
                Persona.ULTRON,
                1234,
                567,
                310,
                1,
                200,
                0,
                now.minus(2, ChronoUnit.HOURS)
        ));
        projectReportRepo.save(new ProjectReport(
                "jarvis-sentinel",
                "Criar watchdog Python",
                "Arquitetura enxuta com FastAPI + systemd",
                "Adicionar metricas Prometheus",
                now.minus(1, ChronoUnit.HOURS)
        ));

        when(geminiClient.generateWithMetadata(anyString(), any(Persona.class), anyString(), anyString(), any()))
                .thenReturn(new AiGenerationResult(
                        "google:gemini-3.5-flash-lite",
                        "gemini-3.5-flash-lite",
                        "Resposta fundamentada nos dados reais.",
                        100,
                        80,
                        150,
                        1,
                        200,
                        0
                ));

        AiExecutionService.DebateCommandResult result = executionService.debate(
                "Devemos escalar mais microservicos hoje?",
                null,
                "NORMAL",
                false
        );

        assertThat(result.callsCount()).isEqualTo(3);
        ArgumentCaptor<String> systemPromptCaptor = ArgumentCaptor.forClass(String.class);
        verify(geminiClient, atLeastOnce()).generateWithMetadata(
                anyString(),
                any(Persona.class),
                systemPromptCaptor.capture(),
                anyString(),
                any()
        );
        List<String> capturedSystemPrompts = systemPromptCaptor.getAllValues();
        assertThat(capturedSystemPrompts).hasSize(3);
        assertThat(capturedSystemPrompts.getFirst()).contains("in=1234");
        assertThat(capturedSystemPrompts).allSatisfy(sys -> {
            assertThat(sys).contains("telemetria_finops_e_projetos_reais");
            assertThat(sys).contains("jarvis-sentinel");
            assertThat(sys).doesNotContain("<ferramentas_controladas_permitidas>");
        });
    }

    @Test
    void shouldSkipBackgroundRadarSnapshotWhenTelegramIsNotConfigured() {
        UrgencyRadarService mockRadar = mock(UrgencyRadarService.class);
        TelegramNotificationService mockTelegram = mock(TelegramNotificationService.class);
        when(mockTelegram.statusSnapshot()).thenReturn(new TelegramNotificationService.TelegramStatusSnapshot(
                false, false, false, false, null, null, null
        ));

        UrgencyRadarJob job = new UrgencyRadarJob(mockRadar, mockTelegram);
        job.runProactiveRadar();

        verify(mockRadar, never()).buildSnapshot();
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
