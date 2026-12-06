package com.danirlg7.core.integrations.telegram;

import com.danirlg7.core.api.ResourceNotFoundException;
import com.danirlg7.core.finops.CircuitBreakerOpenException;
import com.danirlg7.core.finops.MutableClock;
import com.danirlg7.core.finops.ProviderStatus;
import com.danirlg7.core.finops.ProviderTier;
import com.danirlg7.core.finops.QuotaSummary;
import com.danirlg7.core.finops.ResourceQuotaGovernor;
import com.danirlg7.core.orchestrator.AiExecutionService;
import com.danirlg7.core.scheduler.BriefingService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TelegramBotServiceTest {

    private static final String AUTHORIZED_CHAT = "987654321";

    @Mock
    private TelegramClient telegramClient;
    @Mock
    private AiExecutionService aiExecutionService;
    @Mock
    private BriefingService briefingService;
    @Mock
    private ResourceQuotaGovernor governor;

    private TelegramProperties properties;
    private MutableClock clock;
    private TelegramNotificationService notificationService;
    private TelegramBotService botService;

    @BeforeEach
    void setUp() {
        properties = new TelegramProperties();
        properties.setEnabled(true);
        properties.setBotToken("123456789:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef123");
        properties.setChatId(AUTHORIZED_CHAT);
        properties.setPollingEnabled(true);
        properties.setPollTimeoutSeconds(10);

        clock = new MutableClock(Instant.parse("2026-12-06T16:00:00Z"));
        notificationService = new TelegramNotificationService(properties, telegramClient, clock);
        botService = new TelegramBotService(
                properties,
                telegramClient,
                notificationService,
                aiExecutionService,
                briefingService,
                governor,
                clock
        );
    }

    @Test
    void ignoresUnauthorizedChatAndBotMessagesAndAdvancesOffset() {
        when(telegramClient.getUpdates(0L, 10)).thenReturn(List.of(
                new TelegramClient.TelegramUpdate(100L,
                        new TelegramClient.TelegramMessage(1L, "111222333", 111222333L, false, "/jarvis oi")),
                new TelegramClient.TelegramUpdate(101L,
                        new TelegramClient.TelegramMessage(2L, AUTHORIZED_CHAT, 99L, true, "/quotas"))
        ));

        int processed = botService.pollAndProcessUpdates();

        assertThat(processed).isEqualTo(2);
        assertThat(botService.getNextOffset()).isEqualTo(102L);
        verify(telegramClient, never()).sendMessage(anyString(), anyString());
        verify(aiExecutionService, never()).ask(anyString(), anyString(), anyString(), anyBoolean(), any());
    }

    @Test
    void handlesHelpQuotasBriefingAndPersonaCommandsWithConversationContinuity() {
        when(governor.isLocalNodeOnline()).thenReturn(true);
        when(governor.summarizeNodes()).thenReturn(List.of(
                new ResourceQuotaGovernor.NodeStatusSummary("pc-cuiaba", "IDLE", true, clock.instant())
        ));
        when(governor.summarizeQuotas()).thenReturn(List.of(
                new QuotaSummary("google:gemini-3.5-flash-lite", ProviderTier.FREE_POOL, null, false, 0L,
                        500, 12, 15, 250_000, ProviderStatus.ACTIVE, clock.instant(), 0.024, false)
        ));
        when(briefingService.findLatestBriefing()).thenReturn(Optional.of(
                new BriefingService.BriefingView(1L, "MORNING", "2026-12-06", false, "Resumo matinal pronto", clock.instant(), false)
        ));
        when(aiExecutionService.ask(eq("ULTRON"), eq("Audite as cotas"), eq("NORMAL"), eq(false), isNull()))
                .thenReturn(new AiExecutionService.AskCommandResult(
                        77L, "ULTRON", "google:gemini-3.5-flash-lite", "Mark II enxuto.", 20, 15, 90, false, null
                ));
        when(aiExecutionService.ask(eq("ULTRON"), eq("Mais detalhes"), eq("NORMAL"), eq(false), eq(77L)))
                .thenReturn(new AiExecutionService.AskCommandResult(
                        77L, "ULTRON", "google:gemini-3.1-flash-lite", "Sem desperdicio.", 22, 16, 85, false, null
                ));

        botService.handleUpdate(update(1L, "/help"));
        botService.handleUpdate(update(2L, "/quotas@UltronBot"));
        botService.handleUpdate(update(3L, "/briefing"));
        botService.handleUpdate(update(4L, "/ultron Audite as cotas"));
        botService.handleUpdate(update(5L, "Mais detalhes"));

        ArgumentCaptor<String> sentMsgs = ArgumentCaptor.forClass(String.class);
        verify(telegramClient, times(5)).sendMessage(eq(AUTHORIZED_CHAT), sentMsgs.capture());

        List<String> replies = sentMsgs.getAllValues();
        assertThat(replies.get(0)).contains("/jarvis").contains("/debate");
        assertThat(replies.get(1)).contains("PC Local: ONLINE").contains("google:gemini-3.5-flash-lite").contains("12/500 req");
        assertThat(replies.get(2)).contains("Resumo matinal pronto");
        assertThat(replies.get(3)).contains("Mark II enxuto.").contains("ULTRON");
        assertThat(replies.get(4)).contains("Sem desperdicio.");

        verify(briefingService, never()).generateMorningBriefing(anyBoolean(), anyBoolean(), eq(true));
    }

    @Test
    void handlesDebateCircuitBreakerAndStaleConversationRecovery() {
        when(aiExecutionService.debate("Migrar para Oracle", null, "NORMAL", false))
                .thenReturn(new AiExecutionService.DebateCommandResult(
                        "Manter backup.", "Automatizar tudo.", "2 caminhos curtos.", 3,
                        List.of("google:gemini-3.5-flash-lite"), 60, 40, false, List.of()
                ));

        botService.handleUpdate(update(10L, "/debate Migrar para Oracle"));
        verify(telegramClient).sendMessage(eq(AUTHORIZED_CHAT), contains("OPCAO A (J.A.R.V.I.S.)"));

        when(aiExecutionService.ask(eq("JARVIS"), eq("Teste 1"), eq("NORMAL"), eq(false), isNull()))
                .thenReturn(new AiExecutionService.AskCommandResult(
                        50L, "JARVIS", "google:gemini-3.5-flash-lite", "Ok 1", 10, 5, 30, false, null
                ));
        botService.handleUpdate(update(11L, "/jarvis Teste 1"));

        when(aiExecutionService.ask(eq("JARVIS"), eq("Teste 2"), eq("NORMAL"), eq(false), eq(50L)))
                .thenThrow(new ResourceNotFoundException("Conversa nao encontrada"));
        when(aiExecutionService.ask(eq("JARVIS"), eq("Teste 2"), eq("NORMAL"), eq(false), isNull()))
                .thenReturn(new AiExecutionService.AskCommandResult(
                        51L, "JARVIS", "google:gemini-3.5-flash-lite", "Recuperado", 10, 5, 30, false, null
                ));
        botService.handleUpdate(update(12L, "Teste 2"));
        verify(telegramClient).sendMessage(eq(AUTHORIZED_CHAT), contains("Recuperado"));

        when(aiExecutionService.ask(eq("JARVIS"), eq("Loop"), eq("NORMAL"), eq(false), eq(51L)))
                .thenThrow(new CircuitBreakerOpenException("CIRCUIT_BREAKER_OPEN"));
        botService.handleUpdate(update(13L, "Loop"));
        verify(telegramClient).sendMessage(eq(AUTHORIZED_CHAT), contains("Circuit breaker ativo"));
    }

    @Test
    void pollingRunnerAppliesBackoffOnRepeatedErrors() {
        TelegramPollingRunner runner = new TelegramPollingRunner(properties, botService, notificationService, clock);
        when(telegramClient.getUpdates(anyLong(), anyInt()))
                .thenThrow(new TelegramClientException("Telegram API retornou HTTP 502", 502, false))
                .thenReturn(List.of());

        runner.pollOnce();
        assertThat(notificationService.statusSnapshot().lastError()).contains("HTTP 502");

        // Dentro da janela de 5s de backoff: nao chama getUpdates novamente
        clock.advance(Duration.ofSeconds(2));
        runner.pollOnce();
        verify(telegramClient, times(1)).getUpdates(anyLong(), anyInt());

        // Apos passar 5s: volta a tentar
        clock.advance(Duration.ofSeconds(4));
        runner.pollOnce();
        verify(telegramClient, times(2)).getUpdates(anyLong(), anyInt());
        assertThat(notificationService.statusSnapshot().lastError()).isNull();
    }

    private static TelegramClient.TelegramUpdate update(long updateId, String text) {
        return new TelegramClient.TelegramUpdate(
                updateId,
                new TelegramClient.TelegramMessage(updateId, AUTHORIZED_CHAT, 987654321L, false, text)
        );
    }
}
