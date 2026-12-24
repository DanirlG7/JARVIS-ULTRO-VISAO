package com.danirlg7.core.orchestrator;

import com.danirlg7.core.ai.AiCallOptions;
import com.danirlg7.core.ai.AiClient;
import com.danirlg7.core.ai.AiGenerationResult;
import com.danirlg7.core.ai.AiProviderException;
import com.danirlg7.core.ai.GeminiClient;
import com.danirlg7.core.ai.LocalWorkerOllamaClient;
import com.danirlg7.core.ai.OpenAiCompatibleClient;
import com.danirlg7.core.api.ResourceNotFoundException;
import com.danirlg7.core.finops.NoEligibleProviderException;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.finops.QuotaSummary;
import com.danirlg7.core.finops.ResourceQuotaGovernor;
import com.danirlg7.core.finops.RoutingDecision;
import com.danirlg7.core.finops.RoutingRequest;
import com.danirlg7.core.finops.SensitiveDataLocalRequiredException;
import com.danirlg7.core.integrations.telegram.TelegramNotificationService;
import com.danirlg7.core.persona.PersonaContextBuilder;
import com.danirlg7.core.persona.PersonaProfile;
import com.danirlg7.core.persona.PersonaProfileService;
import com.danirlg7.core.persona.UnifiedPersonaResolver;
import com.danirlg7.core.persona.UserPreferenceService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClientException;

import java.io.IOException;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
public class AiExecutionService {

    private static final Logger log = LoggerFactory.getLogger(AiExecutionService.class);
    private static final Set<String> ALLOWED_COMPLEXITIES = Set.of("LOW", "NORMAL", "MEDIUM", "CRITICAL");
    private static final Set<String> SUPPORTED_EXTERNAL_PREFIXES = Set.of("google:", "groq:");
    private static final Set<String> SUPPORTED_ALL_PREFIXES = Set.of("google:", "groq:", "ollama-");
    private static final Set<String> SENSITIVE_LOCAL_PREFIXES = Set.of("ollama-");

    public record AskCommandResult(
            Long conversationId,
            String persona,
            String provider,
            String reply,
            int tokensIn,
            int tokensOut,
            int latencyMs,
            boolean burnRateAlert,
            String warning,
            List<ControlledToolExecutor.ExecutedAction> actionsExecuted
    ) {
        public AskCommandResult(
                Long conversationId,
                String persona,
                String provider,
                String reply,
                int tokensIn,
                int tokensOut,
                int latencyMs,
                boolean burnRateAlert,
                String warning
        ) {
            this(
                    conversationId,
                    persona,
                    provider,
                    reply,
                    tokensIn,
                    tokensOut,
                    latencyMs,
                    burnRateAlert,
                    warning,
                    List.of()
            );
        }
    }

    public record DebateCommandResult(
            String optionA,
            String optionB,
            String synthesis,
            int callsCount,
            List<String> providersUsed,
            int totalTokensIn,
            int totalTokensOut,
            boolean burnRateAlert,
            List<String> warnings
    ) {
    }

    private record CallTrace(
            Persona persona,
            String providerName,
            int tokensIn,
            int tokensOut,
            int latencyMs,
            boolean burnRateAlert,
            String warning
    ) {
    }

    private final ResourceQuotaGovernor governor;
    private final PersonaRouter personaRouter;
    private final GeminiClient geminiClient;
    private final OpenAiCompatibleClient openAiCompatibleClient;
    private final LocalWorkerOllamaClient localWorkerOllamaClient;
    private final DualDebateEngine debateEngine;
    private final ChatConversationRepository conversationRepo;
    private final ChatMessageRepository messageRepo;
    private final UserOverrideRepository overrideRepo;
    private final Clock clock;
    private final TelegramNotificationService telegramNotifier;
    private final PersonaProfileService personaProfileService;
    private final PersonaContextBuilder personaContextBuilder;
    private final UnifiedPersonaResolver unifiedPersonaResolver;
    private final ControlledToolExecutor controlledToolExecutor;
    private final MemoryCompressorService memoryCompressorService;
    private final UserPreferenceService userPreferenceService;

    public AiExecutionService(
            ResourceQuotaGovernor governor,
            PersonaRouter personaRouter,
            GeminiClient geminiClient,
            DualDebateEngine debateEngine,
            ChatConversationRepository conversationRepo,
            ChatMessageRepository messageRepo,
            UserOverrideRepository overrideRepo,
            Clock clock
    ) {
        this(governor, personaRouter, geminiClient, debateEngine, conversationRepo, messageRepo, overrideRepo, clock,
                null, null, null, null, null);
    }

    public AiExecutionService(
            ResourceQuotaGovernor governor,
            PersonaRouter personaRouter,
            GeminiClient geminiClient,
            DualDebateEngine debateEngine,
            ChatConversationRepository conversationRepo,
            ChatMessageRepository messageRepo,
            UserOverrideRepository overrideRepo,
            Clock clock,
            TelegramNotificationService telegramNotifier
    ) {
        this(governor, personaRouter, geminiClient, debateEngine, conversationRepo, messageRepo, overrideRepo, clock,
                telegramNotifier, null, null, null, null);
    }

    public AiExecutionService(
            ResourceQuotaGovernor governor,
            PersonaRouter personaRouter,
            GeminiClient geminiClient,
            DualDebateEngine debateEngine,
            ChatConversationRepository conversationRepo,
            ChatMessageRepository messageRepo,
            UserOverrideRepository overrideRepo,
            Clock clock,
            TelegramNotificationService telegramNotifier,
            LocalWorkerOllamaClient localWorkerOllamaClient
    ) {
        this(governor, personaRouter, geminiClient, debateEngine, conversationRepo, messageRepo, overrideRepo, clock,
                telegramNotifier, localWorkerOllamaClient, null, null, null, null);
    }

    public AiExecutionService(
            ResourceQuotaGovernor governor,
            PersonaRouter personaRouter,
            GeminiClient geminiClient,
            DualDebateEngine debateEngine,
            ChatConversationRepository conversationRepo,
            ChatMessageRepository messageRepo,
            UserOverrideRepository overrideRepo,
            Clock clock,
            TelegramNotificationService telegramNotifier,
            LocalWorkerOllamaClient localWorkerOllamaClient,
            PersonaProfileService personaProfileService,
            PersonaContextBuilder personaContextBuilder,
            UnifiedPersonaResolver unifiedPersonaResolver
    ) {
        this(governor, personaRouter, geminiClient, debateEngine, conversationRepo, messageRepo, overrideRepo, clock,
                telegramNotifier, localWorkerOllamaClient, personaProfileService, personaContextBuilder, unifiedPersonaResolver, null);
    }

    public AiExecutionService(
            ResourceQuotaGovernor governor,
            PersonaRouter personaRouter,
            GeminiClient geminiClient,
            DualDebateEngine debateEngine,
            ChatConversationRepository conversationRepo,
            ChatMessageRepository messageRepo,
            UserOverrideRepository overrideRepo,
            Clock clock,
            TelegramNotificationService telegramNotifier,
            LocalWorkerOllamaClient localWorkerOllamaClient,
            PersonaProfileService personaProfileService,
            PersonaContextBuilder personaContextBuilder,
            UnifiedPersonaResolver unifiedPersonaResolver,
            OpenAiCompatibleClient openAiCompatibleClient
    ) {
        this(
                governor,
                personaRouter,
                geminiClient,
                debateEngine,
                conversationRepo,
                messageRepo,
                overrideRepo,
                clock,
                telegramNotifier,
                localWorkerOllamaClient,
                personaProfileService,
                personaContextBuilder,
                unifiedPersonaResolver,
                openAiCompatibleClient,
                null,
                null,
                null
        );
    }

    @Autowired
    public AiExecutionService(
            ResourceQuotaGovernor governor,
            PersonaRouter personaRouter,
            GeminiClient geminiClient,
            DualDebateEngine debateEngine,
            ChatConversationRepository conversationRepo,
            ChatMessageRepository messageRepo,
            UserOverrideRepository overrideRepo,
            Clock clock,
            TelegramNotificationService telegramNotifier,
            LocalWorkerOllamaClient localWorkerOllamaClient,
            PersonaProfileService personaProfileService,
            PersonaContextBuilder personaContextBuilder,
            UnifiedPersonaResolver unifiedPersonaResolver,
            OpenAiCompatibleClient openAiCompatibleClient,
            ControlledToolExecutor controlledToolExecutor,
            MemoryCompressorService memoryCompressorService,
            UserPreferenceService userPreferenceService
    ) {
        this.governor = governor;
        this.personaRouter = personaRouter;
        this.geminiClient = geminiClient;
        this.debateEngine = debateEngine;
        this.conversationRepo = conversationRepo;
        this.messageRepo = messageRepo;
        this.overrideRepo = overrideRepo;
        this.clock = clock;
        this.telegramNotifier = telegramNotifier;
        this.localWorkerOllamaClient = localWorkerOllamaClient;
        this.personaProfileService = personaProfileService;
        this.personaContextBuilder = personaContextBuilder;
        this.unifiedPersonaResolver = unifiedPersonaResolver;
        this.openAiCompatibleClient = openAiCompatibleClient;
        this.controlledToolExecutor = controlledToolExecutor;
        this.memoryCompressorService = memoryCompressorService;
        this.userPreferenceService = userPreferenceService;
    }

    public AskCommandResult ask(
            String rawPersona,
            String message,
            String rawComplexity,
            boolean sensitive,
            Long conversationId
    ) {
        return ask(rawPersona, message, rawComplexity, sensitive, conversationId, false);
    }

    public AskCommandResult ask(
            String rawPersona,
            String message,
            String rawComplexity,
            boolean sensitive,
            Long conversationId,
            boolean allowPersonaHandoff
    ) {
        return ask(rawPersona, message, rawComplexity, sensitive, conversationId, allowPersonaHandoff, null);
    }

    public AskCommandResult ask(
            String rawPersona,
            String message,
            String rawComplexity,
            boolean sensitive,
            Long conversationId,
            boolean allowPersonaHandoff,
            Boolean useRag
    ) {
        Persona persona = unifiedPersonaResolver != null
                ? unifiedPersonaResolver.resolve(rawPersona, message, allowPersonaHandoff)
                : personaRouter.parsePersona(rawPersona);

        PersonaProfile profile = personaProfileService != null
                ? personaProfileService.getByPersona(persona)
                : null;

        String effectiveComplexityInput = (rawComplexity == null || rawComplexity.isBlank()) && profile != null
                ? profile.getDefaultComplexity()
                : rawComplexity;
        String complexity = normalizeComplexity(effectiveComplexityInput);
        boolean effectiveSensitive = sensitive || (profile != null && profile.isSensitiveByDefault());

        final ChatConversation existingConversation = conversationId != null
                ? conversationRepo.findById(conversationId)
                        .orElseThrow(() -> new ResourceNotFoundException("Conversa nao encontrada"))
                : null;
        final Long existingConversationId = existingConversation != null ? existingConversation.getId() : null;

        if (userPreferenceService != null) {
            try {
                userPreferenceService.learnFromUserMessage(message, effectiveSensitive);
            } catch (RuntimeException ex) {
                log.debug("Aprendizado automatico de preferencia ignorado: {}", ex.getMessage());
            }
        }

        String promptWithMemory = personaContextBuilder != null
                ? personaContextBuilder.buildUserPromptWithMemory(existingConversationId, persona, message, effectiveSensitive)
                : message;

        List<CallTrace> traces = new ArrayList<>();
        AiClient governedClient = (p, prompt) -> {
            Persona callPersona = personaRouter.parsePersona(p);
            PersonaProfile callProfile = callPersona == persona && profile != null
                    ? profile
                    : (personaProfileService != null ? personaProfileService.getByPersona(callPersona) : null);
            return executeSingleCall(
                    callPersona,
                    callProfile,
                    existingConversationId,
                    message,
                    prompt,
                    complexity,
                    effectiveSensitive,
                    true,
                    controlledToolExecutor != null,
                    useRag,
                    false,
                    traces
            );
        };

        String rawReply = debateEngine.runQuick(persona.name(), promptWithMemory, governedClient);
        CallTrace trace = traces.getFirst();

        List<ControlledToolExecutor.ExecutedAction> actionsExecuted = List.of();
        String reply = rawReply;
        if (controlledToolExecutor != null) {
            ControlledToolExecutor.ToolExecutionOutcome outcome =
                    controlledToolExecutor.executeToolsInReply(rawReply, effectiveSensitive, persona);
            reply = outcome.cleanReply();
            actionsExecuted = outcome.actionsExecuted();
        }

        Instant now = clock.instant();
        ChatConversation conversation;
        if (existingConversation != null) {
            conversation = existingConversation;
            if (effectiveSensitive && !conversation.isContainsSensitive()) {
                conversation.setContainsSensitive(true);
                conversation = conversationRepo.save(conversation);
            }
        } else {
            ChatConversation created = new ChatConversation(truncateTitle(message), persona, now);
            created.setContainsSensitive(effectiveSensitive);
            conversation = conversationRepo.save(created);
        }

        messageRepo.save(new ChatMessage(
                conversation.getId(),
                "user",
                persona.name(),
                message,
                trace.tokensIn(),
                0,
                now
        ));
        String persistedReply = buildPersistedAssistantMessage(reply, actionsExecuted);
        messageRepo.save(new ChatMessage(
                conversation.getId(),
                "assistant",
                persona.name(),
                persistedReply,
                0,
                trace.tokensOut(),
                now
        ));

        if (memoryCompressorService != null) {
            try {
                memoryCompressorService.compressIfNeeded(conversation.getId());
            } catch (RuntimeException ex) {
                log.debug("Compressao automatica de memoria ignorada: {}", ex.getMessage());
            }
        }

        return new AskCommandResult(
                conversation.getId(),
                persona.name(),
                trace.providerName(),
                reply,
                trace.tokensIn(),
                trace.tokensOut(),
                trace.latencyMs(),
                trace.burnRateAlert(),
                trace.warning(),
                actionsExecuted
        );
    }

    public DebateCommandResult debate(
            String idea,
            String pastOverridesInput,
            String rawComplexity,
            boolean sensitive
    ) {
        String complexity = normalizeComplexity(rawComplexity);
        governor.verifyCircuitBreakerHeadroom(3);

        String pastOverrides = resolvePastOverrides(pastOverridesInput);
        List<CallTrace> traces = new ArrayList<>(3);
        AiClient governedClient = (p, prompt) -> {
            Persona callPersona = personaRouter.parsePersona(p);
            PersonaProfile callProfile = personaProfileService != null
                    ? personaProfileService.getByPersona(callPersona)
                    : null;
            boolean effectiveSensitive = sensitive || (callProfile != null && callProfile.isSensitiveByDefault());
            return executeSingleCall(
                    callPersona,
                    callProfile,
                    null,
                    prompt,
                    prompt,
                    complexity,
                    effectiveSensitive,
                    true,
                    false,
                    Boolean.FALSE,
                    true,
                    traces
            );
        };

        DualDebateEngine.DebateResult result = debateEngine.runFullDebate(idea, pastOverrides, governedClient);

        List<String> providersUsed = traces.stream().map(CallTrace::providerName).toList();
        int totalIn = traces.stream().mapToInt(CallTrace::tokensIn).sum();
        int totalOut = traces.stream().mapToInt(CallTrace::tokensOut).sum();
        boolean burnAlert = traces.stream().anyMatch(CallTrace::burnRateAlert);
        List<String> warnings = traces.stream()
                .map(CallTrace::warning)
                .filter(w -> w != null && !w.isBlank())
                .distinct()
                .toList();

        return new DebateCommandResult(
                result.optionA(),
                result.optionB(),
                result.synthesis(),
                traces.size(),
                providersUsed,
                totalIn,
                totalOut,
                burnAlert,
                warnings
        );
    }

    private String executeSingleCall(
            Persona persona,
            PersonaProfile profile,
            Long conversationId,
            String rawMessage,
            String prompt,
            String complexity,
            boolean sensitive,
            boolean includeOperationalContext,
            boolean toolsEnabled,
            Boolean useRag,
            boolean debateMode,
            List<CallTrace> traces
    ) {
        if (sensitive && localWorkerOllamaClient == null) {
            throw new SensitiveDataLocalRequiredException(
                    "Dados sensiveis exigem Ollama local ativo; cliente local indisponivel"
            );
        }

        String systemPrompt = resolveSystemPrompt(
                persona,
                profile,
                conversationId,
                rawMessage,
                sensitive,
                includeOperationalContext,
                toolsEnabled,
                useRag,
                debateMode
        );
        AiCallOptions callOptions = profile != null
                ? new AiCallOptions(
                        profile.getTemperature() != null ? profile.getTemperature().doubleValue() : null,
                        profile.getMaxOutputTokens()
                )
                : AiCallOptions.defaults();

        int estimatedTokens = Math.max(1, (systemPrompt.length() + prompt.length()) / 4);
        Set<String> supportedPrefixes = sensitive
                ? SENSITIVE_LOCAL_PREFIXES
                : resolveSupportedExternalPrefixes();
        RoutingDecision decision = governor.selectRouting(
                RoutingRequest.of(complexity, sensitive, estimatedTokens, 1, supportedPrefixes)
        );
        String providerName = decision.providerName();

        if (ResourceQuotaGovernor.MANUAL_HANDOFF_PROVIDER.equals(providerName)) {
            if (sensitive) {
                throw new SensitiveDataLocalRequiredException(
                        "Dados sensiveis nao podem usar manual-handoff externo"
                );
            }
            governor.recordExecution(providerName, persona, 0, 0, 0, 1, 200, 0);
            String handoffText = "[MANUAL HANDOFF - " + persona.name() + "] "
                    + "Tarefa critica encaminhada para execucao manual no Gemini/Antigravity.\n"
                    + "Prompt: " + prompt;
            traces.add(new CallTrace(
                    persona,
                    providerName,
                    0,
                    0,
                    0,
                    decision.burnRateAlert(),
                    decision.warningMessage()
            ));
            return handoffText;
        }

        if (sensitive && !isLocalOllamaProvider(providerName)) {
            throw new SensitiveDataLocalRequiredException(
                    "Dados sensiveis exigem provedor Ollama local (ADR-011)"
            );
        }

        try {
            AiGenerationResult result;
            if (providerName.startsWith("google:")) {
                result = geminiClient.generateWithMetadata(providerName, persona, systemPrompt, prompt, callOptions);
            } else if (providerName.startsWith("groq:") || providerName.startsWith("openai:")) {
                if (openAiCompatibleClient == null) {
                    throw new NoEligibleProviderException("Cliente Groq/OpenAI-compatible nao habilitado: " + providerName);
                }
                result = openAiCompatibleClient.generateWithMetadata(providerName, persona, systemPrompt, prompt, callOptions);
            } else if (isLocalOllamaProvider(providerName)) {
                if (localWorkerOllamaClient == null) {
                    throw new NoEligibleProviderException("Cliente Ollama local nao habilitado: " + providerName);
                }
                result = localWorkerOllamaClient.generateWithMetadata(providerName, persona, systemPrompt, prompt, callOptions);
            } else {
                throw new NoEligibleProviderException("Provedor ainda nao habilitado: " + providerName);
            }
            governor.recordExecution(
                    providerName,
                    persona,
                    result.tokensIn(),
                    result.tokensOut(),
                    result.latencyMs(),
                    result.attemptCount(),
                    result.httpStatus(),
                    result.rateLimited429Count()
            );

            boolean burnAlert = decision.burnRateAlert();
            String warningMessage = decision.warningMessage();
            if (!burnAlert) {
                QuotaSummary postCallAlert = governor.findBurnRateAlert(providerName).orElse(null);
                if (postCallAlert != null) {
                    burnAlert = true;
                    warningMessage = "Alerta FinOps: cota >= 80% em " + providerName
                            + " (" + Math.round(postCallAlert.utilizationRatio() * 100.0) + "%)";
                }
            }
            if (burnAlert && telegramNotifier != null) {
                telegramNotifier.notifyBurnRateAlert(providerName, warningMessage);
            }

            traces.add(new CallTrace(
                    persona,
                    providerName,
                    result.tokensIn(),
                    result.tokensOut(),
                    result.latencyMs(),
                    burnAlert,
                    warningMessage
            ));
            return result.content();
        } catch (AiProviderException ex) {
            log.warn("Provider call failed: provider={}, persona={}, status={}, timeout={}, attempts={}, latencyMs={}",
                    providerName, persona, ex.getHttpStatus(), ex.isTimeout(), ex.getAttemptCount(), ex.getLatencyMs());
            governor.recordExecution(
                    providerName,
                    persona,
                    0,
                    0,
                    ex.getLatencyMs(),
                    ex.getAttemptCount(),
                    ex.getHttpStatus(),
                    ex.getRateLimited429Count()
            );
            throw ex;
        } catch (ResourceAccessException ex) {
            Throwable root = ex.getMostSpecificCause() != null ? ex.getMostSpecificCause() : ex;
            log.warn("Upstream timeout/network error during provider call: provider={}, persona={}, cause={}",
                    providerName, persona, root.getClass().getSimpleName());
            governor.recordExecution(
                    providerName,
                    persona,
                    0,
                    0,
                    0,
                    1,
                    null,
                    0
            );
            throw new AiProviderException(
                    "Timeout ou falha de rede ao chamar provedor " + providerName,
                    providerName,
                    null,
                    true,
                    1,
                    0,
                    0,
                    root
            );
        } catch (RestClientException ex) {
            log.warn("Upstream RestClientException during provider call: provider={}, persona={}, exception={}",
                    providerName, persona, ex.getClass().getSimpleName());
            governor.recordExecution(
                    providerName,
                    persona,
                    0,
                    0,
                    0,
                    1,
                    502,
                    0
            );
            throw new AiProviderException(
                    "Falha de comunicacao com provedor " + providerName,
                    providerName,
                    502,
                    false,
                    1,
                    0,
                    0,
                    null
            );
        }
    }

    private String resolveSystemPrompt(
            Persona persona,
            PersonaProfile profile,
            Long conversationId,
            String rawMessage,
            boolean sensitive,
            boolean includeOperationalContext,
            boolean toolsEnabled,
            Boolean useRag,
            boolean debateMode
    ) {
        if (personaContextBuilder != null && profile != null) {
            return personaContextBuilder.buildSystemPrompt(
                    profile,
                    conversationId,
                    rawMessage,
                    sensitive,
                    includeOperationalContext,
                    toolsEnabled,
                    useRag,
                    debateMode
            );
        }
        try {
            return personaRouter.systemPrompt(persona.name());
        } catch (IOException ex) {
            throw new IllegalStateException("Falha ao ler arquivo de prompt para " + persona.name(), ex);
        }
    }

    private String resolvePastOverrides(String input) {
        if (input != null && !input.isBlank()) {
            return input.trim();
        }
        List<UserOverride> overrides = overrideRepo.findTop5ByOrderByCreatedAtDesc();
        if (overrides.isEmpty()) {
            return "Nenhuma decisao ignorada registrada.";
        }
        StringBuilder sb = new StringBuilder();
        for (UserOverride ov : overrides) {
            sb.append("- Tema: ").append(ov.getTopic())
                    .append(" | Escolha: ").append(ov.getUserChoice())
                    .append(" | Falhou depois: ").append(ov.isFailedLater() ? "SIM" : "NAO")
                    .append("\n");
        }
        return sb.toString().trim();
    }

    private Set<String> resolveSupportedExternalPrefixes() {
        List<String> prefixes = new ArrayList<>();
        prefixes.add("google:");
        if (openAiCompatibleClient != null) {
            prefixes.add("groq:");
        }
        if (localWorkerOllamaClient != null) {
            prefixes.add("ollama-");
        }
        return Set.copyOf(prefixes);
    }

    private static boolean isLocalOllamaProvider(String providerName) {
        return providerName != null && providerName.startsWith("ollama-");
    }

    private static String normalizeComplexity(String rawComplexity) {
        if (rawComplexity == null || rawComplexity.isBlank()) {
            return "NORMAL";
        }
        String normalized = rawComplexity.trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_COMPLEXITIES.contains(normalized)) {
            throw new IllegalArgumentException("Complexidade invalida: use LOW, NORMAL, MEDIUM ou CRITICAL");
        }
        return normalized;
    }

    private static String buildPersistedAssistantMessage(
            String reply,
            List<ControlledToolExecutor.ExecutedAction> actionsExecuted
    ) {
        if (actionsExecuted == null || actionsExecuted.isEmpty()) {
            return reply;
        }
        StringBuilder sb = new StringBuilder(reply == null ? "" : reply);
        sb.append("\n\n[Acoes registradas:");
        for (ControlledToolExecutor.ExecutedAction action : actionsExecuted) {
            sb.append(' ').append(action.tool())
                    .append('(').append(action.status()).append("): ")
                    .append(action.detail()).append(';');
        }
        sb.append(']');
        return sb.toString().trim();
    }

    private static String truncateTitle(String message) {
        if (message == null) {
            return null;
        }
        String trimmed = message.trim();
        return trimmed.length() <= 200 ? trimmed : trimmed.substring(0, 200);
    }
}
