package com.danirlg7.core.persona;

import com.danirlg7.core.scheduler.BackupHistory;
import com.danirlg7.core.scheduler.BackupHistoryService;
import com.danirlg7.core.scheduler.BriefingService;
import com.danirlg7.core.scheduler.DailyEventInbox;
import com.danirlg7.core.scheduler.DailyEventInboxRepository;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Component
public class InboxAndBackupContextContributor implements ContextContributor {

    private static final Pattern SAFE_CATEGORY_KEY = Pattern.compile("^[A-Z0-9_-]{1,20}$");
    private static final DateTimeFormatter CUIABA_DATE_TIME = DateTimeFormatter.ofPattern("dd/MM HH:mm")
            .withZone(BriefingService.CUIABA_ZONE);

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
        Instant soonLimit48h = now.plus(48, ChronoUnit.HOURS);
        Instant soonLimit72h = now.plus(72, ChronoUnit.HOURS);

        long highCount = pending.stream().filter(item -> "HIGH".equalsIgnoreCase(item.getPriority())).count();
        long overdueCount = pending.stream()
                .filter(item -> item.getDueDate() != null && item.getDueDate().isBefore(now))
                .count();
        long dueSoonOrOverdue48h = pending.stream()
                .filter(item -> item.getDueDate() != null && !item.getDueDate().isAfter(soonLimit48h))
                .count();
        long dueSoonOrOverdue72h = pending.stream()
                .filter(item -> item.getDueDate() != null && !item.getDueDate().isAfter(soonLimit72h))
                .count();
        Optional<DailyEventInbox> nearestDue = pending.stream()
                .filter(item -> item.getDueDate() != null)
                .min(Comparator.comparing(DailyEventInbox::getDueDate));
        String nearestLabel = nearestDue
                .map(item -> ", proximoPrazo=" + formatCountdown(item.getDueDate(), now))
                .orElse("");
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
            Instant backupAt = latest.getCreatedAt() != null
                    ? latest.getCreatedAt()
                    : latest.getBackupDate().atStartOfDay(BriefingService.CUIABA_ZONE).toInstant();
            long ageHours = Math.max(0L, ChronoUnit.HOURS.between(backupAt, now));
            boolean stale36h = ageHours > 36L;
            backupSummary = String.format(
                    "ultimo=%s (%s, status=%s, idade=%dh, stale36h=%s, rclone=%s, restoreTestado=%s, %d bytes)",
                    latest.getBackupDate(),
                    PersonaContextBuilder.sanitizeInline(latest.getFileName(), 80),
                    PersonaContextBuilder.sanitizeInline(latest.getStatus(), 20),
                    ageHours,
                    stale36h,
                    latest.isRemoteSynced(),
                    latest.isVerifiedRestore(),
                    latest.getSizeBytes()
            );
        }

        StringBuilder sb = new StringBuilder();
        sb.append(String.format(
                "Inbox pendente: %d item(ns) (altaPrioridade=%d, vencendo48hOuVencidos=%d, vencendo72hOuVencidos=%d, atrasados=%d%s, categorias=%s) | Backups: %s",
                pending.size(),
                highCount,
                dueSoonOrOverdue48h,
                dueSoonOrOverdue72h,
                overdueCount,
                nearestLabel,
                byCategory.isEmpty() ? "nenhuma" : byCategory,
                backupSummary
        ));

        if (!request.sensitiveAllowed()) {
            return Optional.of(new ContextBlock(key(), ContextSensitivity.SAFE_METADATA, sb.toString(), order()));
        }

        // ADR-011 ponto 5: textos livres da inbox sao anexados exclusivamente no modo local (sensitiveAllowed=true)
        if (!pending.isEmpty()) {
            List<DailyEventInbox> sorted = pending.stream()
                    .sorted(Comparator
                            .comparing((DailyEventInbox item) -> item.getDueDate() != null ? item.getDueDate() : Instant.MAX)
                            .thenComparingInt(item -> "HIGH".equalsIgnoreCase(item.getPriority()) ? 0 : 1)
                            .thenComparing(Comparator.comparing(DailyEventInbox::getId, Comparator.nullsLast(Comparator.reverseOrder()))))
                    .limit(8)
                    .toList();
            sb.append("\nDetalhes da Inbox (somente modo local):");
            for (DailyEventInbox item : sorted) {
                sb.append("\n- [")
                        .append(sanitizeCategory(item.getCategory()))
                        .append(" | ")
                        .append(PersonaContextBuilder.sanitizeInline(item.getPriority(), 15))
                        .append(" | ")
                        .append(formatCountdown(item.getDueDate(), now))
                        .append("] ")
                        .append(PersonaContextBuilder.sanitizeInline(item.getSummary(), 240));
            }
        }
        return Optional.of(new ContextBlock(key(), ContextSensitivity.SENSITIVE_LOCAL_ONLY, sb.toString(), order()));
    }

    private static String formatCountdown(Instant due, Instant now) {
        if (due == null) {
            return "sem prazo";
        }
        long totalMinutes = Duration.between(now, due).toMinutes();
        String cuiabaFormatted = CUIABA_DATE_TIME.format(due);
        if (totalMinutes < 0) {
            long overdueHours = Math.max(1L, Math.abs(totalMinutes) / 60L);
            long days = overdueHours / 24L;
            long remHours = overdueHours % 24L;
            String elapsed = days > 0 ? days + "d " + remHours + "h" : overdueHours + "h";
            return "ATRASADO " + elapsed + " (" + cuiabaFormatted + ")";
        }
        long remainingHours = totalMinutes / 60L;
        if (remainingHours <= 72L) {
            long days = remainingHours / 24L;
            long remHours = remainingHours % 24L;
            String span = days > 0
                    ? days + "d " + remHours + "h"
                    : Math.max(1L, remainingHours) + "h";
            return "VENCE EM " + span + " (" + cuiabaFormatted + ")";
        }
        long days = remainingHours / 24L;
        return "vence em " + days + "d (" + cuiabaFormatted + ")";
    }

    private static String sanitizeCategory(String rawCategory) {
        if (rawCategory == null) {
            return "GERAL";
        }
        String normalized = rawCategory.trim().toUpperCase(Locale.ROOT);
        return SAFE_CATEGORY_KEY.matcher(normalized).matches() ? normalized : "OUTROS";
    }
}
