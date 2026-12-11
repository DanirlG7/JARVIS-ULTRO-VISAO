package com.danirlg7.core.rag;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/rag")
public class RagController {

    private final KnowledgeRagService ragService;

    public RagController(KnowledgeRagService ragService) {
        this.ragService = ragService;
    }

    @GetMapping("/status")
    public KnowledgeRagService.RagStatusSnapshot status() {
        return ragService.status();
    }

    @PostMapping("/index")
    public KnowledgeRagService.RagIndexResult reindex() {
        return ragService.reindexKnowledgeBase(true);
    }

    @GetMapping("/search")
    public KnowledgeRagService.RagSearchResponse search(
            @RequestParam("q") String query,
            @RequestParam(value = "topK", required = false) Integer topK
    ) {
        return ragService.search(query, topK, false);
    }
}
