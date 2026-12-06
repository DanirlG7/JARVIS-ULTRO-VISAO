package com.danirlg7.core.orchestrator;

import com.danirlg7.core.ai.AiClient;
import com.danirlg7.core.ai.AiGenerationResult;
import com.danirlg7.core.ai.AiProviderException;
import com.danirlg7.core.ai.GeminiClient;
import com.danirlg7.core.ai.LocalWorkerOllamaClient;
import com.danirlg7.core.api.ResourceNotFoundException;
import com.danirlg7.core.finops.NoEligibleProviderException;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.finops.QuotaSummary;
import com.danirlg7.core.finops.ResourceQuotaGovernor;
import com.danirlg7.core.finops.RoutingDecision;
import com.danirlg7.core.finops.RoutingRequest;
import com.danirlg7.core.finops.SensitiveDataLocalRequiredException;
import com.danirlg7.core.integrations.telegram.TelegramNotificationService;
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
    private static final Set<String> SUPPORTED_EXTERNAL_PREFIXES = Set.of("google:");
    private static final Set<String> SUPPORTED_ALL_PREFIXES = Set.of("google:", "ollama-");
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
            String warning
    ) {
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
    private final LocalWorkerOllamaClient localWorkerOllamaClient;
    private final DualDebateEngine debateEngine;
    private final ChatConversationRepository conversationRepo;
    private final ChatMessageRepository messageRepo;
    private final UserOverrideRepository overrideRepo;
    private final Clock clock;
    private final TelegramNotificationService telegramNotifier;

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
        this(governor, personaRouter, geminiClient, debateEngine, conversationRepo, messageRepo, overrideRepo, clock, null, null);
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
        this(governor, personaRouter, geminiClient, debateEngine, conversationRepo, messageRepo, overrideRepo, clock, telegramNotifier, null);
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
            LocalWorkerOllamaClient localWorkerOllamaClient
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
    }

    public AskCommandResult ask(
            String rawPersona,
            String message,
            String rawComplexity,
            boolean sensitive,
            Long conversationId
    ) {
        Persona persona = personaRouter.parsePersona(rawPersona);
        String complexity = normalizeComplexity(rawComplexity);

        ChatConversation conversation;
        if (conversationId != null) {
            conversation = conversationRepo.findById(conversationId)
                    .orElseThrow(() -> new ResourceNotFoundException("Conversa nao encontrada"));
        } else {
            conversation = conversationRepo.save(
                    new ChatConversation(truncateTitle(message), persona, clock.instant())
            );
        }

        List<CallTrace> traces = new ArrayList<>();
        AiClient governedClient = (p, prompt) -> executeSingleCall(
                personaRouter.parsePersona(p),
                prompt,
                complexity,
                sensitive,
                traces
        );

        String reply = debateEngine.runQuick(persona.name(), message, governedClient);
        CallTrace trace = traces.getFirst();

        Instant now = clock.instant();
        messageRepo.save(new ChatMessage(
                conversation.getId(),
                "user",
                persona.name(),
                message,
                trace.tokensIn(),
                0,
                now
        ));
        messageRepo.save(new ChatMessage(
                conversation.getId(),
                "assistant",
                persona.name(),
                reply,
                0,
                trace.tokensOut(),
                now
        ));

        return new AskCommandResult(
                conversation.getId(),
                persona.name(),
                trace.providerName(),
                reply,
                trace.tokensIn(),
                trace.tokensOut(),
                trace.latencyMs(),
                trace.burnRateAlert(),
                trace.warning()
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
        AiClient governedClient = (p, prompt) -> executeSingleCall(
                personaRouter.parsePersona(p),
                prompt,
                complexity,
                sensitive,
                traces
        );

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
            String prompt,
            String complexity,
            boolean sensitive,
            List<CallTrace> traces
    ) {
        String systemPrompt;
        try {
            systemPrompt = personaRouter.systemPrompt(persona.name());
        } catch (IOException ex) {
            throw new IllegalStateException("Falha ao ler arquivo de prompt para " + persona.name(), ex);
        }

        if (sensitive && localWorkerOllamaClient == null) {
            throw new SensitiveDataLocalRequiredException(
                    "Dados sensiveis exigem Ollama local ativo; cliente local indisponivel"
            );
        }

        int estimatedTokens = Math.max(1, (systemPrompt.length() + prompt.length()) / 4);
        Set<String> supportedPrefixes = sensitive
                ? SENSITIVE_LOCAL_PREFIXES
                : (localWorkerOllamaClient != null ? SUPPORTED_ALL_PREFIXES : SUPPORTED_EXTERNAL_PREFIXES);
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
                result = geminiClient.generateWithMetadata(providerName, persona, systemPrompt, prompt);
            } else if (isLocalOllamaProvider(providerName)) {
                if (localWorkerOllamaClient == null) {
                    throw new NoEligibleProviderException("Cliente Ollama local nao habilitado: " + providerName);
                }
                result = localWorkerOllamaClient.generateWithMetadata(providerName, persona, systemPrompt, prompt);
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

    private static String truncateTitle(String message) {
        if (message == null) {
            return null;
        }
        String trimmed = message.trim();
        return trimmed.length() <= 200 ? trimmed : trimmed.substring(0, 200);
    }
}
