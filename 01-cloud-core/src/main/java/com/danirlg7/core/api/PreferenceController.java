package com.danirlg7.core.api;

import com.danirlg7.core.persona.UserPreference;
import com.danirlg7.core.persona.UserPreferenceService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/preferences")
public class PreferenceController {

    public record SavePreferenceRequest(
            @NotBlank @Size(max = 80) String prefKey,
            @Size(max = 40) String category,
            @NotBlank @Size(max = 1200) String prefValue,
            @Size(max = 30) String source,
            @DecimalMin("0.00") @DecimalMax("1.00") BigDecimal confidence,
            Boolean sensitive,
            Boolean active
    ) {
    }

    public record TogglePreferenceRequest(boolean active) {
    }

    public record PreferenceView(
            Long id,
            String prefKey,
            String category,
            String prefValue,
            String source,
            BigDecimal confidence,
            int reinforcementCount,
            boolean sensitive,
            boolean active,
            Instant lastUsedAt,
            Instant createdAt,
            Instant updatedAt
    ) {
        public static PreferenceView from(UserPreference p) {
            return new PreferenceView(
                    p.getId(),
                    p.getPrefKey(),
                    p.getCategory(),
                    p.getPrefValue(),
                    p.getSource(),
                    p.getConfidence(),
                    p.getReinforcementCount(),
                    p.isSensitive(),
                    p.isActive(),
                    p.getLastUsedAt(),
                    p.getCreatedAt(),
                    p.getUpdatedAt()
            );
        }
    }

    private final UserPreferenceService preferenceService;

    public PreferenceController(UserPreferenceService preferenceService) {
        this.preferenceService = preferenceService;
    }

    @GetMapping
    public List<PreferenceView> listPreferences() {
        return preferenceService.listAll().stream().map(PreferenceView::from).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public PreferenceView upsertPreference(@Valid @RequestBody SavePreferenceRequest request) {
        UserPreference saved = preferenceService.upsert(new UserPreferenceService.SavePreferenceCommand(
                request.prefKey(),
                request.category(),
                request.prefValue(),
                request.source(),
                request.confidence(),
                request.sensitive(),
                request.active()
        ));
        return PreferenceView.from(saved);
    }

    @PatchMapping("/{id}/active")
    public PreferenceView toggleActive(
            @PathVariable("id") Long id,
            @RequestBody TogglePreferenceRequest request
    ) {
        return PreferenceView.from(preferenceService.setActive(id, request.active()));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deletePreference(@PathVariable("id") Long id) {
        preferenceService.delete(id);
    }
}
