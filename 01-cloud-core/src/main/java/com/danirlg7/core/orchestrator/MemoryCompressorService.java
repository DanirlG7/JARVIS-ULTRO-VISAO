package com.danirlg7.core.orchestrator;

import com.danirlg7.core.ai.AiCallOptions;
import com.danirlg7.core.ai.AiGenerationResult;
import com.danirlg7.core.ai.AiProviderException;
import com.danirlg7.core.ai.GeminiClient;
import com.danirlg7.core.ai.LocalWorkerOllamaClient;
import com.danirlg7.core.ai.OpenAiCompatibleClient;
import com.danirlg7.core.api.ResourceNotFoundException;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.finops.ResourceQuotaGovernor;
import com.danirlg7.core.finops.RoutingDecision;
import com.danirlg7.core.finops.RoutingRequest;
import com.danirlg7.core.integrations.obsidian.ObsidianBridgeService;
import com.danirlg7.core.persona.PersonaContextBuilder;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * Compressor de memoria de longo prazo (especialmente V.I.S.A.O.) que condensa mensagens antigas
 * em ate 5 topicos objetivos na coluna chat_conversations.compressed_summary.
 * ADR-011 ponto 5: conversas marcadas como contains_sensitive=true jamais usam FREE_POOL.
 */
@Service
public class MemoryCompressorService {

    private static final Logger log = LoggerFactory.getLogger(MemoryCompressorService.class);
    private static final int AUTO_THRESHOLD_MESSAGES = 12;
    private static final int KEEP_RECENT_AUTO = 8;
    private static final int KEEP_RECENT_MANUAL = 4;
    private static final int MAX_SUMMARY_CHARS = 2400;

    private static final String COMPRESSION_SYSTEM_PROMPT = """
            Voce e o modulo V.I.S.A.O. de compressao de memoria continua.
            Sintetize a memoria anterior e os turnos antigos em NO MAXIMO 5 topicos curtos e objetivos em portugues.
            Preserva decisoes, prazos, preferencias e fatos concretos. Nao inclua saudacoes nem invente fatos.
            """;

    public record CompressionResult(
            Long conversationId,
            int totalMessages,
            int compressedMessagesCount,
            Long compressedUpToMessageId,
            String compressedSummary,
            boolean containsSensitive,
            String mode
    ) {
    }

    private final ChatConversationRepository conversationRepo;
    private final ChatMessageRepository messageRepo;
    private final LocalWorkerOllamaClient ollamaClient;
    private final GeminiClient geminiClient;
    private final OpenAiCompatibleClient openAiCompatibleClient;
    private final ResourceQuotaGovernor governor;
    private final ObsidianBridgeService obsidianBridgeService;

    public MemoryCompressorService(
            ChatConversationRepository conversationRepo,
            ChatMessageRepository messageRepo,
            LocalWorkerOllamaClient ollamaClient,
            GeminiClient geminiClient,
            OpenAiCompatibleClient openAiCompatibleClient,
            ResourceQuotaGovernor governor
    ) {
        this(conversationRepo, messageRepo, ollamaClient, geminiClient, openAiCompatibleClient, governor, null);
    }

    @Autowired
    public MemoryCompressorService(
            ChatConversationRepository conversationRepo,
            ChatMessageRepository messageRepo,
            LocalWorkerOllamaClient ollamaClient,
            GeminiClient geminiClient,
            OpenAiCompatibleClient openAiCompatibleClient,
            ResourceQuotaGovernor governor,
            ObsidianBridgeService obsidianBridgeService
    ) {
        this.conversationRepo = conversationRepo;
        this.messageRepo = messageRepo;
        this.ollamaClient = ollamaClient;
        this.geminiClient = geminiClient;
        this.openAiCompatibleClient = openAiCompatibleClient;
        this.governor = governor;
        this.obsidianBridgeService = obsidianBridgeService;
    }

    public MemoryCompressorService(
            ChatConversationRepository conversationRepo,
            ChatMessageRepository messageRepo
    ) {
        this(conversationRepo, messageRepo, null, null, null, null, null);
    }

    @Transactional
    public Optional<CompressionResult> compressIfNeeded(Long conversationId) {
        if (conversationId == null) {
            return Optional.empty();
        }
        ChatConversation conversation = conversationRepo.findById(conversationId).orElse(null);
        if (conversation == null) {
            return Optional.empty();
        }
        List<ChatMessage> allMessages = messageRepo.findByConversationIdOrderByCreatedAtAscIdAsc(conversationId);
        if (allMessages.size() <= AUTO_THRESHOLD_MESSAGES) {
            return Optional.empty();
        }
        return Optional.of(performCompression(conversation, allMessages, KEEP_RECENT_AUTO));
    }

    @Transactional
    public CompressionResult compressConversationNow(Long conversationId) {
        ChatConversation conversation = conversationRepo.findById(conversationId)
                .orElseThrow(() -> new ResourceNotFoundException("Conversa nao encontrada"));
        List<ChatMessage> allMessages = messageRepo.findByConversationIdOrderByCreatedAtAscIdAsc(conversationId);
        int keepTail = allMessages.size() > KEEP_RECENT_MANUAL + 2 ? KEEP_RECENT_MANUAL : 0;
        return performCompression(conversation, allMessages, keepTail);
    }

    private CompressionResult performCompression(
            ChatConversation conversation,
            List<ChatMessage> allMessages,
            int keepTailCount
    ) {
        int cutoffIndex = Math.max(0, allMessages.size() - keepTailCount);
        Long alreadyUpTo = conversation.getCompressedUpToMessageId();
        List<ChatMessage> toCompress = allMessages.subList(0, cutoffIndex).stream()
                .filter(m -> alreadyUpTo == null || (m.getId() != null && m.getId() > alreadyUpTo))
                .toList();

        if (toCompress.isEmpty()) {
            return new CompressionResult(
                    conversation.getId(),
                    allMessages.size(),
                    0,
                    alreadyUpTo,
                    conversation.getCompressedSummary() == null ? "" : conversation.getCompressedSummary(),
                    conversation.isContainsSensitive(),
                    "NO_OP"
            );
        }

        String previousSummary = conversation.getCompressedSummary();
        String sourceText = buildSourceExcerpt(previousSummary, toCompress);
        AiSynthesis synthesis = synthesizeSummary(sourceText, conversation.isContainsSensitive(), previousSummary, toCompress);

        Long newUpToId = toCompress.getLast().getId();
        conversation.setCompressedSummary(truncate(synthesis.summary(), MAX_SUMMARY_CHARS));
        if (newUpToId != null) {
            conversation.setCompressedUpToMessageId(newUpToId);
        }
        conversationRepo.save(conversation);
        if (obsidianBridgeService != null) {
            obsidianBridgeService.mirrorCompressedMemoryNonBlocking(conversation);
        }

        return new CompressionResult(
                conversation.getId(),
                allMessages.size(),
                toCompress.size(),
                conversation.getCompressedUpToMessageId(),
                conversation.getCompressedSummary(),
                conversation.isContainsSensitive(),
                synthesis.mode()
        );
    }

    private record AiSynthesis(String summary, String mode) {
    }

    private AiSynthesis synthesizeSummary(
            String sourceExcerpt,
            boolean containsSensitive,
            String previousSummary,
            List<ChatMessage> batch
    ) {
        if (ollamaClient != null && governor != null && governor.isLocalNodeOnline()) {
            try {
                AiGenerationResult localResult = ollamaClient.generateWithMetadata(
                        LocalWorkerOllamaClient.LOCAL_CHAT_PROVIDER,
                        Persona.VISAO,
                        COMPRESSION_SYSTEM_PROMPT,
                        sourceExcerpt,
                        new AiCallOptions(0.2, 420)
                );
                if (localResult != null) {
                    governor.recordExecution(
                            LocalWorkerOllamaClient.LOCAL_CHAT_PROVIDER,
                            Persona.VISAO,
                            localResult.tokensIn(),
                            localResult.tokensOut(),
                            localResult.latencyMs(),
                            localResult.attemptCount(),
                            localResult.httpStatus(),
                            localResult.rateLimited429Count()
                    );
                    if (localResult.content() != null && !localResult.content().isBlank()) {
                        return new AiSynthesis(localResult.content().trim(), "LOCAL_OLLAMA");
                    }
                }
            } catch (AiProviderException ex) {
                governor.recordExecution(
                        LocalWorkerOllamaClient.LOCAL_CHAT_PROVIDER,
                        Persona.VISAO,
                        0,
                        0,
                        ex.getLatencyMs(),
                        ex.getAttemptCount(),
                        ex.getHttpStatus(),
                        ex.getRateLimited429Count()
                );
                log.debug("Ollama local indisponivel para compressao: {}", ex.getMessage());
            }
        }

        if (!containsSensitive && governor != null) {
            try {
                Set<String> prefixes = new LinkedHashSet<>();
                if (geminiClient != null) {
                    prefixes.add("google:");
                }
                if (openAiCompatibleClient != null) {
                    prefixes.add("groq:");
                }
                if (ollamaClient != null) {
                    prefixes.add("ollama-");
                }
                int estimatedTokens = Math.max(1, sourceExcerpt.length() / 4);
                RoutingDecision decision = governor.selectRouting(
                        RoutingRequest.of("LOW", false, estimatedTokens, 1, prefixes)
                );
                String provider = decision.providerName();
                if (!ResourceQuotaGovernor.MANUAL_HANDOFF_PROVIDER.equals(provider)
                        && !provider.startsWith("ollama-")) {
                    AiGenerationResult cloudResult = null;
                    AiCallOptions opts = new AiCallOptions(0.2, 420);
                    if (provider.startsWith("google:") && geminiClient != null) {
                        cloudResult = geminiClient.generateWithMetadata(provider, Persona.VISAO, COMPRESSION_SYSTEM_PROMPT, sourceExcerpt, opts);
                    } else if (openAiCompatibleClient != null && (provider.startsWith("groq:") || provider.startsWith("openai:"))) {
                        cloudResult = openAiCompatibleClient.generateWithMetadata(provider, Persona.VISAO, COMPRESSION_SYSTEM_PROMPT, sourceExcerpt, opts);
                    }
                    if (cloudResult != null && cloudResult.content() != null && !cloudResult.content().isBlank()) {
                        governor.recordExecution(
                                provider,
                                Persona.VISAO,
                                cloudResult.tokensIn(),
                                cloudResult.tokensOut(),
                                cloudResult.latencyMs(),
                                cloudResult.attemptCount(),
                                cloudResult.httpStatus(),
                                cloudResult.rateLimited429Count()
                        );
                        return new AiSynthesis(cloudResult.content().trim(), provider);
                    }
                }
            } catch (RuntimeException ex) {
                log.debug("Fallback para compressao deterministica apos indisponibilidade de provider: {}", ex.getMessage());
            }
        }

        return new AiSynthesis(compressDeterministically(previousSummary, batch), "DETERMINISTIC_EXTRACTIVE");
    }

    private static String buildSourceExcerpt(String previousSummary, List<ChatMessage> batch) {
        StringBuilder sb = new StringBuilder();
        if (previousSummary != null && !previousSummary.isBlank()) {
            sb.append("MEMORIA_ANTERIOR:\n").append(previousSummary.trim()).append("\n\n");
        }
        sb.append("NOVOS_TURNOS_PARA_COMPRIMIR:\n");
        for (ChatMessage msg : batch) {
            String speaker = "user".equalsIgnoreCase(msg.getRole())
                    ? "DANIEL"
                    : (msg.getPersona() == null || msg.getPersona().isBlank() ? "ASSISTENTE" : msg.getPersona().trim());
            sb.append("- ").append(speaker).append(": ")
                    .append(PersonaContextBuilder.sanitizeInline(msg.getContent(), 260))
                    .append('\n');
        }
        return sb.toString();
    }

    static String compressDeterministically(String previousSummary, List<ChatMessage> batch) {
        StringBuilder sb = new StringBuilder();
        if (previousSummary != null && !previousSummary.isBlank()) {
            for (String line : previousSummary.split("\\r?\\n")) {
                String trimmed = line.trim();
                if (!trimmed.isBlank()) {
                    sb.append(trimmed).append('\n');
                }
            }
        }
        int added = 0;
        for (int i = batch.size() - 1; i >= 0 && added < 5; i--) {
            ChatMessage msg = batch.get(i);
            String speaker = "user".equalsIgnoreCase(msg.getRole())
                    ? "Daniel"
                    : (msg.getPersona() == null || msg.getPersona().isBlank() ? "Sistema" : msg.getPersona().trim());
            sb.append("- ").append(speaker).append(": ")
                    .append(PersonaContextBuilder.sanitizeInline(msg.getContent(), 220))
                    .append('\n');
            added++;
        }
        List<String> lines = sb.toString().lines()
                .filter(l -> !l.isBlank())
                .toList();
        int from = Math.max(0, lines.size() - 5);
        return String.join("\n", lines.subList(from, lines.size()));
    }

    private static String truncate(String value, int maxLen) {
        if (value == null) {
            return "";
        }
        String trimmed = value.trim();
        return trimmed.length() <= maxLen ? trimmed : trimmed.substring(0, maxLen).trim();
    }
}
