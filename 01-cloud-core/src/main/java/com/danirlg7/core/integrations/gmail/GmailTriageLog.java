package com.danirlg7.core.integrations.gmail;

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
@Table(name = "gmail_triage_log")
public class GmailTriageLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "gmail_message_id", length = 128, nullable = false, unique = true)
    private String gmailMessageId;

    @Column(name = "classification", length = 32, nullable = false)
    private String classification;

    @Column(name = "priority", length = 15, nullable = false)
    private String priority = "NORMAL";

    @Column(name = "inbox_event_id")
    private Long inboxEventId;

    @JdbcTypeCode(SqlTypes.TIMESTAMP)
    @Column(name = "triaged_at", nullable = false)
    private Instant triagedAt;

    protected GmailTriageLog() {
    }

    public GmailTriageLog(
            String gmailMessageId,
            String classification,
            String priority,
            Long inboxEventId,
            Instant triagedAt
    ) {
        this.gmailMessageId = gmailMessageId;
        this.classification = classification;
        this.priority = priority;
        this.inboxEventId = inboxEventId;
        this.triagedAt = triagedAt;
    }

    public Long getId() {
        return id;
    }

    public String getGmailMessageId() {
        return gmailMessageId;
    }

    public String getClassification() {
        return classification;
    }

    public String getPriority() {
        return priority;
    }

    public Long getInboxEventId() {
        return inboxEventId;
    }

    public Instant getTriagedAt() {
        return triagedAt;
    }
}
