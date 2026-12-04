package com.danirlg7.core.finops;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;

@Entity
@Table(name = "ai_token_ledger")
public class AiTokenLedger {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "provider_name", length = 80, nullable = false)
    private String providerName;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "persona", length = 20, nullable = false)
    private Persona persona;

    @Column(name = "tokens_in", nullable = false)
    private Integer tokensIn = 0;

    @Column(name = "tokens_out", nullable = false)
    private Integer tokensOut = 0;

    @Column(name = "latency_ms")
    private Integer latencyMs;

    @Column(name = "attempt_count", nullable = false)
    private Integer attemptCount = 1;

    @Column(name = "http_status")
    private Integer httpStatus;

    @Column(name = "rate_limited_429_count", nullable = false)
    private Integer rateLimited429Count = 0;

    @Column(name = "created_at", nullable = false)
    @JdbcTypeCode(SqlTypes.TIMESTAMP)
    private Instant createdAt;

    public AiTokenLedger() {
    }

    public AiTokenLedger(
            String providerName,
            Persona persona,
            int tokensIn,
            int tokensOut,
            Integer latencyMs,
            int attemptCount,
            Integer httpStatus,
            int rateLimited429Count,
            Instant createdAt
    ) {
        this.providerName = providerName;
        this.persona = persona;
        this.tokensIn = Math.max(0, tokensIn);
        this.tokensOut = Math.max(0, tokensOut);
        this.latencyMs = latencyMs;
        this.attemptCount = Math.max(1, attemptCount);
        this.httpStatus = httpStatus;
        this.rateLimited429Count = Math.max(0, rateLimited429Count);
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public String getProviderName() {
        return providerName;
    }

    public Persona getPersona() {
        return persona;
    }

    public Integer getTokensIn() {
        return tokensIn;
    }

    public Integer getTokensOut() {
        return tokensOut;
    }

    public Integer getLatencyMs() {
        return latencyMs;
    }

    public Integer getAttemptCount() {
        return attemptCount;
    }

    public Integer getHttpStatus() {
        return httpStatus;
    }

    public Integer getRateLimited429Count() {
        return rateLimited429Count;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
