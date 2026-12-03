package com.danirlg7.core.finops;

import java.util.Set;

public record RoutingRequest(
        String complexity,
        boolean sensitive,
        int estimatedPromptTokens,
        int requiredCalls,
        Boolean localOnlineOverride,
        Set<String> supportedPrefixes
) {
    public RoutingRequest {
        if (estimatedPromptTokens < 0) {
            throw new IllegalArgumentException("estimatedPromptTokens must be >= 0");
        }
        if (requiredCalls < 1) {
            throw new IllegalArgumentException("requiredCalls must be >= 1");
        }
        supportedPrefixes = (supportedPrefixes == null || supportedPrefixes.isEmpty())
                ? Set.of()
                : Set.copyOf(supportedPrefixes);
    }

    public static RoutingRequest of(String complexity, boolean localOnline) {
        return new RoutingRequest(complexity, false, 0, 1, localOnline, Set.of());
    }

    public static RoutingRequest of(
            String complexity,
            boolean sensitive,
            int estimatedPromptTokens,
            int requiredCalls
    ) {
        return new RoutingRequest(complexity, sensitive, estimatedPromptTokens, requiredCalls, null, Set.of());
    }

    public static RoutingRequest of(
            String complexity,
            boolean sensitive,
            int estimatedPromptTokens,
            int requiredCalls,
            Set<String> supportedPrefixes
    ) {
        return new RoutingRequest(complexity, sensitive, estimatedPromptTokens, requiredCalls, null, supportedPrefixes);
    }

    public static RoutingRequest of(
            String complexity,
            boolean sensitive,
            int estimatedPromptTokens,
            int requiredCalls,
            boolean localOnlineOverride
    ) {
        return new RoutingRequest(complexity, sensitive, estimatedPromptTokens, requiredCalls, localOnlineOverride, Set.of());
    }
}
