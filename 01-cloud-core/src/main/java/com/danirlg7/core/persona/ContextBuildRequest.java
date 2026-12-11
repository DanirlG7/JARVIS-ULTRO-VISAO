package com.danirlg7.core.persona;

public record ContextBuildRequest(
        PersonaProfile profile,
        Long conversationId,
        String currentMessage,
        boolean sensitiveAllowed,
        boolean includeOperationalContext,
        boolean toolsEnabled,
        Boolean useRag
) {
    public ContextBuildRequest(
            PersonaProfile profile,
            Long conversationId,
            String currentMessage,
            boolean sensitiveAllowed,
            boolean includeOperationalContext
    ) {
        this(
                profile,
                conversationId,
                currentMessage,
                sensitiveAllowed,
                includeOperationalContext,
                includeOperationalContext,
                null
        );
    }
}
