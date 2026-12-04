package com.danirlg7.core.ai;

public class AiProviderException extends RuntimeException {

    private final String providerName;
    private final Integer httpStatus;
    private final boolean timeout;
    private final int attemptCount;
    private final int rateLimited429Count;
    private final int latencyMs;

    public AiProviderException(
            String message,
            String providerName,
            Integer httpStatus,
            int attemptCount,
            int rateLimited429Count,
            int latencyMs
    ) {
        this(
                message,
                providerName,
                httpStatus,
                httpStatus == null || Integer.valueOf(504).equals(httpStatus),
                attemptCount,
                rateLimited429Count,
                latencyMs,
                null
        );
    }

    public AiProviderException(
            String message,
            String providerName,
            Integer httpStatus,
            boolean timeout,
            int attemptCount,
            int rateLimited429Count,
            int latencyMs,
            Throwable cause
    ) {
        super(message, cause);
        this.providerName = providerName;
        this.httpStatus = httpStatus;
        this.timeout = timeout;
        this.attemptCount = Math.max(1, attemptCount);
        this.rateLimited429Count = Math.max(0, rateLimited429Count);
        this.latencyMs = Math.max(0, latencyMs);
    }

    public String getProviderName() {
        return providerName;
    }

    public Integer getHttpStatus() {
        return httpStatus;
    }

    public boolean isTimeout() {
        return timeout;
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
