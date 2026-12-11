package com.danirlg7.core.scheduler;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
public class BackupHistoryService {

    private static final Set<String> VALID_STATUSES = Set.of("SUCCESS", "LOCAL_ONLY", "FAILED");

    public record RecordBackupCommand(
            LocalDate backupDate,
            String fileName,
            Long sizeBytes,
            Boolean remoteSynced,
            Boolean verifiedRestore,
            String status,
            String details
    ) {
    }

    private final BackupHistoryRepository backupRepo;
    private final Clock clock;

    public BackupHistoryService(BackupHistoryRepository backupRepo, Clock clock) {
        this.backupRepo = backupRepo;
        this.clock = clock;
    }

    @Transactional
    public BackupHistory record(RecordBackupCommand cmd) {
        if (cmd == null || cmd.fileName() == null || cmd.fileName().isBlank()) {
            throw new IllegalArgumentException("fileName obrigatorio para registrar backup");
        }
        String fileName = cmd.fileName().trim();
        if (fileName.length() > 160) {
            throw new IllegalArgumentException("fileName excede 160 caracteres");
        }
        String status = cmd.status() == null || cmd.status().isBlank()
                ? "SUCCESS"
                : cmd.status().trim().toUpperCase(Locale.ROOT);
        if (!VALID_STATUSES.contains(status)) {
            throw new IllegalArgumentException("status invalido (use SUCCESS, LOCAL_ONLY ou FAILED)");
        }
        long sizeBytes = cmd.sizeBytes() == null ? 0L : Math.max(0L, cmd.sizeBytes());
        LocalDate backupDate = cmd.backupDate() != null
                ? cmd.backupDate()
                : clock.instant().atZone(BriefingService.CUIABA_ZONE).toLocalDate();
        String details = (cmd.details() == null || cmd.details().isBlank()) ? null : cmd.details().trim();
        if (details != null && details.length() > 400) {
            details = details.substring(0, 400);
        }

        return backupRepo.save(new BackupHistory(
                backupDate,
                fileName,
                sizeBytes,
                Boolean.TRUE.equals(cmd.remoteSynced()),
                Boolean.TRUE.equals(cmd.verifiedRestore()),
                status,
                details,
                clock.instant()
        ));
    }

    @Transactional(readOnly = true)
    public List<BackupHistory> findRecent() {
        return backupRepo.findTop5ByOrderByCreatedAtDescIdDesc();
    }
}
