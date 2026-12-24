package com.danirlg7.core.agents.shared;

import com.danirlg7.core.orchestrator.UserOverride;
import com.danirlg7.core.orchestrator.UserOverrideRepository;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Ponte controlada minima entre o historico de user_overrides (dono: U.L.T.R.O.N.)
 * e o sinal booleano de sarcasmo cirurgico consumido pelo J.A.R.V.I.S.
 * Evita vazar temas, escolhas ou detalhes de overrides para fora do U.L.T.R.O.N.
 */
@Component
public class SarcasmFlagBridge {

    private final UserOverrideRepository overrideRepo;

    public SarcasmFlagBridge(UserOverrideRepository overrideRepo) {
        this.overrideRepo = overrideRepo;
    }

    public boolean isSurgicalSarcasmActive() {
        List<UserOverride> overrides = overrideRepo.findTop5ByOrderByCreatedAtDesc();
        return overrides.stream().anyMatch(UserOverride::isFailedLater);
    }

    public String flagLine() {
        return "flagSarcasmoCirurgico=" + (isSurgicalSarcasmActive() ? "ATIVO" : "INATIVO");
    }
}
