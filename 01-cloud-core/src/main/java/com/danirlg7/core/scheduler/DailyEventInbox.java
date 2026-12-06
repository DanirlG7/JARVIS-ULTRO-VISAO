package com.danirlg7.core.scheduler;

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
@Table(name = "daily_events_inbox")
public class DailyEventInbox {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "source", length = 50, nullable = false)
    private String source;

    @Column(name = "category", length = 40, nullable = false)
    private String category;

    @Column(name = "summary", columnDefinition = "text", nullable = false)
    private String summary;

    @JdbcTypeCode(SqlTypes.TIMESTAMP)
    @Column(name = "due_date")
    private Instant dueDate;

    @Column(name = "priority", length = 15, nullable = false)
    private String priority = "NORMAL";

    @Column(name = "acknowledged", nullable = false)
    private boolean acknowledged = false;

    protected DailyEventInbox() {
    }

    public DailyEventInbox(
            String source,
            String category,
            String summary,
            Instant dueDate,
            String priority,
            boolean acknowledged
    ) {
        this.source = source;
        this.category = category;
        this.summary = summary;
        this.dueDate = dueDate;
        this.priority = priority;
        this.acknowledged = acknowledged;
    }

    public Long getId() {
        return id;
    }

    public String getSource() {
        return source;
    }

    public String getCategory() {
        return category;
    }

    public String getSummary() {
        return summary;
    }

    public void setSummary(String summary) {
        this.summary = summary;
    }

    public Instant getDueDate() {
        return dueDate;
    }

    public void setDueDate(Instant dueDate) {
        this.dueDate = dueDate;
    }

    public String getPriority() {
        return priority;
    }

    public void setPriority(String priority) {
        this.priority = priority;
    }

    public boolean isAcknowledged() {
        return acknowledged;
    }

    public void setAcknowledged(boolean acknowledged) {
        this.acknowledged = acknowledged;
    }
}
