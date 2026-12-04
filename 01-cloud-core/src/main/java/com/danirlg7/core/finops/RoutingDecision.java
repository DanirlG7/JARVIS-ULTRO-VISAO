package com.danirlg7.core.finops;

public record RoutingDecision(
        String providerName,
        ProviderTier tier,
        boolean burnRateAlert,
        String warningMessage,
        double maxUtilizationRatio,
        Integer remainingRequests,
        Long remainingTokens
) {
}
