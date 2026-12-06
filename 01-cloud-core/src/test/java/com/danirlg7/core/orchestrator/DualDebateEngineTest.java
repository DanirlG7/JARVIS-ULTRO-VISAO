package com.danirlg7.core.orchestrator;

import com.danirlg7.core.ai.AiClient;
import com.danirlg7.core.ai.AiGenerationResult;
import com.danirlg7.core.ai.GeminiClient;
import com.danirlg7.core.finops.AiProviderPool;
import com.danirlg7.core.finops.AiProviderPoolRepository;
import com.danirlg7.core.finops.AiTokenLedger;
import com.danirlg7.core.finops.AiTokenLedgerRepository;
import com.danirlg7.core.finops.CircuitBreakerOpenException;
import com.danirlg7.core.finops.MutableClock;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.finops.ProviderStatus;
import com.danirlg7.core.finops.ProviderTier;
import com.danirlg7.core.finops.ResourceQuotaGovernor;
import com.danirlg7.core.node.NodeHeartbeatRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.nio.file.Path;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DualDebateEngineTest {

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

    private MutableClock clock;
    private ResourceQuotaGovernor governor;
    private AiExecutionService executionService;
    private DualDebateEngine engine;

    @BeforeEach
    void setUp() {
        clock = new MutableClock(Instant.parse("2026-12-03T18:00:00Z"));
        governor = new ResourceQuotaGovernor(providerRepo, ledgerRepo, heartbeatRepo, clock);
        engine = new DualDebateEngine();
        executionService = new AiExecutionService(
                governor,
                new PersonaRouter(Path.of("..", "prompts")),
                geminiClient,
                engine,
                conversationRepo,
                messageRepo,
                overrideRepo,
                clock
        );

        lenient().when(heartbeatRepo.findAll()).thenReturn(List.of());
        lenient().when(overrideRepo.findTop5ByOrderByCreatedAtDesc()).thenReturn(List.of());
        lenient().when(ledgerRepo.save(any(AiTokenLedger.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    void runQuickCallsOnceAndRunFullDebateCallsThreePersonasInOrder() {
        AiClient quickAi = mock(AiClient.class);
        when(quickAi.generate("JARVIS", "Pergunta")).thenReturn("Resp A");
        assertThat(engine.runQuick("JARVIS", "Pergunta", quickAi)).isEqualTo("Resp A");

        AiClient debateAi = mock(AiClient.class);
        when(debateAi.generate("JARVIS", "Opcao A (segura e pratica) para: Migrar DB")).thenReturn("Plano A");
        when(debateAi.generate(org.mockito.ArgumentMatchers.eq("ULTRON"), org.mockito.ArgumentMatchers.contains("Plano A")))
                .thenReturn("Plano B");
        when(debateAi.generate(org.mockito.ArgumentMatchers.eq("VISAO"), org.mockito.ArgumentMatchers.contains("B=Plano B")))
                .thenReturn("Sintese");

        DualDebateEngine.DebateResult res = engine.runFullDebate("Migrar DB", "override-1", debateAi);
        assertThat(res.optionA()).isEqualTo("Plano A");
        assertThat(res.optionB()).isEqualTo("Plano B");
        assertThat(res.synthesis()).isEqualTo("Sintese");

        InOrder ordered = inOrder(debateAi);
        ordered.verify(debateAi).generate(org.mockito.ArgumentMatchers.eq("JARVIS"), anyString());
        ordered.verify(debateAi).generate(org.mockito.ArgumentMatchers.eq("ULTRON"), anyString());
        ordered.verify(debateAi).generate(org.mockito.ArgumentMatchers.eq("VISAO"), anyString());
    }

    @Test
    void fullDebateConsumesThreeIndividualSlotsInRpdRpmCircuitBreakerAndLedger() {
        Instant futureReset = clock.instant().plus(1, ChronoUnit.DAYS);
        AiProviderPool flash35 = new AiProviderPool(
                "google:gemini-3.5-flash-lite", ProviderTier.FREE_POOL, null, 500, 2, 250_000, ProviderStatus.ACTIVE, futureReset
        );
        AiProviderPool flash31 = new AiProviderPool(
                "google:gemini-3.1-flash-lite", ProviderTier.FREE_POOL, null, 500, 15, 250_000, ProviderStatus.ACTIVE, futureReset
        );
        // flash31 ja tem 10 requisicoes hoje, logo flash35 (0 -> 1 -> 2) e preferido ate atingir 2 RPM
        flash31.setRequestsUsedToday(10);

        when(providerRepo.findAll()).thenReturn(List.of(flash35, flash31));
        when(providerRepo.findByProviderName("google:gemini-3.5-flash-lite")).thenReturn(Optional.of(flash35));
        when(providerRepo.findByProviderName("google:gemini-3.1-flash-lite")).thenReturn(Optional.of(flash31));
        when(providerRepo.incrementUsageAtomic(anyString(), anyLong(), anyInt())).thenAnswer(inv -> {
            String name = inv.getArgument(0);
            long tokens = inv.getArgument(1);
            int reqs = inv.getArgument(2);
            AiProviderPool p = "google:gemini-3.5-flash-lite".equals(name) ? flash35 : flash31;
            p.setTokensUsedToday(p.getTokensUsedToday() + tokens);
            p.setRequestsUsedToday(p.getRequestsUsedToday() + reqs);
            return 1;
        });

        List<AiTokenLedger> savedLedgers = new ArrayList<>();
        when(ledgerRepo.save(any(AiTokenLedger.class))).thenAnswer(inv -> {
            AiTokenLedger l = inv.getArgument(0);
            savedLedgers.add(l);
            return l;
        });

        when(geminiClient.generateWithMetadata(anyString(), any(Persona.class), anyString(), anyString(), any()))
                .thenAnswer(inv -> new AiGenerationResult(
                        inv.getArgument(0),
                        "model",
                        "Resposta-" + inv.getArgument(1),
                        10,
                        20,
                        50,
                        1,
                        200,
                        0
                ));

        // Ocupa 27 chamadas previas no circuit breaker (restam 3 slots exatos no limite de 30)
        for (int i = 0; i < 27; i++) {
            governor.checkCircuitBreaker();
        }

        AiExecutionService.DebateCommandResult result = executionService.debate("Arquitetura Mark II", null, "NORMAL", false);

        // Chamadas 1 e 2 vao em gemini-3.5-flash-lite (2 RPM); chamada 3 faz failover para gemini-3.1-flash-lite!
        assertThat(result.callsCount()).isEqualTo(3);
        assertThat(result.providersUsed()).containsExactly(
                "google:gemini-3.5-flash-lite",
                "google:gemini-3.5-flash-lite",
                "google:gemini-3.1-flash-lite"
        );
        assertThat(flash35.getRequestsUsedToday()).isEqualTo(2);
        assertThat(flash31.getRequestsUsedToday()).isEqualTo(11);
        assertThat(savedLedgers).extracting(AiTokenLedger::getPersona)
                .containsExactly(Persona.JARVIS, Persona.ULTRON, Persona.VISAO);

        // 27 + 3 = 30 slots ocupados -> proxima chamada (31a) deve ser bloqueada
        assertThatThrownBy(() -> governor.checkCircuitBreaker())
                .isInstanceOf(CircuitBreakerOpenException.class);
    }

    @Test
    void fullDebateFailsFastWithoutPartialCallsWhenLessThanThreeCircuitBreakerSlotsRemain() {
        for (int i = 0; i < 28; i++) {
            governor.checkCircuitBreaker();
        }

        assertThatThrownBy(() -> executionService.debate("Ideia arriscada", null, "NORMAL", false))
                .isInstanceOf(CircuitBreakerOpenException.class);

        verify(geminiClient, never()).generateWithMetadata(anyString(), any(), anyString(), anyString(), any());
    }
}
