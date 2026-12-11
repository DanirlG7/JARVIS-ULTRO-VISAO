package com.danirlg7.core.api;

import com.danirlg7.core.persona.PersonaProfile;
import com.danirlg7.core.persona.PersonaProfileService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

@RestController
public class PersonaController {

    public record PersonaProfileResponse(
            Long id,
            String slug,
            String personaCode,
            String displayName,
            String subtitle,
            String accentTheme,
            String systemPrompt,
            BigDecimal temperature,
            Integer maxOutputTokens,
            String defaultComplexity,
            boolean sensitiveByDefault,
            String tone,
            String verbosity,
            String sarcasmLevel,
            String addressing,
            String userContext,
            boolean active,
            Instant updatedAt
    ) {
        static PersonaProfileResponse from(PersonaProfile entity) {
            return new PersonaProfileResponse(
                    entity.getId(),
                    entity.getSlug(),
                    entity.getPersonaCode().name(),
                    entity.getDisplayName(),
                    entity.getSubtitle(),
                    entity.getAccentTheme(),
                    entity.getSystemPrompt(),
                    entity.getTemperature(),
                    entity.getMaxOutputTokens(),
                    entity.getDefaultComplexity(),
                    entity.isSensitiveByDefault(),
                    entity.getTone(),
                    entity.getVerbosity(),
                    entity.getSarcasmLevel(),
                    entity.getAddressing(),
                    entity.getUserContext(),
                    entity.isActive(),
                    entity.getUpdatedAt()
            );
        }
    }

    public record UpdatePersonaProfileRequest(
            @NotBlank @Size(max = 80) String displayName,
            @NotBlank @Size(max = 160) String subtitle,
            @NotBlank @Size(max = 32) String accentTheme,
            @NotBlank @Size(max = 12000) String systemPrompt,
            @NotNull @DecimalMin("0.00") @DecimalMax("2.00") BigDecimal temperature,
            @NotNull @Min(64) @Max(8192) Integer maxOutputTokens,
            @NotBlank @Size(max = 20) String defaultComplexity,
            Boolean sensitiveByDefault,
            @NotBlank @Size(max = 120) String tone,
            @NotBlank @Size(max = 20) String verbosity,
            @NotBlank @Size(max = 20) String sarcasmLevel,
            @NotBlank @Size(max = 80) String addressing,
            @NotBlank @Size(max = 8000) String userContext,
            Boolean active
    ) {
    }

    private final PersonaProfileService profileService;

    public PersonaController(PersonaProfileService profileService) {
        this.profileService = profileService;
    }

    @GetMapping("/api/personas")
    public List<PersonaProfileResponse> listPersonas() {
        return profileService.listProfiles().stream()
                .map(PersonaProfileResponse::from)
                .toList();
    }

    @GetMapping("/api/personas/{slug}")
    public PersonaProfileResponse getPersona(@PathVariable("slug") String slug) {
        return PersonaProfileResponse.from(profileService.getBySlug(slug));
    }

    @PutMapping("/api/personas/{slug}")
    public PersonaProfileResponse updatePersona(
            @PathVariable("slug") String slug,
            @Valid @RequestBody UpdatePersonaProfileRequest request
    ) {
        PersonaProfile updated = profileService.updateProfile(
                slug,
                new PersonaProfileService.UpdateProfileCommand(
                        request.displayName(),
                        request.subtitle(),
                        request.accentTheme(),
                        request.systemPrompt(),
                        request.temperature(),
                        request.maxOutputTokens(),
                        request.defaultComplexity(),
                        request.sensitiveByDefault(),
                        request.tone(),
                        request.verbosity(),
                        request.sarcasmLevel(),
                        request.addressing(),
                        request.userContext(),
                        request.active()
                )
        );
        return PersonaProfileResponse.from(updated);
    }

    @PostMapping("/api/personas/{slug}/reset")
    public PersonaProfileResponse resetPersona(@PathVariable("slug") String slug) {
        return PersonaProfileResponse.from(profileService.resetProfile(slug));
    }
}
