package com.danirlg7.core.finops;

import java.time.Instant;

public record QuotaSummary(
        String providerName,
        ProviderTier tier,
        Long dailyTokenLimit,
        boolean dailyTokenLimitInformed,
        Long tokensUsedToday,
        Integer dailyRequestLimit,
        Integer requestsUsedToday,
        Integer rpmLimit,
        Integer tpmLimit,
        ProviderStatus status,
        Instant resetAt,
        double utilizationRatio,
        boolean burnRateAlert
) {
}
