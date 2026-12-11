package com.danirlg7.core.persona;

public record ContextBuildRequest(
        PersonaProfile profile,
        Long conversationId,
        String currentMessage,
        boolean sensitiveAllowed,
        boolean includeOperationalContext
) {
}
