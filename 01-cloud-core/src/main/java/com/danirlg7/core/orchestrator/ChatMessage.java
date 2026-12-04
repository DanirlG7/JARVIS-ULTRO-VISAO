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
@Table(name = "chat_messages")
public class ChatMessage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "conversation_id", nullable = false)
    private Long conversationId;

    @Column(name = "role", length = 10, nullable = false)
    private String role;

    @Column(name = "persona", length = 20)
    private String persona;

    @Column(name = "content", columnDefinition = "text", nullable = false)
    private String content;

    @Column(name = "tokens_in")
    private Integer tokensIn;

    @Column(name = "tokens_out")
    private Integer tokensOut;

    @JdbcTypeCode(SqlTypes.TIMESTAMP)
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected ChatMessage() {
    }

    public ChatMessage(
            Long conversationId,
            String role,
            String persona,
            String content,
            Integer tokensIn,
            Integer tokensOut,
            Instant createdAt
    ) {
        this.conversationId = conversationId;
        this.role = role;
        this.persona = persona;
        this.content = content;
        this.tokensIn = tokensIn;
        this.tokensOut = tokensOut;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public Long getConversationId() {
        return conversationId;
    }

    public String getRole() {
        return role;
    }

    public String getPersona() {
        return persona;
    }

    public String getContent() {
        return content;
    }

    public Integer getTokensIn() {
        return tokensIn;
    }

    public Integer getTokensOut() {
        return tokensOut;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
