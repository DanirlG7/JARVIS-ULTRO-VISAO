package com.danirlg7.core.integrations.obsidian;

import com.danirlg7.core.node.LocalWorkerActionClient;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/obsidian")
public class ObsidianController {

    public record WriteNoteRequest(
            @Size(max = 160) String folder,
            @NotBlank @Size(max = 120) String filename,
            @Size(max = 160) String title,
            @NotBlank @Size(max = 60000) String content,
            List<@Size(max = 40) String> tags,
            List<@Size(max = 120) String> wikilinks,
            @Size(max = 30) String mode,
            @Size(max = 120) String sectionHeading,
            @Size(max = 40) String source
    ) {
    }

    public record DailyAppendRequest(
            @Size(max = 120) String heading,
            @NotBlank @Size(max = 30000) String content,
            @Size(max = 10) String date,
            List<@Size(max = 40) String> tags,
            @Size(max = 40) String source
    ) {
    }

    private final ObsidianBridgeService obsidianBridgeService;

    public ObsidianController(ObsidianBridgeService obsidianBridgeService) {
        this.obsidianBridgeService = obsidianBridgeService;
    }

    @GetMapping("/status")
    public ObsidianBridgeService.CombinedStatus status() {
        return obsidianBridgeService.getStatus();
    }

    @GetMapping("/search")
    public ObsidianBridgeService.CombinedSearchResult search(
            @RequestParam("q") @NotBlank @Size(max = 300) String query,
            @RequestParam(value = "limit", required = false) @Min(1) @Max(20) Integer limit,
            @RequestParam(value = "vault", required = false) @Size(max = 80) String vault
    ) {
        return obsidianBridgeService.searchCombined(query, limit, vault);
    }

    @PostMapping("/note")
    public LocalWorkerActionClient.ObsidianWriteResult writeNote(@Valid @RequestBody WriteNoteRequest request) {
        return obsidianBridgeService.writeNote(
                request.folder(),
                request.filename(),
                request.title(),
                request.content(),
                request.tags(),
                request.wikilinks(),
                request.mode(),
                request.sectionHeading(),
                request.source()
        );
    }

    @PostMapping("/daily/append")
    public LocalWorkerActionClient.ObsidianWriteResult appendDaily(@Valid @RequestBody DailyAppendRequest request) {
        return obsidianBridgeService.appendDaily(
                request.heading(),
                request.content(),
                request.date(),
                request.tags(),
                request.source()
        );
    }

    @PostMapping("/reindex")
    @ResponseStatus(HttpStatus.CREATED)
    public ObsidianBridgeService.ReindexEnqueueResult reindexAll() {
        return obsidianBridgeService.enqueueReindexAllVaults();
    }

    @PostMapping("/sync-brain")
    public ObsidianBridgeService.BrainSyncResult syncBrain() {
        return obsidianBridgeService.syncBrainMemoryToObsidian();
    }
}
