package com.danirlg7.core.ai;

public record AudioTranscriptionResult(
        String providerName,
        String modelId,
        String text,
        int latencyMs,
        int attemptCount,
        int httpStatus,
        int rateLimited429Count
) {
}
