package com.danirlg7.core.persona;

import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.rag.KnowledgeRagService;
import org.springframework.stereotype.Component;

import java.util.Optional;

@Component
public class KnowledgeRagContextContributor implements ContextContributor {

    private final KnowledgeRagService ragService;

    public KnowledgeRagContextContributor(KnowledgeRagService ragService) {
        this.ragService = ragService;
    }

    @Override
    public String key() {
        return "rag_knowledge_base";
    }

    @Override
    public int order() {
        return 60;
    }

    @Override
    public boolean supports(ContextBuildRequest request) {
        if (request == null || !request.includeOperationalContext() || !request.sensitiveAllowed()) {
            return false;
        }
        if (request.currentMessage() == null || request.currentMessage().isBlank()) {
            return false;
        }
        if (Boolean.FALSE.equals(request.useRag())) {
            return false;
        }
        return Boolean.TRUE.equals(request.useRag())
                || (request.profile() != null && request.profile().getPersonaCode() == Persona.VISAO)
                || containsObsidianCue(request.currentMessage());
    }

    private static boolean containsObsidianCue(String raw) {
        if (raw == null || raw.isBlank()) {
            return false;
        }
        String lower = raw.toLowerCase(java.util.Locale.ROOT);
        return lower.contains("obsidian")
                || lower.contains("vault")
                || lower.contains("cerebro")
                || lower.contains("cérebro")
                || lower.contains("minhas notas")
                || lower.contains("nota diaria")
                || lower.contains("nota diária")
                || lower.contains("knowledge base");
    }

    @Override
    public Optional<ContextBlock> contribute(ContextBuildRequest request) {
        KnowledgeRagService.RagSearchResponse response = ragService.search(request.currentMessage(), null, false);
        if (response.matches().isEmpty()) {
            return Optional.empty();
        }
        StringBuilder sb = new StringBuilder();
        sb.append("<rag_knowledge_base mode=\"")
                .append(response.vectorUsed() ? "pgvector" : "lexical_fallback")
                .append("\">\n");
        for (KnowledgeRagService.RagChunkMatch m : response.matches()) {
            sb.append("- [").append(m.pillar())
                    .append(" | ").append(m.filePath())
                    .append("#").append(m.chunkIndex())
                    .append(" | sim=").append(String.format("%.2f", m.similarity()))
                    .append("] ")
                    .append(PersonaContextBuilder.sanitizeInline(m.contentChunk(), 450))
                    .append('\n');
        }
        sb.append("</rag_knowledge_base>");
        return Optional.of(new ContextBlock(key(), ContextSensitivity.SENSITIVE_LOCAL_ONLY, sb.toString(), order()));
    }
}
