package com.danirlg7.core.api;

import com.danirlg7.core.orchestrator.AiExecutionService;
import com.danirlg7.core.orchestrator.ControlledToolExecutor;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
public class AskController {

    public record AskRequest(
            @NotBlank @Size(max = 20) String persona,
            @NotBlank @Size(max = 16000) String message,
            @Size(max = 20) String complexity,
            Boolean sensitive,
            Long conversationId,
            Boolean allowPersonaHandoff,
            Boolean useRag
    ) {
        public AskRequest(
                String persona,
                String message,
                String complexity,
                Boolean sensitive,
                Long conversationId,
                Boolean allowPersonaHandoff
        ) {
            this(persona, message, complexity, sensitive, conversationId, allowPersonaHandoff, null);
        }
    }

    public record AskResponse(
            Long conversationId,
            String persona,
            String provider,
            String reply,
            int tokensIn,
            int tokensOut,
            int latencyMs,
            boolean burnRateAlert,
            String warning,
            List<ControlledToolExecutor.ExecutedAction> actionsExecuted
    ) {
    }

    private final AiExecutionService executionService;

    public AskController(AiExecutionService executionService) {
        this.executionService = executionService;
    }

    @PostMapping("/api/ask")
    public AskResponse ask(@Valid @RequestBody AskRequest request) {
        AiExecutionService.AskCommandResult result = executionService.ask(
                request.persona(),
                request.message(),
                request.complexity(),
                Boolean.TRUE.equals(request.sensitive()),
                request.conversationId(),
                Boolean.TRUE.equals(request.allowPersonaHandoff()),
                request.useRag()
        );
        return new AskResponse(
                result.conversationId(),
                result.persona(),
                result.provider(),
                result.reply(),
                result.tokensIn(),
                result.tokensOut(),
                result.latencyMs(),
                result.burnRateAlert(),
                result.warning(),
                result.actionsExecuted()
        );
    }
}
