package com.danirlg7.core.finops;

import com.danirlg7.core.node.NodeHeartbeat;
import com.danirlg7.core.node.NodeHeartbeatRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayDeque;
import java.util.Comparator;
import java.util.Deque;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalDouble;
import java.util.Set;

/**
 * Governador de cotas e roteamento FinOps (ADR-011 e Template 11.6).
 * - Circuit breaker em memoria: maximo 30 chamadas em 10 minutos.
 * - Trata daily_token_limit = NULL explicitamente como "nao informado" (nunca ilimitado em FREE_POOL).
 * - Calcula alerta de 80% pelo limite mais restritivo entre tokens (TPD) e requisicoes (RPD).
 * - Valida TPM antes de enviar e bloqueia envio de dados sensiveis para FREE_POOL/PAID.
 */
@Service
public class ResourceQuotaGovernor {

    public static final String MANUAL_HANDOFF_PROVIDER = "manual-handoff";
    static final int MAX_CALLS_IN_WINDOW = 30;
    static final Duration CIRCUIT_BREAKER_WINDOW = Duration.ofMinutes(10);
    static final Duration HEARTBEAT_TTL = Duration.ofSeconds(90);
    static final double BURN_RATE_ALERT_THRESHOLD = 0.80;

    private static final Logger log = LoggerFactory.getLogger(ResourceQuotaGovernor.class);
    private static final Set<String> LOCAL_ELIGIBLE_STATES = Set.of("IDLE", "WORK", "ACTIVE");
    private static final Set<String> PREFERRED_FLASH_LITE_PREFIXES = Set.of(
            "google:gemini-3.5-flash-lite",
            "google:gemini-3.1-flash-lite"
    );

    public record ProviderQuotaAssessment(
            AiProviderPool provider,
            boolean eligible,
            String reason,
            double maxUtilizationRatio,
            boolean burnRateAlert,
            Integer remainingRequests,
            Long remainingTokens
    ) {
        static ProviderQuotaAssessment ineligible(AiProviderPool provider, String reason) {
            return new ProviderQuotaAssessment(provider, false, reason, 1.0, false, 0, 0L);
        }
    }

    private final AiProviderPoolRepository providerRepo;
    private final AiTokenLedgerRepository ledgerRepo;
    private final NodeHeartbeatRepository heartbeatRepo;
    private final Clock clock;

    private final Deque<Instant> recentCalls = new ArrayDeque<>();
    private final Map<String, Deque<Instant>> recentProviderCalls = new HashMap<>();

    public ResourceQuotaGovernor(
            AiProviderPoolRepository providerRepo,
            AiTokenLedgerRepository ledgerRepo,
            NodeHeartbeatRepository heartbeatRepo,
            Clock clock
    ) {
        this.providerRepo = providerRepo;
        this.ledgerRepo = ledgerRepo;
        this.heartbeatRepo = heartbeatRepo;
        this.clock = clock;
    }

    public synchronized void checkCircuitBreaker() {
        checkCircuitBreaker(1);
    }

    public synchronized void verifyCircuitBreakerHeadroom(int requiredCalls) {
        int callsNeeded = Math.max(1, requiredCalls);
        Instant now = clock.instant();
        Instant limit = now.minus(CIRCUIT_BREAKER_WINDOW);
        while (!recentCalls.isEmpty() && recentCalls.peekFirst().isBefore(limit)) {
            recentCalls.pollFirst();
        }
        if (recentCalls.size() + callsNeeded > MAX_CALLS_IN_WINDOW) {
            throw new CircuitBreakerOpenException("CIRCUIT_BREAKER_OPEN: mais de 30 chamadas em 10 min");
        }
    }

    public synchronized void checkCircuitBreaker(int requiredCalls) {
        int callsToReserve = Math.max(1, requiredCalls);
        Instant now = clock.instant();
        Instant limit = now.minus(CIRCUIT_BREAKER_WINDOW);
        while (!recentCalls.isEmpty() && recentCalls.peekFirst().isBefore(limit)) {
            recentCalls.pollFirst();
        }
        if (recentCalls.size() + callsToReserve > MAX_CALLS_IN_WINDOW) {
            throw new CircuitBreakerOpenException("CIRCUIT_BREAKER_OPEN: mais de 30 chamadas em 10 min");
        }
        for (int i = 0; i < callsToReserve; i++) {
            recentCalls.addLast(now);
        }
    }

    @Transactional
    public String selectProvider(String complexity, boolean localOnline) {
        return selectRouting(RoutingRequest.of(complexity, localOnline)).providerName();
    }

    @Transactional
    public RoutingDecision selectRouting(RoutingRequest request) {
        String normalizedComplexity = request.complexity() == null
                ? "NORMAL"
                : request.complexity().trim().toUpperCase(Locale.ROOT);
        int calls = "CRITICAL".equals(normalizedComplexity) ? 1 : Math.max(1, request.requiredCalls());
        checkCircuitBreaker(calls);
        Instant now = clock.instant();

        boolean localOnline = request.localOnlineOverride() != null
                ? request.localOnlineOverride()
                : isLocalNodeOnline(now);

        List<AiProviderPool> providers = providerRepo.findAll();
        for (AiProviderPool provider : providers) {
            resetIfDue(provider, now);
        }

        // ADR-011 ponto 5: dados sensiveis nunca podem ir para FREE_POOL ou PAID.
        if (request.sensitive()) {
            return selectLocalOnlyForSensitiveData(providers, request, localOnline, now);
        }

        if ("CRITICAL".equals(normalizedComplexity)) {
            return new RoutingDecision(
                    MANUAL_HANDOFF_PROVIDER,
                    null,
                    false,
                    "Tarefa critica: preparar dossie para manual handoff (Gemini/Antigravity)",
                    0.0,
                    null,
                    null
            );
        }

        List<ProviderQuotaAssessment> localCandidates = evaluateTier(
                providers, ProviderTier.LOCAL, request, now
        );
        List<ProviderQuotaAssessment> freePoolCandidates = evaluateTier(
                providers, ProviderTier.FREE_POOL, request, now
        );

        if ("LOW".equals(normalizedComplexity)) {
            if (localOnline && !localCandidates.isEmpty()) {
                return acceptDecision(localCandidates.getFirst(), null, calls, now);
            }
            return chooseBestFreePoolOrFail(freePoolCandidates, false, calls, now);
        }

        // Roteamento padrao (NORMAL / MEDIUM): prefere FREE_POOL saudavel (< 80%)
        List<ProviderQuotaAssessment> healthyFreePool = freePoolCandidates.stream()
                .filter(a -> !a.burnRateAlert())
                .sorted(freePoolComparator())
                .toList();

        if (!healthyFreePool.isEmpty()) {
            return acceptDecision(healthyFreePool.getFirst(), null, calls, now);
        }

        // Secao 6 / ADR-011: ao atingir 80% da cota do pool gratuito, alerta e muda para local ou proximo provedor
        if (localOnline && !localCandidates.isEmpty()) {
            ProviderQuotaAssessment local = localCandidates.getFirst();
            String msg = "Pool gratuito >= 80% da cota ou indisponivel; roteando para Ollama local";
            log.warn(msg);
            return acceptDecision(local, msg, calls, now);
        }

        return chooseBestFreePoolOrFail(freePoolCandidates, true, calls, now);
    }

    @Transactional
    public AiTokenLedger recordExecution(
            String providerName,
            Persona persona,
            int tokensIn,
            int tokensOut,
            Integer latencyMs,
            int attemptCount,
            Integer httpStatus,
            int rateLimited429Count
    ) {
        Instant now = clock.instant();
        AiTokenLedger entry = new AiTokenLedger(
                providerName,
                persona,
                tokensIn,
                tokensOut,
                latencyMs,
                attemptCount,
                httpStatus,
                rateLimited429Count,
                now
        );
        AiTokenLedger saved = ledgerRepo.save(entry);

        int attempts = Math.max(1, attemptCount);
        long totalTokens = Math.max(0L, (long) tokensIn) + Math.max(0L, (long) tokensOut);

        providerRepo.findByProviderName(providerName).ifPresent(pool -> resetIfDue(pool, now));
        providerRepo.incrementUsageAtomic(providerName, totalTokens, attempts);

        if (rateLimited429Count > 0 || Integer.valueOf(429).equals(httpStatus)) {
            providerRepo.markCooldownIfActive(providerName);
            log.warn("Provider {} moved to COOLDOWN after HTTP 429 rate limit", providerName);
        }

        return saved;
    }

    @Transactional
    public RoutingDecision authorizeDirectModelCall(String providerName) {
        checkCircuitBreaker(1);
        Instant now = clock.instant();
        AiProviderPool pool = providerRepo.findByProviderName(providerName)
                .orElseThrow(() -> new NoEligibleProviderException("Modelo nao cadastrado no pool FinOps: " + providerName));
        resetIfDue(pool, now);

        if (pool.getStatus() != ProviderStatus.ACTIVE) {
            throw new NoEligibleProviderException("Provedor indisponivel (" + pool.getStatus() + "): " + providerName);
        }
        if (pool.getTier() == ProviderTier.PAID) {
            throw new NoEligibleProviderException("Provedor PAID bloqueado por padrao: " + providerName);
        }

        Integer requestLimit = pool.getDailyRequestLimit();
        Long tokenLimit = pool.getDailyTokenLimit();
        if (pool.getTier() == ProviderTier.FREE_POOL && tokenLimit == null && requestLimit == null) {
            throw new NoEligibleProviderException("Provedor FREE_POOL sem cota diaria configurada: " + providerName);
        }
        if (requestLimit != null && (requestLimit <= 0 || pool.getRequestsUsedToday() + 1 > requestLimit)) {
            throw new NoEligibleProviderException("daily_request_limit esgotado para " + providerName);
        }
        if (tokenLimit != null && (tokenLimit <= 0 || pool.getTokensUsedToday() >= tokenLimit)) {
            throw new NoEligibleProviderException("daily_token_limit esgotado para " + providerName);
        }

        Integer rpmLimit = pool.getRpmLimit();
        if (rpmLimit != null) {
            int callsLastMinute = countRecentProviderCalls(providerName, now);
            if (rpmLimit <= 0 || callsLastMinute + 1 > rpmLimit) {
                throw new NoEligibleProviderException("rpm_limit atingido para " + providerName);
            }
        }

        double reqRatio = (requestLimit != null && requestLimit > 0)
                ? (double) pool.getRequestsUsedToday() / requestLimit
                : 0.0;
        double tokRatio = (tokenLimit != null && tokenLimit > 0)
                ? (double) pool.getTokensUsedToday() / tokenLimit
                : 0.0;
        double maxRatio = Math.max(reqRatio, tokRatio);
        boolean burnAlert = pool.getTier() == ProviderTier.FREE_POOL && maxRatio >= BURN_RATE_ALERT_THRESHOLD;
        Integer remainingReqs = requestLimit == null ? null : Math.max(0, requestLimit - pool.getRequestsUsedToday());
        Long remainingToks = tokenLimit == null ? null : Math.max(0L, tokenLimit - pool.getTokensUsedToday());

        return acceptDecision(
                new ProviderQuotaAssessment(pool, true, "OK", maxRatio, burnAlert, remainingReqs, remainingToks),
                null,
                1,
                now
        );
    }

    @Transactional(readOnly = true)
    public List<QuotaSummary> summarizeQuotas() {
        Instant now = clock.instant();
        return providerRepo.findAll().stream()
                .sorted(Comparator.comparing(AiProviderPool::getProviderName))
                .map(p -> toQuotaSummary(p, now))
                .toList();
    }

    @Transactional(readOnly = true)
    public Optional<QuotaSummary> findBurnRateAlert(String providerName) {
        if (providerName == null || providerName.isBlank()) {
            return Optional.empty();
        }
        Instant now = clock.instant();
        return providerRepo.findByProviderName(providerName)
                .map(p -> toQuotaSummary(p, now))
                .filter(QuotaSummary::burnRateAlert);
    }

    public synchronized boolean isLocalNodeOnline() {
        return isLocalNodeOnline(clock.instant());
    }

    public record NodeStatusSummary(
            String nodeName,
            String state,
            boolean online,
            Instant lastSeen
    ) {
    }

    @Transactional(readOnly = true)
    public List<NodeStatusSummary> summarizeNodes() {
        Instant now = clock.instant();
        Instant cutoff = now.minus(HEARTBEAT_TTL);
        return heartbeatRepo.findAll().stream()
                .sorted(Comparator.comparing(NodeHeartbeat::getNodeName))
                .map(node -> {
                    boolean online = node.getLastSeen() != null && !node.getLastSeen().isBefore(cutoff);
                    return new NodeStatusSummary(
                            node.getNodeName(),
                            node.getState(),
                            online,
                            node.getLastSeen()
                    );
                })
                .toList();
    }

    private boolean isLocalNodeOnline(Instant now) {
        Instant cutoff = now.minus(HEARTBEAT_TTL);
        List<NodeHeartbeat> nodes = heartbeatRepo.findAll();
        return nodes.stream().anyMatch(node ->
                node.getLastSeen() != null
                        && !node.getLastSeen().isBefore(cutoff)
                        && node.getState() != null
                        && LOCAL_ELIGIBLE_STATES.contains(node.getState().trim().toUpperCase(Locale.ROOT))
        );
    }

    public synchronized ProviderQuotaAssessment evaluateProvider(
            AiProviderPool provider,
            int estimatedPromptTokens,
            int requiredCalls,
            Instant now
    ) {
        if (provider.getStatus() != ProviderStatus.ACTIVE) {
            return ProviderQuotaAssessment.ineligible(provider, "status=" + provider.getStatus());
        }
        if (isSpecializedNonChatModel(provider.getProviderName())) {
            return ProviderQuotaAssessment.ineligible(provider, "modelo especializado (embedding/audio) nao participa do roteamento de chat");
        }
        if (provider.getTier() == ProviderTier.PAID) {
            return ProviderQuotaAssessment.ineligible(provider, "provedor PAID bloqueado por padrao (custo R$ 0,00)");
        }

        Long tokenLimit = provider.getDailyTokenLimit();
        Integer requestLimit = provider.getDailyRequestLimit();

        // FREE_POOL com daily_token_limit = NULL: nunca e ilimitado; se RPD tambem for NULL, e inelegivel.
        if (provider.getTier() == ProviderTier.FREE_POOL && tokenLimit == null && requestLimit == null) {
            return ProviderQuotaAssessment.ineligible(
                    provider,
                    "FREE_POOL sem cota diaria informada (daily_token_limit e daily_request_limit nulos)"
            );
        }

        // Validacao de TPM antes de enviar (ADR-011 ponto 4: ex. Groq 8K TPM)
        Integer tpmLimit = provider.getTpmLimit();
        if (tpmLimit != null && (tpmLimit <= 0 || estimatedPromptTokens > tpmLimit)) {
            return ProviderQuotaAssessment.ineligible(
                    provider,
                    "Prompt excede tpm_limit (" + estimatedPromptTokens + " > " + tpmLimit + ")"
            );
        }

        // Validacao de RPM em janela deslizante de 60s
        int callsNeeded = Math.max(1, requiredCalls);
        Integer rpmLimit = provider.getRpmLimit();
        if (rpmLimit != null) {
            int callsLastMinute = countRecentProviderCalls(provider.getProviderName(), now);
            if (rpmLimit <= 0 || callsLastMinute + callsNeeded > rpmLimit) {
                return ProviderQuotaAssessment.ineligible(
                        provider,
                        "rpm_limit atingido (" + callsLastMinute + "+" + callsNeeded + "/" + rpmLimit + ")"
                );
            }
        }

        OptionalDouble tokenRatio = OptionalDouble.empty();
        Long remainingTokens = null;
        if (tokenLimit != null) {
            if (tokenLimit <= 0 || provider.getTokensUsedToday() + estimatedPromptTokens > tokenLimit) {
                return ProviderQuotaAssessment.ineligible(provider, "daily_token_limit esgotado");
            }
            tokenRatio = OptionalDouble.of((double) provider.getTokensUsedToday() / tokenLimit);
            remainingTokens = Math.max(0L, tokenLimit - provider.getTokensUsedToday());
        }

        OptionalDouble requestRatio = OptionalDouble.empty();
        Integer remainingRequests = null;
        if (requestLimit != null) {
            if (requestLimit <= 0 || provider.getRequestsUsedToday() + requiredCalls > requestLimit) {
                return ProviderQuotaAssessment.ineligible(provider, "daily_request_limit esgotado");
            }
            requestRatio = OptionalDouble.of((double) provider.getRequestsUsedToday() / requestLimit);
            remainingRequests = Math.max(0, requestLimit - provider.getRequestsUsedToday());
        }

        double maxRatio = Math.max(tokenRatio.orElse(0.0), requestRatio.orElse(0.0));
        boolean burnRateAlert = maxRatio >= BURN_RATE_ALERT_THRESHOLD;
        return new ProviderQuotaAssessment(
                provider,
                true,
                "OK",
                maxRatio,
                burnRateAlert,
                remainingRequests,
                remainingTokens
        );
    }

    private RoutingDecision selectLocalOnlyForSensitiveData(
            List<AiProviderPool> providers,
            RoutingRequest request,
            boolean localOnline,
            Instant now
    ) {
        if (!localOnline) {
            throw new SensitiveDataLocalRequiredException(
                    "Dados sensiveis exigem Ollama local ativo; uso de FREE_POOL proibido pela ADR-011"
            );
        }
        List<ProviderQuotaAssessment> localCandidates = evaluateTier(
                providers, ProviderTier.LOCAL, request, now
        );
        if (localCandidates.isEmpty()) {
            throw new SensitiveDataLocalRequiredException(
                    "Nenhum provedor LOCAL elegivel para dados sensiveis; envio externo bloqueado"
            );
        }
        return acceptDecision(localCandidates.getFirst(), null, Math.max(1, request.requiredCalls()), now);
    }

    private RoutingDecision chooseBestFreePoolOrFail(
            List<ProviderQuotaAssessment> freePoolCandidates,
            boolean preferAlertMessage,
            int requiredCalls,
            Instant now
    ) {
        List<ProviderQuotaAssessment> ordered = freePoolCandidates.stream()
                .sorted(freePoolComparator())
                .toList();
        if (ordered.isEmpty()) {
            throw new NoEligibleProviderException("Nenhum provedor elegivel disponivel no pool");
        }
        ProviderQuotaAssessment chosen = ordered.getFirst();
        String warning = (chosen.burnRateAlert() || preferAlertMessage)
                ? "Alerta FinOps: provedor operando com >= 80% da cota diaria"
                : null;
        if (warning != null) {
            log.warn("{} ({})", warning, chosen.provider().getProviderName());
        }
        return acceptDecision(chosen, warning, requiredCalls, now);
    }

    private List<ProviderQuotaAssessment> evaluateTier(
            List<AiProviderPool> providers,
            ProviderTier tier,
            RoutingRequest request,
            Instant now
    ) {
        return providers.stream()
                .filter(p -> p.getTier() == tier)
                .filter(p -> matchesSupportedPrefix(p.getProviderName(), request.supportedPrefixes()))
                .map(p -> evaluateProvider(p, request.estimatedPromptTokens(), request.requiredCalls(), now))
                .filter(ProviderQuotaAssessment::eligible)
                .toList();
    }

    private static boolean matchesSupportedPrefix(String providerName, Set<String> supportedPrefixes) {
        if (supportedPrefixes == null || supportedPrefixes.isEmpty()) {
            return true;
        }
        if (providerName == null) {
            return false;
        }
        return supportedPrefixes.stream().anyMatch(providerName::startsWith);
    }

    private synchronized RoutingDecision acceptDecision(
            ProviderQuotaAssessment assessment,
            String warningOverride,
            int requiredCalls,
            Instant now
    ) {
        int callsToReserve = Math.max(1, requiredCalls);
        String providerName = assessment.provider().getProviderName();
        Deque<Instant> calls = recentProviderCalls.computeIfAbsent(providerName, ignored -> new ArrayDeque<>());
        pruneProviderCalls(calls, now.minusSeconds(60));
        for (int i = 0; i < callsToReserve; i++) {
            calls.addLast(now);
        }

        String warning = warningOverride != null
                ? warningOverride
                : (assessment.burnRateAlert()
                ? "Alerta FinOps: cota >= 80% em " + providerName
                : null);

        boolean burnAlert = assessment.burnRateAlert() || warningOverride != null;
        return new RoutingDecision(
                providerName,
                assessment.provider().getTier(),
                burnAlert,
                warning,
                assessment.maxUtilizationRatio(),
                assessment.remainingRequests(),
                assessment.remainingTokens()
        );
    }

    private QuotaSummary toQuotaSummary(AiProviderPool p, Instant now) {
        double tokenRatio = (p.getDailyTokenLimit() != null && p.getDailyTokenLimit() > 0)
                ? (double) p.getTokensUsedToday() / p.getDailyTokenLimit()
                : 0.0;
        double requestRatio = (p.getDailyRequestLimit() != null && p.getDailyRequestLimit() > 0)
                ? (double) p.getRequestsUsedToday() / p.getDailyRequestLimit()
                : 0.0;
        double maxRatio = Math.max(tokenRatio, requestRatio);
        boolean alert = p.getTier() == ProviderTier.FREE_POOL && maxRatio >= BURN_RATE_ALERT_THRESHOLD;
        return new QuotaSummary(
                p.getProviderName(),
                p.getTier(),
                p.getDailyTokenLimit(),
                p.getDailyTokenLimit() != null,
                p.getTokensUsedToday(),
                p.getDailyRequestLimit(),
                p.getRequestsUsedToday(),
                p.getRpmLimit(),
                p.getTpmLimit(),
                p.getStatus(),
                p.getResetAt(),
                maxRatio,
                alert
        );
    }

    private int countRecentProviderCalls(String providerName, Instant now) {
        Deque<Instant> calls = recentProviderCalls.get(providerName);
        if (calls == null) {
            return 0;
        }
        pruneProviderCalls(calls, now.minusSeconds(60));
        return calls.size();
    }

    private static void pruneProviderCalls(Deque<Instant> calls, Instant cutoff) {
        while (!calls.isEmpty() && calls.peekFirst().isBefore(cutoff)) {
            calls.pollFirst();
        }
    }

    /**
     * Reseta contadores apenas quando o relogio UTC ultrapassa reset_at explicitamente
     * gravado no banco (sem assumir meia-noite local = meia-noite do provedor).
     */
    private void resetIfDue(AiProviderPool provider, Instant now) {
        Instant resetAt = provider.getResetAt();
        if (resetAt == null || now.isBefore(resetAt)) {
            return;
        }
        Instant nextReset = resetAt;
        while (!nextReset.isAfter(now)) {
            nextReset = nextReset.plus(1, ChronoUnit.DAYS);
        }
        int updated = providerRepo.resetDailyCountersAtomic(provider.getProviderName(), resetAt, nextReset, now);
        if (updated > 0) {
            provider.setTokensUsedToday(0L);
            provider.setRequestsUsedToday(0);
            provider.setResetAt(nextReset);
            if (provider.getStatus() == ProviderStatus.COOLDOWN) {
                provider.setStatus(ProviderStatus.ACTIVE);
            }
        }
    }

    private static Comparator<ProviderQuotaAssessment> freePoolComparator() {
        return Comparator
                .comparing(ProviderQuotaAssessment::burnRateAlert)
                .thenComparingInt(a -> flashLitePriority(a.provider().getProviderName()))
                .thenComparingDouble(ProviderQuotaAssessment::maxUtilizationRatio)
                .thenComparing(
                        a -> a.remainingRequests() == null ? 0 : a.remainingRequests(),
                        Comparator.reverseOrder()
                )
                .thenComparing(a -> a.provider().getProviderName());
    }

    private static int flashLitePriority(String providerName) {
        return PREFERRED_FLASH_LITE_PREFIXES.contains(providerName) ? 0 : 1;
    }

    private static boolean isSpecializedNonChatModel(String providerName) {
        if (providerName == null) {
            return false;
        }
        String lower = providerName.toLowerCase(Locale.ROOT);
        return lower.contains("embed")
                || lower.contains("whisper")
                || lower.contains("orpheus")
                || lower.contains("tts")
                || lower.contains("stt");
    }
}
