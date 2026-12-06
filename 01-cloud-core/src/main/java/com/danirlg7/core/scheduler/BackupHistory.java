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
import java.time.LocalDate;

@Entity
@Table(name = "backup_history")
public class BackupHistory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "backup_date", nullable = false)
    private LocalDate backupDate;

    @Column(name = "file_name", length = 160, nullable = false)
    private String fileName;

    @Column(name = "size_bytes", nullable = false)
    private Long sizeBytes = 0L;

    @Column(name = "remote_synced", nullable = false)
    private boolean remoteSynced = false;

    @Column(name = "verified_restore", nullable = false)
    private boolean verifiedRestore = false;

    @Column(name = "status", length = 20, nullable = false)
    private String status;

    @Column(name = "details", length = 400)
    private String details;

    @JdbcTypeCode(SqlTypes.TIMESTAMP)
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected BackupHistory() {
    }

    public BackupHistory(
            LocalDate backupDate,
            String fileName,
            Long sizeBytes,
            boolean remoteSynced,
            boolean verifiedRestore,
            String status,
            String details,
            Instant createdAt
    ) {
        this.backupDate = backupDate;
        this.fileName = fileName;
        this.sizeBytes = sizeBytes;
        this.remoteSynced = remoteSynced;
        this.verifiedRestore = verifiedRestore;
        this.status = status;
        this.details = details;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public LocalDate getBackupDate() {
        return backupDate;
    }

    public String getFileName() {
        return fileName;
    }

    public Long getSizeBytes() {
        return sizeBytes;
    }

    public boolean isRemoteSynced() {
        return remoteSynced;
    }

    public boolean isVerifiedRestore() {
        return verifiedRestore;
    }

    public String getStatus() {
        return status;
    }

    public String getDetails() {
        return details;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
