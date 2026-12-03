package com.danirlg7.core.finops;

public record RoutingRequest(
        String complexity,
        boolean sensitive,
        int estimatedPromptTokens,
        int requiredCalls,
        Boolean localOnlineOverride
) {
    public RoutingRequest {
        if (estimatedPromptTokens < 0) {
            throw new IllegalArgumentException("estimatedPromptTokens must be >= 0");
        }
        if (requiredCalls < 1) {
            throw new IllegalArgumentException("requiredCalls must be >= 1");
        }
    }

    public static RoutingRequest of(String complexity, boolean localOnline) {
        return new RoutingRequest(complexity, false, 0, 1, localOnline);
    }

    public static RoutingRequest of(
            String complexity,
            boolean sensitive,
            int estimatedPromptTokens,
            int requiredCalls
    ) {
        return new RoutingRequest(complexity, sensitive, estimatedPromptTokens, requiredCalls, null);
    }

    public static RoutingRequest of(
            String complexity,
            boolean sensitive,
            int estimatedPromptTokens,
            int requiredCalls,
            boolean localOnlineOverride
    ) {
        return new RoutingRequest(complexity, sensitive, estimatedPromptTokens, requiredCalls, localOnlineOverride);
    }
}
