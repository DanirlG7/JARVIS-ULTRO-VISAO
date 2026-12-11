package com.danirlg7.core.persona;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "user_preferences")
public class UserPreference {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "pref_key", length = 80, unique = true, nullable = false)
    private String prefKey;

    @Column(name = "category", length = 40, nullable = false)
    private String category = "GERAL";

    @Column(name = "pref_value", columnDefinition = "text", nullable = false)
    private String prefValue;

    @Column(name = "source", length = 30, nullable = false)
    private String source = "LEARNED";

    @Column(name = "confidence", precision = 3, scale = 2, nullable = false)
    private BigDecimal confidence = new BigDecimal("0.80");

    @Column(name = "reinforcement_count", nullable = false)
    private int reinforcementCount = 1;

    @Column(name = "sensitive", nullable = false)
    private boolean sensitive = false;

    @Column(name = "active", nullable = false)
    private boolean active = true;

    @JdbcTypeCode(SqlTypes.TIMESTAMP)
    @Column(name = "last_used_at")
    private Instant lastUsedAt;

    @JdbcTypeCode(SqlTypes.TIMESTAMP)
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @JdbcTypeCode(SqlTypes.TIMESTAMP)
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected UserPreference() {
    }

    public UserPreference(
            String prefKey,
            String category,
            String prefValue,
            String source,
            BigDecimal confidence,
            int reinforcementCount,
            boolean sensitive,
            boolean active,
            Instant lastUsedAt,
            Instant createdAt,
            Instant updatedAt
    ) {
        this.prefKey = prefKey;
        this.category = category;
        this.prefValue = prefValue;
        this.source = source;
        this.confidence = confidence;
        this.reinforcementCount = reinforcementCount;
        this.sensitive = sensitive;
        this.active = active;
        this.lastUsedAt = lastUsedAt;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
    }

    public Long getId() {
        return id;
    }

    public String getPrefKey() {
        return prefKey;
    }

    public String getCategory() {
        return category;
    }

    public void setCategory(String category) {
        this.category = category;
    }

    public String getPrefValue() {
        return prefValue;
    }

    public void setPrefValue(String prefValue) {
        this.prefValue = prefValue;
    }

    public String getSource() {
        return source;
    }

    public void setSource(String source) {
        this.source = source;
    }

    public BigDecimal getConfidence() {
        return confidence;
    }

    public void setConfidence(BigDecimal confidence) {
        this.confidence = confidence;
    }

    public int getReinforcementCount() {
        return reinforcementCount;
    }

    public void setReinforcementCount(int reinforcementCount) {
        this.reinforcementCount = reinforcementCount;
    }

    public boolean isSensitive() {
        return sensitive;
    }

    public void setSensitive(boolean sensitive) {
        this.sensitive = sensitive;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public Instant getLastUsedAt() {
        return lastUsedAt;
    }

    public void setLastUsedAt(Instant lastUsedAt) {
        this.lastUsedAt = lastUsedAt;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }
}
