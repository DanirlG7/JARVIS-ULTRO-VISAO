package com.danirlg7.core.orchestrator;

import com.danirlg7.core.finops.Persona;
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
@Table(name = "chat_conversations")
public class ChatConversation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "title", length = 200)
    private String title;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "persona", length = 20, nullable = false)
    private Persona persona;

    @Column(name = "compressed_summary", columnDefinition = "text")
    private String compressedSummary;

    @Column(name = "compressed_up_to_message_id")
    private Long compressedUpToMessageId;

    @Column(name = "contains_sensitive", nullable = false)
    private boolean containsSensitive = false;

    @JdbcTypeCode(SqlTypes.TIMESTAMP)
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected ChatConversation() {
    }

    public ChatConversation(String title, Persona persona, Instant createdAt) {
        this.title = title;
        this.persona = persona;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public String getTitle() {
        return title;
    }

    public Persona getPersona() {
        return persona;
    }

    public String getCompressedSummary() {
        return compressedSummary;
    }

    public void setCompressedSummary(String compressedSummary) {
        this.compressedSummary = compressedSummary;
    }

    public Long getCompressedUpToMessageId() {
        return compressedUpToMessageId;
    }

    public void setCompressedUpToMessageId(Long compressedUpToMessageId) {
        this.compressedUpToMessageId = compressedUpToMessageId;
    }

    public boolean isContainsSensitive() {
        return containsSensitive;
    }

    public void setContainsSensitive(boolean containsSensitive) {
        this.containsSensitive = containsSensitive;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
