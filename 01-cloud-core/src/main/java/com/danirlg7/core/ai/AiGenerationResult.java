package com.danirlg7.core.ai;

public record AiGenerationResult(
        String providerName,
        String modelId,
        String content,
        int tokensIn,
        int tokensOut,
        int latencyMs,
        int attemptCount,
        int httpStatus,
        int rateLimited429Count
) {
}
