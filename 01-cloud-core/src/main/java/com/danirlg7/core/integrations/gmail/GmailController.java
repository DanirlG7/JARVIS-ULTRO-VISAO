package com.danirlg7.core.integrations.gmail;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class GmailController {

    public record TriageRequest(
            @Size(max = 200) String query,
            @Min(1) @Max(15) Integer maxResults
    ) {
    }

    private final GmailTriageService triageService;

    public GmailController(GmailTriageService triageService) {
        this.triageService = triageService;
    }

    @GetMapping("/api/integrations/gmail/status")
    public GmailTriageService.GmailStatusSnapshot status() {
        return triageService.statusSnapshot();
    }

    @PostMapping("/api/integrations/gmail/triage")
    public GmailTriageService.TriageRunResult triage(@RequestBody(required = false) @Valid TriageRequest request) {
        String query = request == null ? null : request.query();
        Integer maxResults = request == null ? null : request.maxResults();
        return triageService.runTriage(query, maxResults);
    }
}
