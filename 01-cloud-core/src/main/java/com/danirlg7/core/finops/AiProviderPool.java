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
@Table(name = "ai_providers_pool")
public class AiProviderPool {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(name = "provider_name", length = 80, nullable = false, unique = true)
    private String providerName;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "tier", length = 20, nullable = false)
    private ProviderTier tier;

    /**
     * NULL significa "nao informado" pelo provedor (ADR-011), nunca ilimitado em FREE_POOL.
     */
    @Column(name = "daily_token_limit")
    private Long dailyTokenLimit;

    @Column(name = "tokens_used_today", nullable = false)
    private Long tokensUsedToday = 0L;

    @Column(name = "daily_request_limit")
    private Integer dailyRequestLimit;

    @Column(name = "requests_used_today", nullable = false)
    private Integer requestsUsedToday = 0;

    @Column(name = "rpm_limit")
    private Integer rpmLimit;

    @Column(name = "tpm_limit")
    private Integer tpmLimit;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "status", length = 20, nullable = false)
    private ProviderStatus status = ProviderStatus.ACTIVE;

    @Column(name = "reset_at", nullable = false)
    @JdbcTypeCode(SqlTypes.TIMESTAMP)
    private Instant resetAt;

    public AiProviderPool() {
    }

    public AiProviderPool(
            String providerName,
            ProviderTier tier,
            Long dailyTokenLimit,
            Integer dailyRequestLimit,
            Integer rpmLimit,
            Integer tpmLimit,
            ProviderStatus status,
            Instant resetAt
    ) {
        this.providerName = providerName;
        this.tier = tier;
        this.dailyTokenLimit = dailyTokenLimit;
        this.tokensUsedToday = 0L;
        this.dailyRequestLimit = dailyRequestLimit;
        this.requestsUsedToday = 0;
        this.rpmLimit = rpmLimit;
        this.tpmLimit = tpmLimit;
        this.status = status;
        this.resetAt = resetAt;
    }

    public Integer getId() {
        return id;
    }

    public String getProviderName() {
        return providerName;
    }

    public void setProviderName(String providerName) {
        this.providerName = providerName;
    }

    public ProviderTier getTier() {
        return tier;
    }

    public void setTier(ProviderTier tier) {
        this.tier = tier;
    }

    public Long getDailyTokenLimit() {
        return dailyTokenLimit;
    }

    public void setDailyTokenLimit(Long dailyTokenLimit) {
        this.dailyTokenLimit = dailyTokenLimit;
    }

    public Long getTokensUsedToday() {
        return tokensUsedToday;
    }

    public void setTokensUsedToday(Long tokensUsedToday) {
        this.tokensUsedToday = tokensUsedToday;
    }

    public Integer getDailyRequestLimit() {
        return dailyRequestLimit;
    }

    public void setDailyRequestLimit(Integer dailyRequestLimit) {
        this.dailyRequestLimit = dailyRequestLimit;
    }

    public Integer getRequestsUsedToday() {
        return requestsUsedToday;
    }

    public void setRequestsUsedToday(Integer requestsUsedToday) {
        this.requestsUsedToday = requestsUsedToday;
    }

    public Integer getRpmLimit() {
        return rpmLimit;
    }

    public void setRpmLimit(Integer rpmLimit) {
        this.rpmLimit = rpmLimit;
    }

    public Integer getTpmLimit() {
        return tpmLimit;
    }

    public void setTpmLimit(Integer tpmLimit) {
        this.tpmLimit = tpmLimit;
    }

    public ProviderStatus getStatus() {
        return status;
    }

    public void setStatus(ProviderStatus status) {
        this.status = status;
    }

    public Instant getResetAt() {
        return resetAt;
    }

    public void setResetAt(Instant resetAt) {
        this.resetAt = resetAt;
    }
}
