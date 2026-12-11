package com.danirlg7.core.persona;

import com.danirlg7.core.orchestrator.UserOverride;
import com.danirlg7.core.orchestrator.UserOverrideRepository;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;

@Component
public class OverridesContextContributor implements ContextContributor {

    private final UserOverrideRepository overrideRepo;

    public OverridesContextContributor(UserOverrideRepository overrideRepo) {
        this.overrideRepo = overrideRepo;
    }

    @Override
    public String key() {
        return "user_overrides";
    }

    @Override
    public int order() {
        return 50;
    }

    @Override
    public boolean supports(ContextBuildRequest request) {
        return request != null && request.includeOperationalContext();
    }

    @Override
    public Optional<ContextBlock> contribute(ContextBuildRequest request) {
        List<UserOverride> overrides = overrideRepo.findTop5ByOrderByCreatedAtDesc();
        long failedCount = overrides.stream().filter(UserOverride::isFailedLater).count();
        boolean triggerSarcasm = !overrides.isEmpty();

        StringBuilder sb = new StringBuilder();
        sb.append(String.format(
                "Historico de excecoes (user_overrides recentes): total=%d, falharamDepois=%d | flagSarcasmoCirurgico=%s",
                overrides.size(),
                failedCount,
                triggerSarcasm ? "ATIVO" : "INATIVO"
        ));

        if (!request.sensitiveAllowed() || overrides.isEmpty()) {
            return Optional.of(new ContextBlock(key(), ContextSensitivity.SAFE_METADATA, sb.toString(), order()));
        }

        for (UserOverride ov : overrides) {
            sb.append("\n- Tema: ")
                    .append(PersonaContextBuilder.sanitizeInline(ov.getTopic(), 120))
                    .append(" | Escolha: ")
                    .append(PersonaContextBuilder.sanitizeInline(ov.getUserChoice(), 120))
                    .append(" | Falhou: ")
                    .append(ov.isFailedLater() ? "SIM" : "NAO");
        }
        return Optional.of(new ContextBlock(key(), ContextSensitivity.SENSITIVE_LOCAL_ONLY, sb.toString(), order()));
    }
}
