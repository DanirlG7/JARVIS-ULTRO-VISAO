package com.danirlg7.core.node;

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
@Table(name = "project_reports")
public class ProjectReport {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "project_name", length = 120, nullable = false)
    private String projectName;

    @Column(name = "original_prompt", columnDefinition = "text", nullable = false)
    private String originalPrompt;

    @Column(name = "architecture_summary", columnDefinition = "text")
    private String architectureSummary;

    @Column(name = "future_improvements", columnDefinition = "text")
    private String futureImprovements;

    @JdbcTypeCode(SqlTypes.TIMESTAMP)
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected ProjectReport() {
    }

    public ProjectReport(
            String projectName,
            String originalPrompt,
            String architectureSummary,
            String futureImprovements,
            Instant createdAt
    ) {
        this.projectName = projectName;
        this.originalPrompt = originalPrompt;
        this.architectureSummary = architectureSummary;
        this.futureImprovements = futureImprovements;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public String getProjectName() {
        return projectName;
    }

    public String getOriginalPrompt() {
        return originalPrompt;
    }

    public String getArchitectureSummary() {
        return architectureSummary;
    }

    public String getFutureImprovements() {
        return futureImprovements;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
