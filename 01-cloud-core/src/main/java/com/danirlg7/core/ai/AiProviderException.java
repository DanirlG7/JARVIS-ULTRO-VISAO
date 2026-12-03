package com.danirlg7.core.ai;

public class AiProviderException extends RuntimeException {

    private final String providerName;
    private final int httpStatus;
    private final int attemptCount;
    private final int rateLimited429Count;
    private final int latencyMs;

    public AiProviderException(
            String message,
            String providerName,
            int httpStatus,
            int attemptCount,
            int rateLimited429Count,
            int latencyMs
    ) {
        super(message);
        this.providerName = providerName;
        this.httpStatus = httpStatus;
        this.attemptCount = Math.max(1, attemptCount);
        this.rateLimited429Count = Math.max(0, rateLimited429Count);
        this.latencyMs = Math.max(0, latencyMs);
    }

    public String getProviderName() {
        return providerName;
    }

    public int getHttpStatus() {
        return httpStatus;
    }

    public int getAttemptCount() {
        return attemptCount;
    }

    public int getRateLimited429Count() {
        return rateLimited429Count;
    }

    public int getLatencyMs() {
        return latencyMs;
    }
}
