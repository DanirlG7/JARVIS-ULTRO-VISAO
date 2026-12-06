package com.danirlg7.core.scheduler;

import com.danirlg7.core.finops.CircuitBreakerOpenException;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.finops.ProviderStatus;
import com.danirlg7.core.finops.ProviderTier;
import com.danirlg7.core.finops.QuotaSummary;
import com.danirlg7.core.finops.ResourceQuotaGovernor;
import com.danirlg7.core.integrations.telegram.TelegramNotificationService;
import com.danirlg7.core.node.NodeHeartbeat;
import com.danirlg7.core.node.NodeHeartbeatRepository;
import com.danirlg7.core.orchestrator.AiExecutionService;
import com.danirlg7.core.orchestrator.UserOverride;
import com.danirlg7.core.orchestrator.UserOverrideRepository;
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
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Gera e persiste briefings matinais (06:30) e fechamentos noturnos (22:30)
 * no fuso America/Cuiaba, com logica de catch-up (ADR-008) e protecao de dados
 * sensiveis contra envio a provedores FREE_POOL (ADR-011).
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
    private static final Pattern SAFE_CATEGORY_KEY = Pattern.compile("^[A-Z0-9_-]{1,20}$");

    public enum ReportKind {
        MORNING(MORNING_SOURCE, "MORNING:", Persona.JARVIS, "Briefing Matinal (06:30)"),
        CLOSING(CLOSING_SOURCE, "CLOSING:", Persona.ULTRON, "Fechamento Noturno (22:30)");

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

    public BriefingService(
            DailyEventInboxRepository inboxRepo,
            ResourceQuotaGovernor governor,
            NodeHeartbeatRepository heartbeatRepo,
            UserOverrideRepository overrideRepo,
            AiExecutionService executionService,
            Clock clock
    ) {
        this(inboxRepo, governor, heartbeatRepo, overrideRepo, executionService, clock, null);
    }

    @Autowired
    public BriefingService(
            DailyEventInboxRepository inboxRepo,
            ResourceQuotaGovernor governor,
            NodeHeartbeatRepository heartbeatRepo,
            UserOverrideRepository overrideRepo,
            AiExecutionService executionService,
            Clock clock,
            TelegramNotificationService telegramNotifier
    ) {
        this.inboxRepo = inboxRepo;
        this.governor = governor;
        this.heartbeatRepo = heartbeatRepo;
        this.overrideRepo = overrideRepo;
        this.executionService = executionService;
        this.clock = clock;
        this.telegramNotifier = telegramNotifier;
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

        List<DailyEventInbox> pendingInbox = inboxRepo.findBySourceNotInAndAcknowledgedFalseOrderByIdDesc(BRIEFING_SOURCES);
        List<QuotaSummary> quotas = governor.summarizeQuotas();
        List<NodeHeartbeat> nodes = heartbeatRepo.findAll();
        boolean localOnline = governor.isLocalNodeOnline();
        List<UserOverride> overrides = overrideRepo.findTop5ByOrderByCreatedAtDesc();

        String safeAiPrompt = buildSafePrompt(kind, nowCuiaba, catchUp, pendingInbox, quotas, nodes, localOnline, overrides);
        String narrative = invokeAiWithFallback(kind, force, safeAiPrompt, nowCuiaba, pendingInbox, quotas, nodes, localOnline, overrides);
        String fullSummary = composeFinalSummary(kind, nowCuiaba, catchUp, narrative, pendingInbox);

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
            return view;
        } catch (DataIntegrityViolationException ex) {
            // Garantia adicional caso indice unico parcial no banco barre corrida concorrente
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
            List<DailyEventInbox> pendingInbox,
            List<QuotaSummary> quotas,
            List<NodeHeartbeat> nodes,
            boolean localOnline,
            List<UserOverride> overrides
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
            return buildDeterministicFallback(kind, nowCuiaba, pendingInbox, quotas, nodes, localOnline, overrides);
        } catch (RuntimeException ex) {
            log.warn("Briefing {} caiu em modo deterministico por indisponibilidade de IA: {}",
                    kind.name(), ex.getClass().getSimpleName());
            return buildDeterministicFallback(kind, nowCuiaba, pendingInbox, quotas, nodes, localOnline, overrides);
        }
    }

    private static String buildSafePrompt(
            ReportKind kind,
            ZonedDateTime nowCuiaba,
            boolean catchUp,
            List<DailyEventInbox> pendingInbox,
            List<QuotaSummary> quotas,
            List<NodeHeartbeat> nodes,
            boolean localOnline,
            List<UserOverride> overrides
    ) {
        // ADR-011 ponto 5: envia apenas contagens e estados operacionais agregados ao FREE_POOL (nunca textos crus da inbox).
        Map<String, Long> byCategory = pendingInbox.stream()
                .collect(Collectors.groupingBy(
                        item -> sanitizeCategoryForPrompt(item.getCategory()),
                        Collectors.counting()
                ));
        long highPriorityCount = pendingInbox.stream()
                .filter(item -> "HIGH".equalsIgnoreCase(item.getPriority()))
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

        long failedOverrides = overrides.stream().filter(UserOverride::isFailedLater).count();

        String statusJanela = catchUp ? "ATRASADO (catch-up apos queda/desligamento do PC)" : "NO HORARIO";
        if (kind == ReportKind.MORNING) {
            return String.format(
                    "Gere o Briefing Matinal das 06:30 (Cuiaba: %s %s, status=%s) em no maximo 6 linhas objetivas. "
                            + "Resumo operacional: pendencias abertas=%d (alta prioridade=%d, categorias=%s); "
                            + "no local online=%s (%s); uso FREE_POOL hoje=%d reqs (alertas 80%%=%d, cooldown=%d). "
                            + "Foque em rotina, seguranca operacional e prioridades do dia.",
                    nowCuiaba.format(DATE_BR),
                    nowCuiaba.format(TIME_BR),
                    statusJanela,
                    pendingInbox.size(),
                    highPriorityCount,
                    byCategory.isEmpty() ? "nenhuma" : byCategory,
                    localOnline,
                    nodeSummary,
                    totalRequestsUsed,
                    burnAlerts,
                    cooldownCount
            );
        }

        return String.format(
                "Gere o Fechamento Noturno das 22:30 (Cuiaba: %s %s, status=%s) em no maximo 6 linhas objetivas. "
                        + "Auditoria do dia: pendencias ainda abertas=%d (alta prioridade=%d); "
                        + "uso FREE_POOL hoje=%d reqs (alertas 80%%=%d, cooldown=%d); "
                        + "no local online=%s (%s); user_overrides recentes=%d (falharam depois=%d). "
                        + "Avalie FinOps, desperdicios e preparo para amanha.",
                nowCuiaba.format(DATE_BR),
                nowCuiaba.format(TIME_BR),
                statusJanela,
                pendingInbox.size(),
                highPriorityCount,
                totalRequestsUsed,
                burnAlerts,
                cooldownCount,
                localOnline,
                nodeSummary,
                overrides.size(),
                failedOverrides
        );
    }

    private static String buildDeterministicFallback(
            ReportKind kind,
            ZonedDateTime nowCuiaba,
            List<DailyEventInbox> pendingInbox,
            List<QuotaSummary> quotas,
            List<NodeHeartbeat> nodes,
            boolean localOnline,
            List<UserOverride> overrides
    ) {
        int freePoolReqs = quotas.stream()
                .filter(q -> q.tier() == ProviderTier.FREE_POOL)
                .mapToInt(q -> q.requestsUsedToday() == null ? 0 : q.requestsUsedToday())
                .sum();
        long alerts = quotas.stream().filter(QuotaSummary::burnRateAlert).count();
        String pcState = nodes.isEmpty()
                ? "OFFLINE"
                : nodes.stream().map(n -> n.getNodeName() + ":" + n.getState()).collect(Collectors.joining(", "));

        if (kind == ReportKind.MORNING) {
            return String.format(
                    "[MODO DETERMINISTICO - IA INDISPONIVEL]%n"
                            + "Bom dia, Daniel (%s %s Cuiaba).%n"
                            + "- Pendencias abertas na inbox: %d%n"
                            + "- No local: %s (%s)%n"
                            + "- Cotas FREE_POOL usadas hoje: %d req(s) | Alertas 80%%: %d",
                    nowCuiaba.format(DATE_BR),
                    nowCuiaba.format(TIME_BR),
                    pendingInbox.size(),
                    localOnline ? "ONLINE" : "OFFLINE",
                    pcState,
                    freePoolReqs,
                    alerts
            );
        }

        long failedOverrides = overrides.stream().filter(UserOverride::isFailedLater).count();
        return String.format(
                "[MODO DETERMINISTICO - IA INDISPONIVEL]%n"
                        + "Fechamento diario (%s %s Cuiaba).%n"
                        + "- Pendencias restantes na inbox: %d%n"
                        + "- FinOps FREE_POOL hoje: %d req(s) | Alertas 80%%: %d%n"
                        + "- Overrides recentes: %d (falhas posteriores: %d) | PC: %s",
                nowCuiaba.format(DATE_BR),
                nowCuiaba.format(TIME_BR),
                pendingInbox.size(),
                freePoolReqs,
                alerts,
                overrides.size(),
                failedOverrides,
                pcState
        );
    }

    private static String composeFinalSummary(
            ReportKind kind,
            ZonedDateTime nowCuiaba,
            boolean catchUp,
            String narrative,
            List<DailyEventInbox> pendingInbox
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

        if (!pendingInbox.isEmpty()) {
            sb.append("\n\nItens pendentes na Inbox (").append(pendingInbox.size()).append("):");
            int limit = Math.min(8, pendingInbox.size());
            for (int i = 0; i < limit; i++) {
                DailyEventInbox item = pendingInbox.get(i);
                sb.append("\n- [")
                        .append(item.getCategory())
                        .append(" | ")
                        .append(item.getPriority())
                        .append("] ")
                        .append(item.getSummary());
            }
            if (pendingInbox.size() > limit) {
                sb.append("\n- ... e mais ").append(pendingInbox.size() - limit).append(" item(ns).");
            }
        }
        return sb.toString();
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
