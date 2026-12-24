package com.danirlg7.core.agents.jarvis;

import com.danirlg7.core.agents.shared.SarcasmFlagBridge;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.persona.ContextBlock;
import com.danirlg7.core.persona.ContextBuildRequest;
import com.danirlg7.core.persona.ContextContributor;
import com.danirlg7.core.persona.ContextSensitivity;
import org.springframework.stereotype.Component;

import java.util.Optional;

/**
 * Expoe exclusivamente o booleano flagSarcasmoCirurgico ao J.A.R.V.I.S.,
 * mantendo o historico detalhado de user_overrides isolado no U.L.T.R.O.N.
 */
@Component
public class JarvisSarcasmFlagContributor implements ContextContributor {

    private final SarcasmFlagBridge sarcasmFlagBridge;

    public JarvisSarcasmFlagContributor(SarcasmFlagBridge sarcasmFlagBridge) {
        this.sarcasmFlagBridge = sarcasmFlagBridge;
    }

    @Override
    public String key() {
        return "sarcasm_flag";
    }

    @Override
    public int order() {
        return 50;
    }

    @Override
    public boolean supports(ContextBuildRequest request) {
        return request != null
                && request.includeOperationalContext()
                && !request.debateMode()
                && request.profile() != null
                && request.profile().getPersonaCode() == Persona.JARVIS;
    }

    @Override
    public Optional<ContextBlock> contribute(ContextBuildRequest request) {
        return Optional.of(new ContextBlock(
                key(),
                ContextSensitivity.SAFE_METADATA,
                sarcasmFlagBridge.flagLine(),
                order()
        ));
    }
}
