package com.danirlg7.core.persona;

public record ContextBuildRequest(
        PersonaProfile profile,
        Long conversationId,
        String currentMessage,
        boolean sensitiveAllowed,
        boolean includeOperationalContext,
        boolean toolsEnabled,
        Boolean useRag,
        boolean debateMode
) {
    public ContextBuildRequest(
            PersonaProfile profile,
            Long conversationId,
            String currentMessage,
            boolean sensitiveAllowed,
            boolean includeOperationalContext,
            boolean toolsEnabled,
            Boolean useRag
    ) {
        this(
                profile,
                conversationId,
                currentMessage,
                sensitiveAllowed,
                includeOperationalContext,
                toolsEnabled,
                useRag,
                false
        );
    }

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
                null,
                false
        );
    }
}
