package com.danirlg7.core.finops;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Service
public class FinOpsLedgerService {

    public record ProviderUsageSummary(
            String providerName,
            long calls,
            long tokensIn,
            long tokensOut,
            long rateLimited429,
            long avgLatencyMs
    ) {
    }

    public record FinOpsWindowSummary(
            Instant since,
            Instant until,
            long totalCalls,
            long totalTokensIn,
            long totalTokensOut,
            long total429,
            List<ProviderUsageSummary> byProvider
    ) {
    }

    private final AiTokenLedgerRepository ledgerRepo;
    private final Clock clock;

    public FinOpsLedgerService(AiTokenLedgerRepository ledgerRepo, Clock clock) {
        this.ledgerRepo = ledgerRepo;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public FinOpsWindowSummary summarizeLast24Hours() {
        return summarizeWindow(Duration.ofHours(24));
    }

    @Transactional(readOnly = true)
    public FinOpsWindowSummary summarizeLast7Days() {
        return summarizeWindow(Duration.ofDays(7));
    }

    @Transactional(readOnly = true)
    public FinOpsWindowSummary summarizeWindow(Duration window) {
        Instant now = clock.instant();
        Instant since = now.minus(window);
        List<Object[]> rows = ledgerRepo.summarizeUsageSince(since);
        List<ProviderUsageSummary> providers = new ArrayList<>();
        long totalCalls = 0L;
        long totalIn = 0L;
        long totalOut = 0L;
        long total429 = 0L;

        for (Object[] row : rows) {
            if (row == null || row.length < 6) {
                continue;
            }
            String provider = row[0] == null ? "desconhecido" : row[0].toString();
            long calls = toLong(row[1]);
            long tokensIn = toLong(row[2]);
            long tokensOut = toLong(row[3]);
            long count429 = toLong(row[4]);
            long avgLatency = Math.round(toDouble(row[5]));
            providers.add(new ProviderUsageSummary(provider, calls, tokensIn, tokensOut, count429, avgLatency));
            totalCalls += calls;
            totalIn += tokensIn;
            totalOut += tokensOut;
            total429 += count429;
        }

        return new FinOpsWindowSummary(
                since,
                now,
                totalCalls,
                totalIn,
                totalOut,
                total429,
                List.copyOf(providers)
        );
    }

    private static long toLong(Object value) {
        if (value instanceof Number num) {
            return num.longValue();
        }
        return 0L;
    }

    private static double toDouble(Object value) {
        if (value instanceof Number num) {
            return num.doubleValue();
        }
        return 0.0;
    }
}
