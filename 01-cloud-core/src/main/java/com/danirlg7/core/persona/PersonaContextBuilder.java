package com.danirlg7.core.persona;

import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.orchestrator.ChatMessage;
import com.danirlg7.core.orchestrator.ChatMessageRepository;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

/**
 * Monta o system_prompt blindado (perfil editavel + ficha user_context + blocos SPI filtrados por sensibilidade)
 * e o prompt de conversa com memoria multi-turno de chat_messages.
 */
@Service
public class PersonaContextBuilder {

    private static final int MAX_HISTORY_MESSAGES = 10;
    private static final int MAX_HISTORY_CHARS = 6000;
    private static final int MAX_SINGLE_MESSAGE_CHARS = 1200;

    private final List<ContextContributor> contributors;
    private final ChatMessageRepository messageRepo;

    public PersonaContextBuilder(
            List<ContextContributor> contributors,
            ChatMessageRepository messageRepo
    ) {
        this.contributors = contributors == null ? List.of() : List.copyOf(contributors);
        this.messageRepo = messageRepo;
    }

    public String buildSystemPrompt(
            PersonaProfile profile,
            Long conversationId,
            String currentMessage,
            boolean sensitiveAllowed,
            boolean includeOperationalContext
    ) {
        StringBuilder sb = new StringBuilder();
        sb.append(profile.getSystemPrompt().trim());

        sb.append("\n\n[PARAMETROS_DE_ESTILO]\n")
                .append("Tom: ").append(sanitizeInline(profile.getTone(), 120)).append('\n')
                .append("Verbosidade: ").append(sanitizeInline(profile.getVerbosity(), 20)).append('\n')
                .append("Nivel de sarcasmo: ").append(sanitizeInline(profile.getSarcasmLevel(), 20)).append('\n')
                .append("Tratamento ao usuario: ").append(sanitizeInline(profile.getAddressing(), 80));

        if (profile.getUserContext() != null && !profile.getUserContext().isBlank()) {
            sb.append("\n\n[FICHA_DE_CONTEXTO_DO_USUARIO]\n")
                    .append(stripControlTags(profile.getUserContext().trim()));
        }

        if (includeOperationalContext) {
            ContextBuildRequest req = new ContextBuildRequest(profile, conversationId, currentMessage, sensitiveAllowed, true);
            List<ContextBlock> blocks = contributors.stream()
                    .sorted(Comparator.comparingInt(ContextContributor::order))
                    .filter(c -> c.supports(req))
                    .map(c -> c.contribute(req))
                    .flatMap(Optional::stream)
                    .filter(block -> sensitiveAllowed || block.sensitivity() == ContextSensitivity.SAFE_METADATA)
                    .toList();

            if (!blocks.isEmpty()) {
                sb.append("\n\n<dados_operacionais_somente_leitura>");
                for (ContextBlock block : blocks) {
                    sb.append("\n[").append(block.key()).append("]\n")
                            .append(stripControlTags(block.content()));
                }
                sb.append("\n</dados_operacionais_somente_leitura>");
            }
        }

        return sb.toString();
    }

    public String buildUserPromptWithMemory(Long conversationId, Persona currentPersona, String currentMessage) {
        if (conversationId == null) {
            return currentMessage;
        }
        List<ChatMessage> recentDesc = messageRepo.findTop10ByConversationIdOrderByCreatedAtDescIdDesc(conversationId);
        if (recentDesc == null || recentDesc.isEmpty()) {
            return currentMessage;
        }

        List<ChatMessage> chronological = new ArrayList<>(recentDesc);
        Collections.reverse(chronological);

        List<String> formattedTurns = new ArrayList<>();
        int totalChars = 0;
        for (int i = chronological.size() - 1; i >= 0; i--) {
            ChatMessage msg = chronological.get(i);
            String speaker = "user".equalsIgnoreCase(msg.getRole())
                    ? "DANIEL"
                    : (msg.getPersona() == null || msg.getPersona().isBlank() ? "ASSISTENTE" : msg.getPersona().trim());
            String content = sanitizeHistoryMessage(msg.getContent(), MAX_SINGLE_MESSAGE_CHARS);
            String line = "[" + speaker + "]: " + content;
            if (totalChars + line.length() > MAX_HISTORY_CHARS) {
                break;
            }
            formattedTurns.add(line);
            totalChars += line.length() + 1;
            if (formattedTurns.size() >= MAX_HISTORY_MESSAGES) {
                break;
            }
        }

        if (formattedTurns.isEmpty()) {
            return currentMessage;
        }
        Collections.reverse(formattedTurns);

        StringBuilder sb = new StringBuilder();
        sb.append("<historico_conversa_somente_leitura>\n");
        for (String turn : formattedTurns) {
            sb.append(turn).append('\n');
        }
        sb.append("</historico_conversa_somente_leitura>\n\n")
                .append("[MENSAGEM_ATUAL_PARA_")
                .append(currentPersona.name())
                .append("]:\n")
                .append(currentMessage);
        return sb.toString();
    }

    public static String sanitizeInline(String raw, int maxLen) {
        if (raw == null) {
            return "";
        }
        String clean = stripControlTags(raw)
                .replace('\r', ' ')
                .replace('\n', ' ')
                .replaceAll("\\s+", " ")
                .trim();
        if (clean.length() > maxLen) {
            return clean.substring(0, maxLen) + "...";
        }
        return clean;
    }

    private static String sanitizeHistoryMessage(String raw, int maxLen) {
        if (raw == null) {
            return "";
        }
        String clean = stripControlTags(raw)
                .replace('\r', ' ')
                .replace('\n', ' ')
                .trim();
        if (clean.length() > maxLen) {
            return clean.substring(0, maxLen) + "...";
        }
        return clean;
    }

    private static String stripControlTags(String raw) {
        return raw
                .replace("<dados_operacionais_somente_leitura>", "")
                .replace("</dados_operacionais_somente_leitura>", "")
                .replace("<historico_conversa_somente_leitura>", "")
                .replace("</historico_conversa_somente_leitura>", "");
    }
}
