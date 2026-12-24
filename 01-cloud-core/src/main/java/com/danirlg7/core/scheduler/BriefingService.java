package com.danirlg7.core.scheduler;

import com.danirlg7.core.finops.CircuitBreakerOpenException;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.finops.ProviderStatus;
import com.danirlg7.core.finops.ProviderTier;
import com.danirlg7.core.finops.QuotaSummary;
import com.danirlg7.core.finops.ResourceQuotaGovernor;
import com.danirlg7.core.integrations.obsidian.ObsidianBridgeService;
import com.danirlg7.core.integrations.telegram.TelegramNotificationService;
import com.danirlg7.core.node.NodeHeartbeat;
import com.danirlg7.core.node.NodeHeartbeatRepository;
import com.danirlg7.core.orchestrator.AiExecutionService;
import com.danirlg7.core.orchestrator.UserOverride;
import com.danirlg7.core.orchestrator.UserOverrideRepository;
import com.danirlg7.core.persona.PersonaContextBuilder;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Gera e persiste briefings matinais (06:30) e fechamentos noturnos (22:30)
 * no fuso America/Cuiaba, combinando rotina fixa, prazos/faturas proximos da inbox,
 * status do PC/worker, cotas, overrides e historico de backups sem corte artificial de 6 linhas.
 */
@Service
public class BriefingService {

    public static final ZoneId CUIABA_ZONE = ZoneId.of("America/Cuiaba");
    public static final LocalTime MORNING_TIME = LocalTime.of(6, 30);
    public static final LocalTime EVENING_TIME = LocalTime.of(22, 30);
    public static final Duration CATCH_UP_GRACE = Duration.ofMinutes(5);

    public static final String MORNING_SOURCE = "BRIEFING_JOB";
    public static final String CLOSING_SOURCE = "CLOSING_JOB";
    public static final Set<String> BRIEFING_SOURCES = Set.of(MORNING_SOURCE, CLOSING_SOURCE);

    public static final String PRIORITY_NORMAL = "NORMAL";
    public static final String PRIORITY_CATCH_UP = "CATCH_UP";

    private static final Logger log = LoggerFactory.getLogger(BriefingService.class);
    private static final DateTimeFormatter DATE_BR = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter TIME_BR = DateTimeFormatter.ofPattern("HH:mm");
    private static final DateTimeFormatter DATETIME_BR = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");
    private static final Pattern SAFE_CATEGORY_KEY = Pattern.compile("^[A-Z0-9_-]{1,20}$");

    public enum ReportKind {
        MORNING(MORNING_SOURCE, "MORNING:", Persona.JARVIS, "Briefing Matinal (06:30)"),
        // Prompt anterior de auditoria FinOps do U.L.T.R.O.N. preservado em UltronAgentBoundary.buildNightlyFinOpsAuditPrompt.
        CLOSING(CLOSING_SOURCE, "CLOSING:", Persona.JARVIS, "Fechamento Noturno (22:30)");

        final String source;
        final String categoryPrefix;
        final Persona persona;
        final String label;

        ReportKind(String source, String categoryPrefix, Persona persona, String label) {
            this.source = source;
            this.categoryPrefix = categoryPrefix;
            this.persona = persona;
            this.label = label;
        }

        public String categoryFor(LocalDate date) {
            return categoryPrefix + date;
        }
    }

    public record BriefingView(
            Long id,
            String type,
            String briefingDate,
            boolean catchUp,
            String summary,
            Instant generatedAt,
            boolean acknowledged
    ) {
    }

    private final DailyEventInboxRepository inboxRepo;
    private final ResourceQuotaGovernor governor;
    private final NodeHeartbeatRepository heartbeatRepo;
    private final UserOverrideRepository overrideRepo;
    private final AiExecutionService executionService;
    private final Clock clock;
    private final TelegramNotificationService telegramNotifier;
    private final DailyRoutineService routineService;
    private final BackupHistoryService backupHistoryService;
    private final ObsidianBridgeService obsidianBridgeService;

    public BriefingService(
            DailyEventInboxRepository inboxRepo,
            ResourceQuotaGovernor governor,
            NodeHeartbeatRepository heartbeatRepo,
            UserOverrideRepository overrideRepo,
            AiExecutionService executionService,
            Clock clock
    ) {
        this(inboxRepo, governor, heartbeatRepo, overrideRepo, executionService, clock, null, null, null);
    }

    public BriefingService(
            DailyEventInboxRepository inboxRepo,
            ResourceQuotaGovernor governor,
            NodeHeartbeatRepository heartbeatRepo,
            UserOverrideRepository overrideRepo,
            AiExecutionService executionService,
            Clock clock,
            TelegramNotificationService telegramNotifier
    ) {
        this(inboxRepo, governor, heartbeatRepo, overrideRepo, executionService, clock, telegramNotifier, null, null);
    }

    public BriefingService(
            DailyEventInboxRepository inboxRepo,
            ResourceQuotaGovernor governor,
            NodeHeartbeatRepository heartbeatRepo,
            UserOverrideRepository overrideRepo,
            AiExecutionService executionService,
            Clock clock,
            TelegramNotificationService telegramNotifier,
            DailyRoutineService routineService,
            BackupHistoryService backupHistoryService
    ) {
        this(inboxRepo, governor, heartbeatRepo, overrideRepo, executionService, clock,
                telegramNotifier, routineService, backupHistoryService, null);
    }

    @Autowired
    public BriefingService(
            DailyEventInboxRepository inboxRepo,
            ResourceQuotaGovernor governor,
            NodeHeartbeatRepository heartbeatRepo,
            UserOverrideRepository overrideRepo,
            AiExecutionService executionService,
            Clock clock,
            TelegramNotificationService telegramNotifier,
            DailyRoutineService routineService,
            BackupHistoryService backupHistoryService,
            ObsidianBridgeService obsidianBridgeService
    ) {
        this.inboxRepo = inboxRepo;
        this.governor = governor;
        this.heartbeatRepo = heartbeatRepo;
        this.overrideRepo = overrideRepo;
        this.executionService = executionService;
        this.clock = clock;
        this.telegramNotifier = telegramNotifier;
        this.routineService = routineService;
        this.backupHistoryService = backupHistoryService;
        this.obsidianBridgeService = obsidianBridgeService;
    }

    public synchronized BriefingView generateMorningBriefing(boolean catchUp, boolean force) {
        return generateReport(ReportKind.MORNING, catchUp, force, true);
    }

    public synchronized BriefingView generateMorningBriefing(boolean catchUp, boolean force, boolean notifyTelegram) {
        return generateReport(ReportKind.MORNING, catchUp, force, notifyTelegram);
    }

    public synchronized BriefingView generateEveningClosing(boolean catchUp, boolean force) {
        return generateReport(ReportKind.CLOSING, catchUp, force, true);
    }

    public synchronized BriefingView generateEveningClosing(boolean catchUp, boolean force, boolean notifyTelegram) {
        return generateReport(ReportKind.CLOSING, catchUp, force, notifyTelegram);
    }

    public synchronized void runCatchUpIfDue() {
        ZonedDateTime nowCuiaba = clock.instant().atZone(CUIABA_ZONE);
        LocalDate today = nowCuiaba.toLocalDate();
        LocalTime time = nowCuiaba.toLocalTime();

        if (!time.isBefore(MORNING_TIME)
                && !inboxRepo.existsBySourceAndCategory(MORNING_SOURCE, ReportKind.MORNING.categoryFor(today))) {
            boolean late = time.isAfter(MORNING_TIME.plus(CATCH_UP_GRACE));
            log.info("Executando {} matinal em America/Cuiaba (data={}, hora={})",
                    late ? "catch-up" : "briefing", today, time.format(TIME_BR));
            generateReport(ReportKind.MORNING, late, false, true);
        }

        if (!time.isBefore(EVENING_TIME)
                && !inboxRepo.existsBySourceAndCategory(CLOSING_SOURCE, ReportKind.CLOSING.categoryFor(today))) {
            boolean late = time.isAfter(EVENING_TIME.plus(CATCH_UP_GRACE));
            log.info("Executando {} noturno em America/Cuiaba (data={}, hora={})",
                    late ? "catch-up" : "fechamento", today, time.format(TIME_BR));
            generateReport(ReportKind.CLOSING, late, false, true);
        }
    }

    public List<BriefingView> listRecentBriefings() {
        return inboxRepo.findTop20BySourceInOrderByIdDesc(BRIEFING_SOURCES).stream()
                .map(BriefingService::toView)
                .toList();
    }

    public Optional<BriefingView> findLatestBriefing() {
        return listRecentBriefings().stream().findFirst();
    }

    public List<DailyEventInbox> listInboxItems() {
        return inboxRepo.findBySourceNotInOrderByAcknowledgedAscIdDesc(BRIEFING_SOURCES);
    }

    private BriefingView generateReport(ReportKind kind, boolean catchUp, boolean force, boolean notifyTelegram) {
        Instant now = clock.instant();
        ZonedDateTime nowCuiaba = now.atZone(CUIABA_ZONE);
        LocalDate today = nowCuiaba.toLocalDate();
        String category = kind.categoryFor(today);

        Optional<DailyEventInbox> existing = inboxRepo.findFirstBySourceAndCategoryOrderByIdDesc(kind.source, category);
        if (existing.isPresent() && !force) {
            return toView(existing.get());
        }

        List<DailyEventInbox> pendingInbox = sortPendingByUrgency(
                inboxRepo.findBySourceNotInAndAcknowledgedFalseOrderByIdDesc(BRIEFING_SOURCES)
        );
        List<DailyRoutine> todayRoutines = routineService != null ? routineService.listForDate(today) : List.of();
        List<BackupHistory> recentBackups = backupHistoryService != null ? backupHistoryService.findRecent() : List.of();
        List<QuotaSummary> quotas = governor.summarizeQuotas();
        List<NodeHeartbeat> nodes = heartbeatRepo.findAll();
        boolean localOnline = governor.isLocalNodeOnline();
        List<UserOverride> overrides = overrideRepo.findTop5ByOrderByCreatedAtDesc();

        String safeAiPrompt = buildSafePrompt(
                kind, nowCuiaba, catchUp, todayRoutines, pendingInbox, quotas, nodes, localOnline, overrides, recentBackups
        );
        String narrative = invokeAiWithFallback(
                kind, force, safeAiPrompt, nowCuiaba, todayRoutines, pendingInbox, quotas, nodes, localOnline, overrides, recentBackups
        );
        String fullSummary = composeFinalSummary(kind, nowCuiaba, catchUp, narrative, todayRoutines, pendingInbox, recentBackups);

        String priority = catchUp ? PRIORITY_CATCH_UP : PRIORITY_NORMAL;
        DailyEventInbox entity = existing.orElseGet(() -> new DailyEventInbox(
                kind.source,
                category,
                fullSummary,
                now,
                priority,
                false
        ));
        entity.setSummary(fullSummary);
        entity.setDueDate(now);
        entity.setPriority(priority);
        entity.setAcknowledged(false);

        try {
            DailyEventInbox saved = inboxRepo.save(entity);
            BriefingView view = toView(saved);
            if (notifyTelegram && telegramNotifier != null) {
                telegramNotifier.notifyBriefing(view);
            }
            if (obsidianBridgeService != null) {
                obsidianBridgeService.mirrorBriefingNonBlocking(view);
            }
            return view;
        } catch (DataIntegrityViolationException ex) {
            return inboxRepo.findFirstBySourceAndCategoryOrderByIdDesc(kind.source, category)
                    .map(BriefingService::toView)
                    .orElseThrow(() -> ex);
        }
    }

    private String invokeAiWithFallback(
            ReportKind kind,
            boolean force,
            String safeAiPrompt,
            ZonedDateTime nowCuiaba,
            List<DailyRoutine> todayRoutines,
            List<DailyEventInbox> pendingInbox,
            List<QuotaSummary> quotas,
            List<NodeHeartbeat> nodes,
            boolean localOnline,
            List<UserOverride> overrides,
            List<BackupHistory> recentBackups
    ) {
        try {
            AiExecutionService.AskCommandResult result = executionService.ask(
                    kind.persona.name(),
                    safeAiPrompt,
                    "NORMAL",
                    false,
                    null
            );
            return result.reply();
        } catch (CircuitBreakerOpenException ex) {
            if (force) {
                throw ex;
            }
            log.warn("Briefing {} caiu em modo deterministico por circuit breaker aberto", kind.name());
            return buildDeterministicFallback(
                    kind, nowCuiaba, todayRoutines, pendingInbox, quotas, nodes, localOnline, overrides, recentBackups
            );
        } catch (RuntimeException ex) {
            log.warn("Briefing {} caiu em modo deterministico por indisponibilidade de IA: {}",
                    kind.name(), ex.getClass().getSimpleName());
            return buildDeterministicFallback(
                    kind, nowCuiaba, todayRoutines, pendingInbox, quotas, nodes, localOnline, overrides, recentBackups
            );
        }
    }

    private static String buildSafePrompt(
            ReportKind kind,
            ZonedDateTime nowCuiaba,
            boolean catchUp,
            List<DailyRoutine> todayRoutines,
            List<DailyEventInbox> pendingInbox,
            List<QuotaSummary> quotas,
            List<NodeHeartbeat> nodes,
            boolean localOnline,
            List<UserOverride> overrides,
            List<BackupHistory> recentBackups
    ) {
        // ADR-011 ponto 5: envia apenas contagens, rotinas sem notas sensiveis e estados agregados ao FREE_POOL.
        Map<String, Long> byCategory = pendingInbox.stream()
                .collect(Collectors.groupingBy(
                        item -> sanitizeCategoryForPrompt(item.getCategory()),
                        Collectors.counting()
                ));
        long highPriorityCount = pendingInbox.stream()
                .filter(item -> "HIGH".equalsIgnoreCase(item.getPriority()))
                .count();
        Instant dueCutoff = nowCuiaba.toInstant().plus(48, ChronoUnit.HOURS);
        long dueSoonCount = pendingInbox.stream()
                .filter(item -> item.getDueDate() != null && !item.getDueDate().isAfter(dueCutoff))
                .count();

        int totalRequestsUsed = quotas.stream()
                .filter(q -> q.tier() == ProviderTier.FREE_POOL)
                .mapToInt(q -> q.requestsUsedToday() == null ? 0 : q.requestsUsedToday())
                .sum();
        long burnAlerts = quotas.stream().filter(QuotaSummary::burnRateAlert).count();
        long cooldownCount = quotas.stream().filter(q -> q.status() == ProviderStatus.COOLDOWN).count();

        String nodeSummary = nodes.isEmpty()
                ? "nenhum heartbeat registrado"
                : nodes.stream()
                .map(n -> n.getNodeName() + "=" + n.getState())
                .collect(Collectors.joining(", "));

        String routinesSummary = todayRoutines.isEmpty()
                ? "nenhuma rotina cadastrada"
                : todayRoutines.stream()
                .map(r -> (r.getTargetTime() != null ? r.getTargetTime() : "DIA_TODO")
                        + " [" + sanitizeCategoryForPrompt(r.getCategory()) + "] "
                        + PersonaContextBuilder.sanitizeInline(r.getTitle(), 100))
                .collect(Collectors.joining("; "));

        String backupSummary = recentBackups.isEmpty()
                ? "nenhum backup registrado no nucleo"
                : String.format(
                        "%s (%s, rclone=%s, restore=%s)",
                        recentBackups.getFirst().getBackupDate(),
                        recentBackups.getFirst().getStatus(),
                        recentBackups.getFirst().isRemoteSynced(),
                        recentBackups.getFirst().isVerifiedRestore()
                );

        long failedOverrides = overrides.stream().filter(UserOverride::isFailedLater).count();

        String statusJanela = catchUp ? "ATRASADO (catch-up apos queda/desligamento do PC)" : "NO HORARIO";
        if (kind == ReportKind.MORNING) {
            return String.format(
                    "Gere o Briefing Matinal completo das 06:30 (Cuiaba: %s %s, status=%s), estruturado por topicos sem corte artificial de linhas. "
                            + "Dados operacionais: rotina de hoje=%s; pendencias abertas=%d (alta prioridade=%d, prazos/faturas ate 48h=%d, categorias=%s); "
                            + "no local online=%s (%s); ultimo backup=%s; uso FREE_POOL hoje=%d reqs (alertas 80%%=%d, cooldown=%d); overrides recentes=%d (falhas=%d). "
                            + "Entregue orientacao pratica de rotina, prazos, seguranca operacional e contingencias.",
                    nowCuiaba.format(DATE_BR),
                    nowCuiaba.format(TIME_BR),
                    statusJanela,
                    routinesSummary,
                    pendingInbox.size(),
                    highPriorityCount,
                    dueSoonCount,
                    byCategory.isEmpty() ? "nenhuma" : byCategory,
                    localOnline,
                    nodeSummary,
                    backupSummary,
                    totalRequestsUsed,
                    burnAlerts,
                    cooldownCount,
                    overrides.size(),
                    failedOverrides
            );
        }

        return String.format(
                "Gere o Fechamento Noturno executivo das 22:30 (Cuiaba: %s %s, status=%s), no formato: feito; ficou; amanha; o que ja da para preparar (omita secoes vazias). "
                        + "Dados operacionais (somente contagens/estados): rotina programada=%s; pendencias ainda abertas=%d (alta prioridade=%d, prazos ate 48h=%d, categorias=%s); "
                        + "no local online=%s (%s); ultimo backup=%s; uso FREE_POOL hoje=%d reqs (alertas 80%%=%d, cooldown=%d); overrides recentes=%d (falharam depois=%d). "
                        + "Entregue o fechamento pratico sem expor dados sensiveis.",
                nowCuiaba.format(DATE_BR),
                nowCuiaba.format(TIME_BR),
                statusJanela,
                routinesSummary,
                pendingInbox.size(),
                highPriorityCount,
                dueSoonCount,
                byCategory.isEmpty() ? "nenhuma" : byCategory,
                localOnline,
                nodeSummary,
                backupSummary,
                totalRequestsUsed,
                burnAlerts,
                cooldownCount,
                overrides.size(),
                failedOverrides
        );
    }

    private static String buildDeterministicFallback(
            ReportKind kind,
            ZonedDateTime nowCuiaba,
            List<DailyRoutine> todayRoutines,
            List<DailyEventInbox> pendingInbox,
            List<QuotaSummary> quotas,
            List<NodeHeartbeat> nodes,
            boolean localOnline,
            List<UserOverride> overrides,
            List<BackupHistory> recentBackups
    ) {
        int freePoolReqs = quotas.stream()
                .filter(q -> q.tier() == ProviderTier.FREE_POOL)
                .mapToInt(q -> q.requestsUsedToday() == null ? 0 : q.requestsUsedToday())
                .sum();
        long alerts = quotas.stream().filter(QuotaSummary::burnRateAlert).count();
        String pcState = nodes.isEmpty()
                ? "OFFLINE"
                : nodes.stream().map(n -> n.getNodeName() + ":" + n.getState()).collect(Collectors.joining(", "));
        String backupStatus = recentBackups.isEmpty()
                ? "sem registro no nucleo"
                : recentBackups.getFirst().getBackupDate() + " (" + recentBackups.getFirst().getStatus() + ")";

        if (kind == ReportKind.MORNING) {
            return String.format(
                    "[MODO DETERMINISTICO - IA INDISPONIVEL]%n"
                            + "Bom dia, Daniel (%s %s Cuiaba).%n"
                            + "- Rotinas programadas hoje: %d%n"
                            + "- Pendencias abertas na inbox: %d%n"
                            + "- No local: %s (%s) | Ultimo backup: %s%n"
                            + "- Cotas FREE_POOL usadas hoje: %d req(s) | Alertas 80%%: %d",
                    nowCuiaba.format(DATE_BR),
                    nowCuiaba.format(TIME_BR),
                    todayRoutines.size(),
                    pendingInbox.size(),
                    localOnline ? "ONLINE" : "OFFLINE",
                    pcState,
                    backupStatus,
                    freePoolReqs,
                    alerts
            );
        }

        long failedOverrides = overrides.stream().filter(UserOverride::isFailedLater).count();
        return String.format(
                "[MODO DETERMINISTICO - IA INDISPONIVEL]%n"
                        + "Fechamento diario (%s %s Cuiaba).%n"
                        + "- Rotinas do dia: %d | Pendencias restantes na inbox: %d%n"
                        + "- FinOps FREE_POOL hoje: %d req(s) | Alertas 80%%: %d%n"
                        + "- Overrides recentes: %d (falhas posteriores: %d) | PC: %s | Backup: %s",
                nowCuiaba.format(DATE_BR),
                nowCuiaba.format(TIME_BR),
                todayRoutines.size(),
                pendingInbox.size(),
                freePoolReqs,
                alerts,
                overrides.size(),
                failedOverrides,
                pcState,
                backupStatus
        );
    }

    private static String composeFinalSummary(
            ReportKind kind,
            ZonedDateTime nowCuiaba,
            boolean catchUp,
            String narrative,
            List<DailyRoutine> todayRoutines,
            List<DailyEventInbox> pendingInbox,
            List<BackupHistory> recentBackups
    ) {
        StringBuilder sb = new StringBuilder();
        sb.append(kind.label)
                .append(" — ")
                .append(nowCuiaba.format(DATE_BR))
                .append(" ")
                .append(nowCuiaba.format(TIME_BR))
                .append(" (America/Cuiaba)");
        if (catchUp) {
            sb.append(" [BRIEFING ATRASADO / CATCH-UP]");
        }
        sb.append("\n\n").append(narrative == null ? "" : narrative.trim());

        if (!todayRoutines.isEmpty()) {
            sb.append("\n\nRotina fixa de hoje (").append(todayRoutines.size()).append("):");
            for (DailyRoutine routine : todayRoutines) {
                sb.append("\n- [")
                        .append(routine.getTargetTime() != null ? routine.getTargetTime() : "DIA TODO")
                        .append(" | ")
                        .append(routine.getCategory())
                        .append(" | ")
                        .append(routine.getPriority())
                        .append("] ")
                        .append(routine.getTitle());
            }
        }

        sb.append("\n\nHistorico de Backups:");
        if (recentBackups.isEmpty()) {
            sb.append("\n- Nenhum backup reportado no historico do nucleo ainda.");
        } else {
            int limit = Math.min(3, recentBackups.size());
            for (int i = 0; i < limit; i++) {
                BackupHistory b = recentBackups.get(i);
                sb.append("\n- [")
                        .append(b.getBackupDate())
                        .append(" | ")
                        .append(b.getStatus())
                        .append("] ")
                        .append(b.getFileName())
                        .append(" (")
                        .append(b.getSizeBytes())
                        .append(" bytes, rclone=")
                        .append(b.isRemoteSynced() ? "OK" : "LOCAL")
                        .append(b.isVerifiedRestore() ? ", restore=VERIFICADO" : "")
                        .append(")");
            }
        }

        if (!pendingInbox.isEmpty()) {
            sb.append("\n\nItens pendentes na Inbox (").append(pendingInbox.size()).append("):");
            int limit = Math.min(25, pendingInbox.size());
            for (int i = 0; i < limit; i++) {
                DailyEventInbox item = pendingInbox.get(i);
                sb.append("\n- [")
                        .append(item.getCategory())
                        .append(" | ")
                        .append(item.getPriority());
                if (item.getDueDate() != null) {
                    sb.append(" | vence ")
                            .append(item.getDueDate().atZone(CUIABA_ZONE).format(DATETIME_BR));
                }
                sb.append("] ").append(item.getSummary());
            }
            if (pendingInbox.size() > limit) {
                sb.append("\n- ... e mais ").append(pendingInbox.size() - limit).append(" item(ns).");
            }
        }
        return sb.toString();
    }

    private static List<DailyEventInbox> sortPendingByUrgency(List<DailyEventInbox> pending) {
        if (pending == null || pending.isEmpty()) {
            return List.of();
        }
        return pending.stream()
                .sorted(Comparator
                        .comparing((DailyEventInbox item) -> item.getDueDate() == null ? Instant.MAX : item.getDueDate())
                        .thenComparingInt(item -> "HIGH".equalsIgnoreCase(item.getPriority()) ? 0
                                : ("NORMAL".equalsIgnoreCase(item.getPriority()) ? 1 : 2))
                        .thenComparing(DailyEventInbox::getId, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    private static String sanitizeCategoryForPrompt(String rawCategory) {
        if (rawCategory == null) {
            return "GERAL";
        }
        String normalized = rawCategory.trim().toUpperCase(Locale.ROOT);
        return SAFE_CATEGORY_KEY.matcher(normalized).matches() ? normalized : "OUTROS";
    }

    public static BriefingView toView(DailyEventInbox item) {
        String type = CLOSING_SOURCE.equals(item.getSource()) ? "CLOSING" : "MORNING";
        String category = item.getCategory() == null ? "" : item.getCategory();
        String briefingDate = category.contains(":")
                ? category.substring(category.indexOf(':') + 1)
                : "";
        boolean catchUp = PRIORITY_CATCH_UP.equalsIgnoreCase(item.getPriority());
        return new BriefingView(
                item.getId(),
                type,
                briefingDate,
                catchUp,
                item.getSummary(),
                item.getDueDate(),
                item.isAcknowledged()
        );
    }

    public static String normalizeInboxPriority(String rawPriority) {
        if (rawPriority == null || rawPriority.isBlank()) {
            return "NORMAL";
        }
        String normalized = rawPriority.trim().toUpperCase(Locale.ROOT);
        if (!Set.of("LOW", "NORMAL", "HIGH").contains(normalized)) {
            throw new IllegalArgumentException("Prioridade invalida: use LOW, NORMAL ou HIGH");
        }
        return normalized;
    }
}
