package com.danirlg7.core.finops;

import com.danirlg7.core.node.NodeHeartbeat;
import com.danirlg7.core.node.NodeHeartbeatRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.test.context.ActiveProfiles;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@ActiveProfiles("test")
class ResourceQuotaGovernorJpaTest {

    @Autowired
    private AiProviderPoolRepository providerRepo;

    @Autowired
    private AiTokenLedgerRepository ledgerRepo;

    @Autowired
    private NodeHeartbeatRepository heartbeatRepo;

    @Test
    void persistsAndQueriesNullDailyTokenLimitAndRecordsLedgerInDb() {
        Instant now = Instant.parse("2026-12-02T15:00:00Z");
        MutableClock clock = new MutableClock(now);
        Instant resetAt = now.plus(1, ChronoUnit.DAYS);

        providerRepo.save(new AiProviderPool(
                "ollama-qwen-7b", ProviderTier.LOCAL, null, null, null, null, ProviderStatus.ACTIVE, resetAt
        ));
        providerRepo.save(new AiProviderPool(
                "google:gemini-3.5-flash-lite", ProviderTier.FREE_POOL, null, 500, 15, 250_000, ProviderStatus.ACTIVE, resetAt
        ));
        providerRepo.save(new AiProviderPool(
                "groq:qwen/qwen3.8-27b", ProviderTier.FREE_POOL, 200_000L, 1000, 30, 8_000, ProviderStatus.ACTIVE, resetAt
        ));
        heartbeatRepo.save(new NodeHeartbeat("pc-cuiaba", "IDLE", now.minusSeconds(15)));

        ResourceQuotaGovernor governor = new ResourceQuotaGovernor(providerRepo, ledgerRepo, heartbeatRepo, clock);

        RoutingDecision normal = governor.selectRouting(RoutingRequest.of("NORMAL", false, 1000, 1));
        assertThat(normal.providerName()).isEqualTo("google:gemini-3.5-flash-lite");

        RoutingDecision sensitive = governor.selectRouting(RoutingRequest.of("NORMAL", true, 1000, 1));
        assertThat(sensitive.providerName()).isEqualTo("ollama-qwen-7b");

        governor.recordExecution("google:gemini-3.5-flash-lite", Persona.JARVIS, 250, 120, 410, 1, 200, 0);
        governor.recordExecution("google:gemini-3.5-flash-lite", Persona.ULTRON, 100, 80, 290, 2, 429, 1);

        AiProviderPool updated = providerRepo.findByProviderName("google:gemini-3.5-flash-lite").orElseThrow();
        assertThat(updated.getDailyTokenLimit()).isNull();
        assertThat(updated.getTokensUsedToday()).isEqualTo(550L);
        assertThat(updated.getRequestsUsedToday()).isEqualTo(3);
        assertThat(updated.getStatus()).isEqualTo(ProviderStatus.COOLDOWN);
        assertThat(ledgerRepo.count()).isEqualTo(2L);
    }
}
