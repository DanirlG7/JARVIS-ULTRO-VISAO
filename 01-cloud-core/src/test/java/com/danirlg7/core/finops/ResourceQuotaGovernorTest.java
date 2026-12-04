package com.danirlg7.core.finops;

import com.danirlg7.core.node.NodeHeartbeat;
import com.danirlg7.core.node.NodeHeartbeatRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ResourceQuotaGovernorTest {

    @Mock
    private AiProviderPoolRepository providerRepo;

    @Mock
    private AiTokenLedgerRepository ledgerRepo;

    @Mock
    private NodeHeartbeatRepository heartbeatRepo;

    private MutableClock clock;
    private ResourceQuotaGovernor governor;
    private Instant futureReset;

    @BeforeEach
    void setUp() {
        Instant start = Instant.parse("2026-12-02T14:00:00Z");
        clock = new MutableClock(start);
        futureReset = start.plus(1, ChronoUnit.DAYS);
        governor = new ResourceQuotaGovernor(providerRepo, ledgerRepo, heartbeatRepo, clock);

        lenient().when(providerRepo.save(any(AiProviderPool.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        lenient().when(providerRepo.resetDailyCountersAtomic(anyString(), any(), any(), any()))
                .thenReturn(1);
        lenient().when(providerRepo.incrementUsageAtomic(anyString(), anyLong(), anyInt()))
                .thenReturn(1);
        lenient().when(providerRepo.markCooldownIfActive(anyString()))
                .thenReturn(1);
        lenient().when(ledgerRepo.save(any(AiTokenLedger.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        lenient().when(heartbeatRepo.findAll()).thenReturn(List.of());
    }

    @Test
    void circuitBreakerBlocks31stCallIn10MinutesAndRecoversAfterWindow() {
        for (int i = 0; i < 30; i++) {
            governor.checkCircuitBreaker();
        }
        assertThatThrownBy(() -> governor.checkCircuitBreaker())
                .isInstanceOf(CircuitBreakerOpenException.class)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("CIRCUIT_BREAKER_OPEN");

        clock.advance(Duration.ofMinutes(10).plusSeconds(1));
        governor.checkCircuitBreaker();
    }

    @Test
    void dailyTokenLimitNullInFreePoolIsNotZeroAndControlsByRpdAndTpm() {
        AiProviderPool flashLite = new AiProviderPool(
                "google:gemini-3.5-flash-lite",
                ProviderTier.FREE_POOL,
                null,   // nao informado pelo AI Studio
                500,
                15,
                250_000,
                ProviderStatus.ACTIVE,
                futureReset
        );
        when(providerRepo.findAll()).thenReturn(List.of(flashLite));

        // Com daily_token_limit = NULL e requests_used_today = 0, nao pode ser bloqueado por COALESCE(..., 0)
        RoutingDecision decision = governor.selectRouting(
                RoutingRequest.of("NORMAL", false, 1_500, 1, false)
        );
        assertThat(decision.providerName()).isEqualTo("google:gemini-3.5-flash-lite");
        assertThat(decision.burnRateAlert()).isFalse();
        assertThat(decision.remainingTokens()).isNull();
        assertThat(decision.remainingRequests()).isEqualTo(500);

        // Aos 80% de RPD (400/500), deve disparar alerta mesmo com daily_token_limit = NULL
        flashLite.setRequestsUsedToday(400);
        RoutingDecision alertDecision = governor.selectRouting(
                RoutingRequest.of("NORMAL", false, 1_500, 1, false)
        );
        assertThat(alertDecision.burnRateAlert()).isTrue();
        assertThat(alertDecision.maxUtilizationRatio()).isEqualTo(0.80);

        // Arena de Debate exige 3 chamadas: 498 + 3 = 501 > 500 -> bloqueado (nunca ilimitado!)
        flashLite.setRequestsUsedToday(498);
        assertThatThrownBy(() -> governor.selectRouting(
                RoutingRequest.of("NORMAL", false, 500, 3, false)
        )).isInstanceOf(NoEligibleProviderException.class);

        // Aos 500/500, nenhuma chamada restante -> bloqueado
        flashLite.setRequestsUsedToday(500);
        assertThatThrownBy(() -> governor.selectRouting(
                RoutingRequest.of("NORMAL", false, 100, 1, false)
        )).isInstanceOf(NoEligibleProviderException.class);
    }

    @Test
    void freePoolWithBothDailyLimitsNullIsNeverTreatedAsUnlimited() {
        AiProviderPool unconfiguredFree = new AiProviderPool(
                "mystery:free-model",
                ProviderTier.FREE_POOL,
                null,
                null,
                30,
                16_000,
                ProviderStatus.ACTIVE,
                futureReset
        );
        when(providerRepo.findAll()).thenReturn(List.of(unconfiguredFree));

        assertThatThrownBy(() -> governor.selectRouting(
                RoutingRequest.of("NORMAL", false, 100, 1, false)
        )).isInstanceOf(NoEligibleProviderException.class);
    }

    @Test
    void dailyTokenLimitNullInLocalTierIsAllowedWhenLocalOnline() {
        AiProviderPool ollama = new AiProviderPool(
                "ollama-qwen-7b",
                ProviderTier.LOCAL,
                null,
                null,
                null,
                null,
                ProviderStatus.ACTIVE,
                futureReset
        );
        when(providerRepo.findAll()).thenReturn(List.of(ollama));

        RoutingDecision decision = governor.selectRouting(
                RoutingRequest.of("LOW", false, 2_000, 1, true)
        );
        assertThat(decision.providerName()).isEqualTo("ollama-qwen-7b");
        assertThat(decision.tier()).isEqualTo(ProviderTier.LOCAL);
        assertThat(decision.burnRateAlert()).isFalse();
    }

    @Test
    void mostRestrictiveLimitBetweenTokensAndRequestsTriggers80PercentAlert() {
        AiProviderPool groq = new AiProviderPool(
                "groq:qwen/qwen3.8-27b",
                ProviderTier.FREE_POOL,
                200_000L,
                1_000,
                30,
                8_000,
                ProviderStatus.ACTIVE,
                futureReset
        );

        // Caso A: tokens baixos (5%), requisicoes >= 80% (800/1000)
        groq.setTokensUsedToday(10_000L);
        groq.setRequestsUsedToday(800);
        ResourceQuotaGovernor.ProviderQuotaAssessment byRpd =
                governor.evaluateProvider(groq, 500, 1, clock.instant());
        assertThat(byRpd.eligible()).isTrue();
        assertThat(byRpd.burnRateAlert()).isTrue();
        assertThat(byRpd.maxUtilizationRatio()).isEqualTo(0.80);

        // Caso B: requisicoes baixas (1%), tokens >= 80% (164k/200k = 82%)
        groq.setTokensUsedToday(164_000L);
        groq.setRequestsUsedToday(10);
        ResourceQuotaGovernor.ProviderQuotaAssessment byTpd =
                governor.evaluateProvider(groq, 500, 1, clock.instant());
        assertThat(byTpd.eligible()).isTrue();
        assertThat(byTpd.burnRateAlert()).isTrue();
        assertThat(byTpd.maxUtilizationRatio()).isEqualTo(0.82);
    }

    @Test
    void tpmGuardSkipsGroq8kWhenPromptExceedsLimitAndSelectsFlashLite() {
        AiProviderPool groq = new AiProviderPool(
                "groq:qwen/qwen3.8-27b",
                ProviderTier.FREE_POOL,
                200_000L,
                1_000,
                30,
                8_000,
                ProviderStatus.ACTIVE,
                futureReset
        );
        AiProviderPool flashLite = new AiProviderPool(
                "google:gemini-3.5-flash-lite",
                ProviderTier.FREE_POOL,
                null,
                500,
                15,
                250_000,
                ProviderStatus.ACTIVE,
                futureReset
        );
        when(providerRepo.findAll()).thenReturn(List.of(groq, flashLite));

        RoutingDecision decision = governor.selectRouting(
                RoutingRequest.of("NORMAL", false, 9_500, 1, false)
        );
        assertThat(decision.providerName()).isEqualTo("google:gemini-3.5-flash-lite");

        // Se apenas Groq existir e prompt > 8K TPM, bloqueia antes de enviar
        when(providerRepo.findAll()).thenReturn(List.of(groq));
        assertThatThrownBy(() -> governor.selectRouting(
                RoutingRequest.of("NORMAL", false, 9_500, 1, false)
        )).isInstanceOf(NoEligibleProviderException.class);
    }

    @Test
    void rpmGuardSkipsProviderWhenPerMinuteLimitReached() {
        AiProviderPool flashLite = new AiProviderPool(
                "google:gemini-3.5-flash-lite",
                ProviderTier.FREE_POOL,
                null,
                500,
                2, // 2 RPM
                250_000,
                ProviderStatus.ACTIVE,
                futureReset
        );
        AiProviderPool groq = new AiProviderPool(
                "groq:openai/gpt-oss-20b",
                ProviderTier.FREE_POOL,
                200_000L,
                1_000,
                30,
                8_000,
                ProviderStatus.ACTIVE,
                futureReset
        );
        when(providerRepo.findAll()).thenReturn(List.of(flashLite, groq));

        assertThat(governor.selectRouting(RoutingRequest.of("NORMAL", false, 200, 1, false)).providerName())
                .isEqualTo("google:gemini-3.5-flash-lite");
        assertThat(governor.selectRouting(RoutingRequest.of("NORMAL", false, 200, 1, false)).providerName())
                .isEqualTo("google:gemini-3.5-flash-lite");

        // 3a chamada no mesmo minuto pula Flash Lite (2 RPM) para Groq
        assertThat(governor.selectRouting(RoutingRequest.of("NORMAL", false, 200, 1, false)).providerName())
                .isEqualTo("groq:openai/gpt-oss-20b");
    }

    @Test
    void sensitiveDataRoutesOnlyToLocalAndNeverFallsBackToFreePool() {
        AiProviderPool ollama = new AiProviderPool(
                "ollama-qwen-7b", ProviderTier.LOCAL, null, null, null, null, ProviderStatus.ACTIVE, futureReset
        );
        AiProviderPool flashLite = new AiProviderPool(
                "google:gemini-3.5-flash-lite", ProviderTier.FREE_POOL, null, 500, 15, 250_000, ProviderStatus.ACTIVE, futureReset
        );
        when(providerRepo.findAll()).thenReturn(List.of(ollama, flashLite));

        // Local online -> usa exclusivamente Ollama local mesmo com complexidade NORMAL
        RoutingDecision localDecision = governor.selectRouting(
                RoutingRequest.of("NORMAL", true, 300, 1, true)
        );
        assertThat(localDecision.providerName()).isEqualTo("ollama-qwen-7b");

        // Local offline -> NUNCA cai no pool gratuito!
        assertThatThrownBy(() -> governor.selectRouting(
                RoutingRequest.of("NORMAL", true, 300, 1, false)
        )).isInstanceOf(SensitiveDataLocalRequiredException.class);
    }

    @Test
    void excludesEmbeddingModelsDisabled20RpdAndPaidProviders() {
        AiProviderPool localEmbed = new AiProviderPool(
                "ollama-nomic-embed-text", ProviderTier.LOCAL, null, null, null, null, ProviderStatus.ACTIVE, futureReset
        );
        AiProviderPool google20Rpd = new AiProviderPool(
                "google:gemini-4-hydrogen", ProviderTier.FREE_POOL, null, 20, 5, 250_000, ProviderStatus.DISABLED, futureReset
        );
        AiProviderPool paid = new AiProviderPool(
                "gemini-pro-paid", ProviderTier.PAID, 0L, 0, 0, 0, ProviderStatus.DISABLED, futureReset
        );
        AiProviderPool paidEvenIfActive = new AiProviderPool(
                "gemini-pro-paid-active", ProviderTier.PAID, 1_000_000L, 1000, 60, 1_000_000, ProviderStatus.ACTIVE, futureReset
        );
        when(providerRepo.findAll()).thenReturn(List.of(localEmbed, google20Rpd, paid, paidEvenIfActive));

        assertThatThrownBy(() -> governor.selectRouting(
                RoutingRequest.of("LOW", false, 100, 1, true)
        )).isInstanceOf(NoEligibleProviderException.class);
    }

    @Test
    void burnRate80PercentSwitchesToLocalWhenOnline() {
        AiProviderPool ollama = new AiProviderPool(
                "ollama-qwen-7b", ProviderTier.LOCAL, null, null, null, null, ProviderStatus.ACTIVE, futureReset
        );
        AiProviderPool flashLite = new AiProviderPool(
                "google:gemini-3.5-flash-lite", ProviderTier.FREE_POOL, null, 500, 15, 250_000, ProviderStatus.ACTIVE, futureReset
        );
        flashLite.setRequestsUsedToday(410); // 82%
        when(providerRepo.findAll()).thenReturn(List.of(ollama, flashLite));

        RoutingDecision decision = governor.selectRouting(
                RoutingRequest.of("NORMAL", false, 200, 1, true)
        );
        assertThat(decision.providerName()).isEqualTo("ollama-qwen-7b");
        assertThat(decision.burnRateAlert()).isTrue();
    }

    @Test
    void criticalComplexityReturnsManualHandoff() {
        assertThat(governor.selectProvider("CRITICAL", true)).isEqualTo("manual-handoff");
    }

    @Test
    void heartbeatRespects90SecondTtlAndGamingEcoStates() {
        Instant now = clock.instant();
        when(heartbeatRepo.findAll()).thenReturn(List.of(new NodeHeartbeat("pc-cuiaba", "IDLE", now.minusSeconds(30))));
        assertThat(governor.isLocalNodeOnline()).isTrue();

        when(heartbeatRepo.findAll()).thenReturn(List.of(new NodeHeartbeat("pc-cuiaba", "GAMING", now.minusSeconds(5))));
        assertThat(governor.isLocalNodeOnline()).isFalse();

        when(heartbeatRepo.findAll()).thenReturn(List.of(new NodeHeartbeat("pc-cuiaba", "ECO", now.minusSeconds(5))));
        assertThat(governor.isLocalNodeOnline()).isFalse();

        when(heartbeatRepo.findAll()).thenReturn(List.of(new NodeHeartbeat("pc-cuiaba", "IDLE", now.minusSeconds(95))));
        assertThat(governor.isLocalNodeOnline()).isFalse();
    }

    @Test
    void debateRequiredCallsReservesSlotsInRpmAndCircuitBreaker() {
        AiProviderPool flashLite = new AiProviderPool(
                "google:gemini-3.5-flash-lite",
                ProviderTier.FREE_POOL,
                null,
                500,
                4, // 4 RPM
                250_000,
                ProviderStatus.ACTIVE,
                futureReset
        );
        AiProviderPool groq = new AiProviderPool(
                "groq:openai/gpt-oss-20b",
                ProviderTier.FREE_POOL,
                200_000L,
                1_000,
                30,
                8_000,
                ProviderStatus.ACTIVE,
                futureReset
        );
        when(providerRepo.findAll()).thenReturn(List.of(flashLite, groq));

        // 1 debate completo consome 3 slots no RPM da Flash Lite e no circuit breaker
        assertThat(governor.selectRouting(RoutingRequest.of("NORMAL", false, 300, 3, false)).providerName())
                .isEqualTo("google:gemini-3.5-flash-lite");

        // 2o debate exige 3 slots (3 + 3 = 6 > 4 RPM): pula Flash Lite para Groq
        assertThat(governor.selectRouting(RoutingRequest.of("NORMAL", false, 300, 3, false)).providerName())
                .isEqualTo("groq:openai/gpt-oss-20b");

        // Ao todo foram 6 chamadas reservadas no circuit breaker; mais 24 completam 30 e a 31a bloqueia
        for (int i = 0; i < 24; i++) {
            governor.checkCircuitBreaker();
        }
        assertThatThrownBy(() -> governor.checkCircuitBreaker())
                .isInstanceOf(CircuitBreakerOpenException.class);
    }

    @Test
    void resetOccursOnlyWhenUtcClockPassesResetAtAnd429TriggersAtomicIncrementAndCooldown() {
        Instant now = clock.instant();
        Instant expiredReset = now.minusSeconds(10);
        AiProviderPool groq = new AiProviderPool(
                "groq:qwen/qwen3.8-27b",
                ProviderTier.FREE_POOL,
                200_000L,
                1_000,
                30,
                8_000,
                ProviderStatus.COOLDOWN,
                expiredReset
        );
        groq.setTokensUsedToday(150_000L);
        groq.setRequestsUsedToday(900);
        when(providerRepo.findAll()).thenReturn(List.of(groq));

        RoutingDecision decision = governor.selectRouting(RoutingRequest.of("NORMAL", false, 500, 1, false));
        assertThat(decision.providerName()).isEqualTo("groq:qwen/qwen3.8-27b");
        verify(providerRepo).resetDailyCountersAtomic(
                eq("groq:qwen/qwen3.8-27b"),
                eq(expiredReset),
                eq(expiredReset.plus(1, ChronoUnit.DAYS)),
                eq(now)
        );
        assertThat(groq.getTokensUsedToday()).isZero();
        assertThat(groq.getRequestsUsedToday()).isZero();
        assertThat(groq.getStatus()).isEqualTo(ProviderStatus.ACTIVE);
        assertThat(groq.getResetAt()).isAfter(now);

        when(providerRepo.findByProviderName("groq:qwen/qwen3.8-27b")).thenReturn(Optional.of(groq));
        governor.recordExecution("groq:qwen/qwen3.8-27b", Persona.ULTRON, 120, 0, 340, 2, 429, 1);

        ArgumentCaptor<AiTokenLedger> ledgerCaptor = ArgumentCaptor.forClass(AiTokenLedger.class);
        verify(ledgerRepo).save(ledgerCaptor.capture());
        assertThat(ledgerCaptor.getValue().getAttemptCount()).isEqualTo(2);
        assertThat(ledgerCaptor.getValue().getHttpStatus()).isEqualTo(429);
        assertThat(ledgerCaptor.getValue().getRateLimited429Count()).isEqualTo(1);
        verify(providerRepo).incrementUsageAtomic("groq:qwen/qwen3.8-27b", 120L, 2);
        verify(providerRepo).markCooldownIfActive("groq:qwen/qwen3.8-27b");
    }
}
