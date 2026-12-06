package com.danirlg7.core.persona;

import java.util.Optional;

/**
 * SPI plugavel para injetar blocos de contexto no cerebro das personas.
 * Cada implementacao declara seu nivel de sensibilidade (SAFE_METADATA vs SENSITIVE_LOCAL_ONLY).
 */
public interface ContextContributor {

    String key();

    int order();

    boolean supports(ContextBuildRequest request);

    Optional<ContextBlock> contribute(ContextBuildRequest request);
}
