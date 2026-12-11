package com.danirlg7.core.scheduler;

import com.danirlg7.core.finops.ProviderStatus;
import com.danirlg7.core.finops.QuotaSummary;
import com.danirlg7.core.finops.ResourceQuotaGovernor;
import com.danirlg7.core.node.LocalTaskQueue;
import com.danirlg7.core.node.LocalTaskQueueRepository;
import com.danirlg7.core.node.TaskStatus;
import com.danirlg7.core.orchestrator.UserOverride;
import com.danirlg7.core.orchestrator.UserOverrideRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

@Service
public class UrgencyRadarService {

    public static final String SEVERITY_CRITICAL = "CRITICAL";
    public static final String SEVERITY_HIGH = "HIGH";
    public static final String SEVERITY_WARNING = "WARNING";

    public record RadarAlert(
            String id,
            String category,
            String severity,
            String title,
            String summary,
            String targetRoute,
            Long resourceId,
            Instant dueAt
    ) {
    }

    public record RadarSnapshot(
            Instant generatedAt,
            int criticalCount,
            int highCount,
            int warningCount,
            boolean pcOnline,
            String pcState,
            List<RadarAlert> alerts
    ) {
    }

    private final DailyEventInboxRepository inboxRepo;
    private final ResourceQuotaGovernor governor;
    private final BackupHistoryService backupHistoryService;
    private final LocalTaskQueueRepository taskQueueRepo;
    private final UserOverrideRepository overrideRepo;
    private final Clock clock;

    @Autowired
    public UrgencyRadarService(
            DailyEventInboxRepository inboxRepo,
            ResourceQuotaGovernor governor,
            BackupHistoryService backupHistoryService,
            LocalTaskQueueRepository taskQueueRepo,
            UserOverrideRepository overrideRepo,
            Clock clock
    ) {
        this.inboxRepo = inboxRepo;
        this.governor = governor;
        this.backupHistoryService = backupHistoryService;
        this.taskQueueRepo = taskQueueRepo;
        this.overrideRepo = overrideRepo;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public RadarSnapshot buildSnapshot() {
        Instant now = clock.instant();
        Instant horizon48h = now.plus(Duration.ofHours(48));
        List<RadarAlert> alerts = new ArrayList<>();

        collectInboxAlerts(now, horizon48h, alerts);
        collectCatchUpBriefingAlerts(alerts);
        collectQuotaAlerts(alerts);
        collectBackupAlerts(now, alerts);

        boolean pcOnline = governor.isLocalNodeOnline();
        List<ResourceQuotaGovernor.NodeStatusSummary> nodes = governor.summarizeNodes();
        String pcState = nodes.stream()
                .filter(ResourceQuotaGovernor.NodeStatusSummary::online)
                .map(ResourceQuotaGovernor.NodeStatusSummary::state)
                .findFirst()
                .orElse(nodes.isEmpty() ? "OFFLINE" : nodes.getFirst().state());

        collectWorkerQueueAlerts(pcOnline, pcState, alerts);
        collectOverrideAlerts(alerts);

        alerts.sort(Comparator
                .comparingInt((RadarAlert a) -> severityWeight(a.severity()))
                .thenComparing(a -> a.dueAt() != null ? a.dueAt() : Instant.MAX));

        List<RadarAlert> bounded = alerts.size() > 20 ? List.copyOf(alerts.subList(0, 20)) : List.copyOf(alerts);
        int criticalCount = (int) bounded.stream().filter(a -> SEVERITY_CRITICAL.equals(a.severity())).count();
        int highCount = (int) bounded.stream().filter(a -> SEVERITY_HIGH.equals(a.severity())).count();
        int warningCount = (int) bounded.stream().filter(a -> SEVERITY_WARNING.equals(a.severity())).count();

        return new RadarSnapshot(
                now,
                criticalCount,
                highCount,
                warningCount,
                pcOnline,
                pcState,
                bounded
        );
    }

    private void collectInboxAlerts(Instant now, Instant horizon48h, List<RadarAlert> alerts) {
        List<DailyEventInbox> pending = inboxRepo.findBySourceNotInAndAcknowledgedFalseOrderByIdDesc(
                BriefingService.BRIEFING_SOURCES
        );
        for (DailyEventInbox item : pending) {
            Instant due = item.getDueDate();
            if (due != null && due.isBefore(now)) {
                alerts.add(new RadarAlert(
                        "inbox-overdue-" + item.getId(),
                        "INBOX",
                        SEVERITY_CRITICAL,
                        "Prazo vencido: " + safeCategory(item),
                        truncate(item.getSummary(), 180),
                        "/inbox",
                        item.getId(),
                        due
                ));
            } else if (due != null && !due.isAfter(horizon48h)) {
                alerts.add(new RadarAlert(
                        "inbox-due48h-" + item.getId(),
                        "INBOX",
                        SEVERITY_HIGH,
                        "Vence em ate 48h: " + safeCategory(item),
                        truncate(item.getSummary(), 180),
                        "/inbox",
                        item.getId(),
                        due
                ));
            } else if ("HIGH".equalsIgnoreCase(item.getPriority())) {
                alerts.add(new RadarAlert(
                        "inbox-high-" + item.getId(),
                        "INBOX",
                        SEVERITY_HIGH,
                        "Pendencia prioritaria: " + safeCategory(item),
                        truncate(item.getSummary(), 180),
                        "/inbox",
                        item.getId(),
                        due
                ));
            }
        }
    }

    private void collectCatchUpBriefingAlerts(List<RadarAlert> alerts) {
        List<DailyEventInbox> briefings = inboxRepo.findTop20BySourceInOrderByIdDesc(BriefingService.BRIEFING_SOURCES);
        for (DailyEventInbox item : briefings) {
            if (!item.isAcknowledged() && BriefingService.PRIORITY_CATCH_UP.equalsIgnoreCase(item.getPriority())) {
                alerts.add(new RadarAlert(
                        "briefing-catchup-" + item.getId(),
                        "BRIEFING",
                        SEVERITY_WARNING,
                        "Briefing em catch-up nao lido",
                        truncate(item.getSummary(), 160),
                        "/inbox",
                        item.getId(),
                        item.getDueDate()
                ));
            }
        }
    }

    private void collectQuotaAlerts(List<RadarAlert> alerts) {
        for (QuotaSummary q : governor.summarizeQuotas()) {
            if (q.status() == ProviderStatus.COOLDOWN) {
                alerts.add(new RadarAlert(
                        "quota-cooldown-" + q.providerName(),
                        "QUOTA",
                        SEVERITY_HIGH,
                        "Provider em COOLDOWN: " + q.providerName(),
                        "Circuit breaker ativo temporariamente (429 ou falha upstream).",
                        "/quotas",
                        null,
                        q.resetAt()
                ));
            } else if (q.burnRateAlert() || q.utilizationRatio() >= 0.80) {
                int pct = (int) Math.round(q.utilizationRatio() * 100.0);
                alerts.add(new RadarAlert(
                        "quota-burn-" + q.providerName(),
                        "QUOTA",
                        SEVERITY_WARNING,
                        "Burn-rate alto em " + q.providerName() + " (" + pct + "%)",
                        "Uso diario se aproximando do limite configurado no pool gratuito.",
                        "/quotas",
                        null,
                        q.resetAt()
                ));
            }
        }
    }

    private void collectBackupAlerts(Instant now, List<RadarAlert> alerts) {
        if (backupHistoryService == null) {
            return;
        }
        List<BackupHistory> recent = backupHistoryService.findRecent();
        if (recent.isEmpty()) {
            alerts.add(new RadarAlert(
                    "backup-missing",
                    "BACKUP",
                    SEVERITY_HIGH,
                    "Nenhum backup registrado",
                    "backup_history esta vazio; verifique a rotina pg_dump + Offsite.",
                    "/quotas",
                    null,
                    now
            ));
            return;
        }
        BackupHistory latest = recent.getFirst();
        String status = latest.getStatus() == null ? "" : latest.getStatus().trim().toUpperCase(Locale.ROOT);
        if ("FAILED".equals(status)) {
            alerts.add(new RadarAlert(
                    "backup-failed-" + latest.getId(),
                    "BACKUP",
                    SEVERITY_CRITICAL,
                    "Ultimo backup falhou (" + latest.getBackupDate() + ")",
                    truncate(latest.getDetails(), 180),
                    "/quotas",
                    latest.getId(),
                    latest.getCreatedAt()
            ));
        } else if ("LOCAL_ONLY".equals(status)) {
            alerts.add(new RadarAlert(
                    "backup-local-only-" + latest.getId(),
                    "BACKUP",
                    SEVERITY_WARNING,
                    "Backup apenas local (" + latest.getBackupDate() + ")",
                    "Copia local existe, mas envio offsite/validacao ainda pendente.",
                    "/quotas",
                    latest.getId(),
                    latest.getCreatedAt()
            ));
        } else if (latest.getCreatedAt() != null && latest.getCreatedAt().isBefore(now.minus(Duration.ofHours(36)))) {
            alerts.add(new RadarAlert(
                    "backup-stale-" + latest.getId(),
                    "BACKUP",
                    SEVERITY_WARNING,
                    "Backup defasado (> 36h)",
                    "Ultimo registro em " + latest.getBackupDate() + " (" + latest.getFileName() + ").",
                    "/quotas",
                    latest.getId(),
                    latest.getCreatedAt()
            ));
        }
    }

    private void collectWorkerQueueAlerts(boolean pcOnline, String pcState, List<RadarAlert> alerts) {
        if (taskQueueRepo == null) {
            return;
        }
        long pendingCount = taskQueueRepo.countByStatus(TaskStatus.PENDING);
        if (pendingCount > 0 && (!pcOnline || "GAMING".equalsIgnoreCase(pcState) || "ECO".equalsIgnoreCase(pcState))) {
            alerts.add(new RadarAlert(
                    "queue-blocked-" + pendingCount,
                    "WORKER",
                    SEVERITY_WARNING,
                    pendingCount + " tarefa(s) aguardando PC",
                    "Worker local em estado " + pcState + (pcOnline ? " (online)." : " (offline)."),
                    "/quotas",
                    null,
                    null
            ));
        }
        List<LocalTaskQueue> recent = taskQueueRepo.findTop20ByOrderByCreatedAtDescIdDesc();
        recent.stream()
                .filter(t -> t.getStatus() == TaskStatus.FAILED)
                .limit(3)
                .forEach(t -> alerts.add(new RadarAlert(
                        "task-failed-" + t.getId(),
                        "WORKER",
                        SEVERITY_WARNING,
                        "Tarefa local falhou: " + t.getTaskType(),
                        "Task #" + t.getId() + " terminou como FAILED na fila.",
                        "/quotas",
                        t.getId(),
                        t.getCreatedAt()
                )));
    }

    private void collectOverrideAlerts(List<RadarAlert> alerts) {
        if (overrideRepo == null) {
            return;
        }
        List<UserOverride> overrides = overrideRepo.findTop20ByOrderByCreatedAtDescIdDesc();
        overrides.stream()
                .filter(UserOverride::isFailedLater)
                .limit(2)
                .forEach(o -> alerts.add(new RadarAlert(
                        "override-failed-" + o.getId(),
                        "OVERRIDE",
                        SEVERITY_WARNING,
                        "Override anterior falhou depois: " + truncate(o.getTopic(), 60),
                        "Escolha anterior: " + truncate(o.getUserChoice(), 140),
                        "/profile",
                        o.getId(),
                        o.getCreatedAt()
                )));
    }

    private static int severityWeight(String severity) {
        return switch (severity) {
            case SEVERITY_CRITICAL -> 0;
            case SEVERITY_HIGH -> 1;
            default -> 2;
        };
    }

    private static String safeCategory(DailyEventInbox item) {
        return item.getCategory() == null || item.getCategory().isBlank() ? item.getSource() : item.getCategory();
    }

    private static String truncate(String text, int maxLen) {
        if (text == null || text.isBlank()) {
            return "";
        }
        String single = text.replaceAll("[\\r\\n]+", " ").trim();
        return single.length() <= maxLen ? single : single.substring(0, maxLen) + "...";
    }
}
