package com.danirlg7.core.orchestrator;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;

@Entity
@Table(name = "user_overrides")
public class UserOverride {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "topic", length = 200, nullable = false)
    private String topic;

    @Column(name = "jarvis_advice", columnDefinition = "text")
    private String jarvisAdvice;

    @Column(name = "ultron_warning", columnDefinition = "text")
    private String ultronWarning;

    @Column(name = "user_choice", columnDefinition = "text", nullable = false)
    private String userChoice;

    @Column(name = "failed_later", nullable = false)
    private boolean failedLater = false;

    @JdbcTypeCode(SqlTypes.TIMESTAMP)
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected UserOverride() {
    }

    public UserOverride(
            String topic,
            String jarvisAdvice,
            String ultronWarning,
            String userChoice,
            boolean failedLater,
            Instant createdAt
    ) {
        this.topic = topic;
        this.jarvisAdvice = jarvisAdvice;
        this.ultronWarning = ultronWarning;
        this.userChoice = userChoice;
        this.failedLater = failedLater;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public String getTopic() {
        return topic;
    }

    public String getJarvisAdvice() {
        return jarvisAdvice;
    }

    public String getUltronWarning() {
        return ultronWarning;
    }

    public String getUserChoice() {
        return userChoice;
    }

    public boolean isFailedLater() {
        return failedLater;
    }

    public void setFailedLater(boolean failedLater) {
        this.failedLater = failedLater;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
