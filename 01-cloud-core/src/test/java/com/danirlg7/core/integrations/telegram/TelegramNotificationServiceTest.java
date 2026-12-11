package com.danirlg7.core.integrations.telegram;

import com.danirlg7.core.ai.AiGenerationResult;
import com.danirlg7.core.ai.GeminiClient;
import com.danirlg7.core.finops.AiProviderPool;
import com.danirlg7.core.finops.AiProviderPoolRepository;
import com.danirlg7.core.finops.AiTokenLedger;
import com.danirlg7.core.finops.AiTokenLedgerRepository;
import com.danirlg7.core.finops.MutableClock;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.finops.ProviderStatus;
import com.danirlg7.core.finops.ProviderTier;
import com.danirlg7.core.finops.ResourceQuotaGovernor;
import com.danirlg7.core.node.NodeHeartbeatRepository;
import com.danirlg7.core.orchestrator.AiExecutionService;
import com.danirlg7.core.orchestrator.ChatConversation;
import com.danirlg7.core.orchestrator.ChatConversationRepository;
import com.danirlg7.core.orchestrator.ChatMessageRepository;
import com.danirlg7.core.orchestrator.DualDebateEngine;
import com.danirlg7.core.orchestrator.PersonaRouter;
import com.danirlg7.core.orchestrator.UserOverrideRepository;
import com.danirlg7.core.scheduler.BriefingService;
import com.danirlg7.core.scheduler.DailyEventInbox;
import com.danirlg7.core.scheduler.DailyEventInboxRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TelegramNotificationServiceTest {

    private static final String CHAT_ID = "987654321";

    @Mock
    private TelegramClient telegramClient;
    @Mock
    private AiProviderPoolRepository providerRepo;
    @Mock
    private AiTokenLedgerRepository ledgerRepo;
    @Mock
    private NodeHeartbeatRepository heartbeatRepo;
    @Mock
    private GeminiClient geminiClient;
    @Mock
    private ChatConversationRepository conversationRepo;
    @Mock
    private ChatMessageRepository messageRepo;
    @Mock
    private UserOverrideRepository overrideRepo;
    @Mock
    private DailyEventInboxRepository inboxRepo;

    private TelegramProperties properties;
    private MutableClock clock;
    private TelegramNotificationService notificationService;

    @BeforeEach
    void setUp() {
        properties = new TelegramProperties();
        properties.setEnabled(true);
        properties.setBotToken("123456789:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef123");
        properties.setChatId(CHAT_ID);

        // 10:00 America/Cuiaba = 14:00 UTC
        clock = new MutableClock(Instant.parse("2026-12-06T14:00:00Z"));
        notificationService = new TelegramNotificationService(properties, telegramClient, clock);
    }

    @Test
    void deduplicatesBurnRateAlertsPerProviderPerCuiabaDay() {
        notificationService.notifyBurnRateAlert("google:gemini-3.5-flash-lite", "80% atingido");
        notificationService.notifyBurnRateAlert("google:gemini-3.5-flash-lite", "82% atingido");

        verify(telegramClient, times(1)).sendMessage(eq(CHAT_ID), contains("80% atingido"));

        // Proximo dia em Cuiaba -> volta a notificar
        clock.advance(Duration.ofHours(24));
        notificationService.notifyBurnRateAlert("google:gemini-3.5-flash-lite", "81% no novo dia");
        verify(telegramClient, times(2)).sendMessage(eq(CHAT_ID), contains("Alerta de burn rate"));
    }

    @Test
    void briefingFailureDoesNotBreakBriefingPersistenceAndSkipsDuplicateReplay() {
        ResourceQuotaGovernor governor = new ResourceQuotaGovernor(providerRepo, ledgerRepo, heartbeatRepo, clock);
        AiExecutionService executionService = new AiExecutionService(
                governor,
                new PersonaRouter(Path.of("..", "prompts")),
                geminiClient,
                new DualDebateEngine(),
                conversationRepo,
                messageRepo,
                overrideRepo,
                clock,
                notificationService
        );
        BriefingService briefingService = new BriefingService(
                inboxRepo, governor, heartbeatRepo, overrideRepo, executionService, clock, notificationService
        );

        AiProviderPool pool = new AiProviderPool(
                "google:gemini-3.5-flash-lite",
                ProviderTier.FREE_POOL,
                null,
                500,
                15,
                250_000,
                ProviderStatus.ACTIVE,
                clock.instant().plus(1, ChronoUnit.DAYS)
        );
        pool.setRequestsUsedToday(399);

        lenient().when(providerRepo.findAll()).thenReturn(List.of(pool));
        lenient().when(providerRepo.findByProviderName("google:gemini-3.5-flash-lite")).thenAnswer(inv -> {
            pool.setRequestsUsedToday(400);
            return Optional.of(pool);
        });
        lenient().when(heartbeatRepo.findAll()).thenReturn(List.of());
        lenient().when(overrideRepo.findTop5ByOrderByCreatedAtDesc()).thenReturn(List.of());
        lenient().when(conversationRepo.save(any(ChatConversation.class))).thenAnswer(inv -> {
            ChatConversation c = inv.getArgument(0);
            return c;
        });
        lenient().when(ledgerRepo.save(any(AiTokenLedger.class))).thenAnswer(inv -> inv.getArgument(0));
        when(geminiClient.generateWithMetadata(eq("google:gemini-3.5-flash-lite"), eq(Persona.JARVIS), anyString(), anyString(), any()))
                .thenReturn(new AiGenerationResult("google:gemini-3.5-flash-lite", "gemini-3.5-flash-lite",
                        "Bom dia, Senhor.", 15, 10, 40, 1, 200, 0));

        DailyEventInbox savedRow = new DailyEventInbox(
                BriefingService.MORNING_SOURCE, "MORNING:2026-12-06", "Resumo", clock.instant(), "NORMAL", false
        );
        when(inboxRepo.findFirstBySourceAndCategoryOrderByIdDesc(BriefingService.MORNING_SOURCE, "MORNING:2026-12-06"))
                .thenReturn(Optional.empty())
                .thenReturn(Optional.of(savedRow));
        when(inboxRepo.findBySourceNotInAndAcknowledgedFalseOrderByIdDesc(BriefingService.BRIEFING_SOURCES))
                .thenReturn(List.of());
        when(inboxRepo.save(any(DailyEventInbox.class))).thenReturn(savedRow);

        doThrow(new TelegramClientException("Telegram indisponivel", 502, false))
                .when(telegramClient).sendMessage(eq(CHAT_ID), contains("Briefing Matinal"));

        BriefingService.BriefingView first = briefingService.generateMorningBriefing(false, false);
        assertThat(first.type()).isEqualTo("MORNING");
        assertThat(notificationService.statusSnapshot().lastError()).contains("Telegram indisponivel");

        // Burn rate alert ao cruzar 400/500 (80%) foi disparado
        verify(telegramClient, times(1)).sendMessage(eq(CHAT_ID), contains("Alerta de burn rate"));

        // Segunda chamada idempotente nao envia nova notificacao de briefing
        briefingService.generateMorningBriefing(false, false);
        verify(telegramClient, times(1)).sendMessage(eq(CHAT_ID), contains("Briefing Matinal"));
    }

    @Test
    void returns503WhenTelegramNotConfigured() {
        TelegramProperties emptyProps = new TelegramProperties();
        emptyProps.setEnabled(true);
        emptyProps.setBotToken("");
        emptyProps.setChatId("");
        TelegramNotificationService unconfigured = new TelegramNotificationService(emptyProps, telegramClient, clock);
        TelegramController controller = new TelegramController(unconfigured);

        var response = controller.sendTest(null);
        assertThat(response.getStatusCode().value()).isEqualTo(503);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().configured()).isFalse();
        assertThat(response.getBody().sent()).isFalse();
    }
}
