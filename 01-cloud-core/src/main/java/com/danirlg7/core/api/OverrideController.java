package com.danirlg7.core.api;

import com.danirlg7.core.orchestrator.UserOverride;
import com.danirlg7.core.orchestrator.UserOverrideRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.time.Clock;
import java.time.Instant;
import java.util.List;

@RestController
public class OverrideController {

    public record CreateOverrideRequest(
            @NotBlank @Size(max = 200) String topic,
            @Size(max = 16000) String jarvisAdvice,
            @Size(max = 16000) String ultronWarning,
            @NotBlank @Size(max = 4000) String userChoice,
            Boolean failedLater
    ) {
    }

    public record OverrideResponse(
            Long id,
            String topic,
            String jarvisAdvice,
            String ultronWarning,
            String userChoice,
            boolean failedLater,
            Instant createdAt
    ) {
        static OverrideResponse from(UserOverride entity) {
            return new OverrideResponse(
                    entity.getId(),
                    entity.getTopic(),
                    entity.getJarvisAdvice(),
                    entity.getUltronWarning(),
                    entity.getUserChoice(),
                    entity.isFailedLater(),
                    entity.getCreatedAt()
            );
        }
    }

    private final UserOverrideRepository overrideRepo;
    private final Clock clock;

    public OverrideController(UserOverrideRepository overrideRepo, Clock clock) {
        this.overrideRepo = overrideRepo;
        this.clock = clock;
    }

    @GetMapping("/api/overrides")
    @Transactional(readOnly = true)
    public List<OverrideResponse> listOverrides() {
        return overrideRepo.findTop20ByOrderByCreatedAtDescIdDesc().stream()
                .map(OverrideResponse::from)
                .toList();
    }

    @PostMapping("/api/overrides")
    @Transactional
    public ResponseEntity<OverrideResponse> createOverride(@Valid @RequestBody CreateOverrideRequest request) {
        UserOverride saved = overrideRepo.save(new UserOverride(
                request.topic().trim(),
                trimOrNull(request.jarvisAdvice()),
                trimOrNull(request.ultronWarning()),
                request.userChoice().trim(),
                Boolean.TRUE.equals(request.failedLater()),
                clock.instant()
        ));
        return ResponseEntity.status(HttpStatus.CREATED).body(OverrideResponse.from(saved));
    }

    @PostMapping("/api/overrides/{id}/failed")
    @Transactional
    public OverrideResponse markFailed(@PathVariable("id") Long id) {
        UserOverride override = overrideRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Override nao encontrado"));
        override.setFailedLater(true);
        return OverrideResponse.from(overrideRepo.save(override));
    }

    private static String trimOrNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
