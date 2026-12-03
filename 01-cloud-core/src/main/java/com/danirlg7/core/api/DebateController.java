package com.danirlg7.core.api;

import com.danirlg7.core.orchestrator.AiExecutionService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
public class DebateController {

    public record DebateRequest(
            @NotBlank @Size(max = 8000) String idea,
            @Size(max = 8000) String pastOverrides,
            @Size(max = 20) String complexity,
            Boolean sensitive
    ) {
    }

    public record DebateResponse(
            String optionA,
            String optionB,
            String synthesis,
            int callsCount,
            List<String> providersUsed,
            int totalTokensIn,
            int totalTokensOut,
            boolean burnRateAlert,
            List<String> warnings
    ) {
    }

    private final AiExecutionService executionService;

    public DebateController(AiExecutionService executionService) {
        this.executionService = executionService;
    }

    @PostMapping("/api/debate")
    public DebateResponse debate(@Valid @RequestBody DebateRequest request) {
        AiExecutionService.DebateCommandResult result = executionService.debate(
                request.idea(),
                request.pastOverrides(),
                request.complexity(),
                Boolean.TRUE.equals(request.sensitive())
        );
        return new DebateResponse(
                result.optionA(),
                result.optionB(),
                result.synthesis(),
                result.callsCount(),
                result.providersUsed(),
                result.totalTokensIn(),
                result.totalTokensOut(),
                result.burnRateAlert(),
                result.warnings()
        );
    }
}
