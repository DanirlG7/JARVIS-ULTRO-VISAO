package com.danirlg7.core.persona;

import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.orchestrator.PersonaRouter;
import org.springframework.stereotype.Component;

import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Resolve a persona alvo do turno mantendo continuidade de conversa.
 * Quando allowHandoff=true, permite acionar @ultron, @visao ou @jarvis no mesmo fio.
 */
@Component
public class UnifiedPersonaResolver {

    private static final Pattern ULTRON_MENTION = Pattern.compile(
            "(^|\\s)@ultron\\b|\\b(chama|chamar|peca|pede|ajuda)\\s+(o|do|pro|ao)\\s+ultron\\b",
            Pattern.CASE_INSENSITIVE
    );
    private static final Pattern VISAO_MENTION = Pattern.compile(
            "(^|\\s)@visao\\b|\\b(chama|chamar|peca|pede|sintese)\\s+(o|da|do|pro|ao)\\s+visao\\b",
            Pattern.CASE_INSENSITIVE
    );
    private static final Pattern JARVIS_MENTION = Pattern.compile(
            "(^|\\s)@jarvis\\b|\\b(volta|voltar|chama|chamar)\\s+(o|pro)\\s+jarvis\\b",
            Pattern.CASE_INSENSITIVE
    );

    private final PersonaRouter personaRouter;

    public UnifiedPersonaResolver(PersonaRouter personaRouter) {
        this.personaRouter = personaRouter;
    }

    public Persona resolve(String rawPersona, String message, boolean allowHandoff) {
        Persona requested;
        if (rawPersona == null || rawPersona.isBlank() || "AUTO".equalsIgnoreCase(rawPersona.trim())) {
            requested = Persona.JARVIS;
        } else {
            requested = personaRouter.parsePersona(rawPersona);
        }

        if (!allowHandoff || message == null || message.isBlank()) {
            return requested;
        }

        String normalized = message.trim().toLowerCase(Locale.ROOT);
        if (ULTRON_MENTION.matcher(normalized).find()) {
            return Persona.ULTRON;
        }
        if (VISAO_MENTION.matcher(normalized).find()) {
            return Persona.VISAO;
        }
        if (JARVIS_MENTION.matcher(normalized).find()) {
            return Persona.JARVIS;
        }
        return requested;
    }
}
