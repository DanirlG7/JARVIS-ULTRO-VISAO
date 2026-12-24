package com.danirlg7.core.agents.visao;

import com.danirlg7.core.agents.shared.AgentCapabilityPolicy;
import com.danirlg7.core.finops.Persona;
import org.springframework.stereotype.Service;

import java.util.Set;

/**
 * Fronteira de dominio da V.I.S.A.O. (memoria persistente, Vaults Obsidian, RAG pgvector,
 * reindexacao RAG_INDEX, gravacao explicita de preferencias via save_preference,
 * perfis de personas e sintese/desempate entre Opcao A e Opcao B).
 */
@Service
public class VisaoAgentBoundary {

    public Persona persona() {
        return Persona.VISAO;
    }

    public Set<String> allowedContextKeys() {
        return AgentCapabilityPolicy.VISAO_CONTEXT_KEYS;
    }

    public Set<String> allowedTools() {
        return AgentCapabilityPolicy.VISAO_TOOLS;
    }

    public Set<String> allowedTaskTypes() {
        return AgentCapabilityPolicy.VISAO_TASK_TYPES;
    }
}
