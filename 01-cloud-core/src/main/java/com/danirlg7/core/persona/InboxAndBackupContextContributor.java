package com.danirlg7.core.persona;

import com.danirlg7.core.scheduler.BackupHistory;
import com.danirlg7.core.scheduler.BackupHistoryService;
import com.danirlg7.core.scheduler.BriefingService;
import com.danirlg7.core.scheduler.DailyEventInbox;
import com.danirlg7.core.scheduler.DailyEventInboxRepository;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Component
public class InboxAndBackupContextContributor implements ContextContributor {

    private static final Pattern SAFE_CATEGORY_KEY = Pattern.compile("^[A-Z0-9_-]{1,20}$");

    private final DailyEventInboxRepository inboxRepo;
    private final BackupHistoryService backupHistoryService;
    private final Clock clock;

    public InboxAndBackupContextContributor(
            DailyEventInboxRepository inboxRepo,
            BackupHistoryService backupHistoryService,
            Clock clock
    ) {
        this.inboxRepo = inboxRepo;
        this.backupHistoryService = backupHistoryService;
        this.clock = clock;
    }

    @Override
    public String key() {
        return "inbox_and_backups";
    }

    @Override
    public int order() {
        return 40;
    }

    @Override
    public boolean supports(ContextBuildRequest request) {
        return request != null && request.includeOperationalContext();
    }

    @Override
    public Optional<ContextBlock> contribute(ContextBuildRequest request) {
        List<DailyEventInbox> pending = inboxRepo.findBySourceNotInAndAcknowledgedFalseOrderByIdDesc(
                BriefingService.BRIEFING_SOURCES
        );
        Instant now = clock.instant();
        Instant soonLimit = now.plus(48, ChronoUnit.HOURS);

        long highCount = pending.stream().filter(item -> "HIGH".equalsIgnoreCase(item.getPriority())).count();
        long dueSoonOrOverdue = pending.stream()
                .filter(item -> item.getDueDate() != null && !item.getDueDate().isAfter(soonLimit))
                .count();
        Map<String, Long> byCategory = pending.stream()
                .collect(Collectors.groupingBy(
                        item -> sanitizeCategory(item.getCategory()),
                        Collectors.counting()
                ));

        List<BackupHistory> backups = backupHistoryService.findRecent();
        String backupSummary;
        if (backups.isEmpty()) {
            backupSummary = "nenhum registro em backup_history";
        } else {
            BackupHistory latest = backups.getFirst();
            backupSummary = String.format(
                    "ultimo=%s (%s, status=%s, rclone=%s, restoreTestado=%s, %d bytes)",
                    latest.getBackupDate(),
                    PersonaContextBuilder.sanitizeInline(latest.getFileName(), 80),
                    PersonaContextBuilder.sanitizeInline(latest.getStatus(), 20),
                    latest.isRemoteSynced(),
                    latest.isVerifiedRestore(),
                    latest.getSizeBytes()
            );
        }

        StringBuilder sb = new StringBuilder();
        sb.append(String.format(
                "Inbox pendente: %d item(ns) (altaPrioridade=%d, vencendo48hOuVencidos=%d, categorias=%s) | Backups: %s",
                pending.size(),
                highCount,
                dueSoonOrOverdue,
                byCategory.isEmpty() ? "nenhuma" : byCategory,
                backupSummary
        ));

        if (!request.sensitiveAllowed()) {
            return Optional.of(new ContextBlock(key(), ContextSensitivity.SAFE_METADATA, sb.toString(), order()));
        }

        // ADR-011 ponto 5: textos livres da inbox sao anexados exclusivamente no modo local (sensitiveAllowed=true)
        if (!pending.isEmpty()) {
            sb.append("\nDetalhes da Inbox (somente modo local):");
            int limit = Math.min(8, pending.size());
            for (int i = 0; i < limit; i++) {
                DailyEventInbox item = pending.get(i);
                sb.append("\n- [")
                        .append(sanitizeCategory(item.getCategory()))
                        .append(" | ")
                        .append(PersonaContextBuilder.sanitizeInline(item.getPriority(), 15))
                        .append("] ")
                        .append(PersonaContextBuilder.sanitizeInline(item.getSummary(), 240));
            }
        }
        return Optional.of(new ContextBlock(key(), ContextSensitivity.SENSITIVE_LOCAL_ONLY, sb.toString(), order()));
    }

    private static String sanitizeCategory(String rawCategory) {
        if (rawCategory == null) {
            return "GERAL";
        }
        String normalized = rawCategory.trim().toUpperCase(Locale.ROOT);
        return SAFE_CATEGORY_KEY.matcher(normalized).matches() ? normalized : "OUTROS";
    }
}
