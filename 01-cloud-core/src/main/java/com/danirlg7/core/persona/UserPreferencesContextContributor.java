package com.danirlg7.core.persona;

import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;

@Component
public class UserPreferencesContextContributor implements ContextContributor {

    private final UserPreferenceService preferenceService;

    public UserPreferencesContextContributor(UserPreferenceService preferenceService) {
        this.preferenceService = preferenceService;
    }

    @Override
    public String key() {
        return "user_preferences";
    }

    @Override
    public int order() {
        return 35;
    }

    @Override
    public boolean supports(ContextBuildRequest request) {
        return request != null && request.profile() != null;
    }

    @Override
    public Optional<ContextBlock> contribute(ContextBuildRequest request) {
        List<UserPreference> prefs = preferenceService.listActive(request.sensitiveAllowed());
        if (prefs.isEmpty()) {
            return Optional.empty();
        }
        StringBuilder sb = new StringBuilder();
        sb.append("<preferencias_aprendidas_usuario>\n");
        sb.append("Aplique estas preferencias automaticamente sem ficar perguntando toda hora:\n");
        prefs.stream().limit(12).forEach(pref -> sb.append("- [")
                .append(pref.getCategory())
                .append(" | ")
                .append(pref.getPrefKey())
                .append("] ")
                .append(pref.getPrefValue())
                .append(" (fonte=").append(pref.getSource())
                .append(", confianca=").append(pref.getConfidence())
                .append(", reforcos=").append(pref.getReinforcementCount())
                .append(")\n"));
        sb.append("</preferencias_aprendidas_usuario>");
        return Optional.of(new ContextBlock(key(), ContextSensitivity.SAFE_METADATA, sb.toString(), order()));
    }
}
