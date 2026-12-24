package com.danirlg7.core.agents.shared;

import com.danirlg7.core.finops.Persona;

import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Politica central de fronteiras entre J.A.R.V.I.S., U.L.T.R.O.N. e V.I.S.A.O.
 * Nenhuma ferramenta ou bloco de contexto e apagado do sistema: cada recurso permanece
 * vivo no agente dono correto e e bloqueado fora do escopo com aviso de redirecionamento.
 */
public final class AgentCapabilityPolicy {

    public static final Set<String> JARVIS_CONTEXT_KEYS = Set.of(
            "clock_cuiaba",
            "daily_routines",
            "node_and_quotas",
            "user_preferences",
            "inbox_and_backups",
            "sarcasm_flag"
    );

    public static final Set<String> ULTRON_CONTEXT_KEYS = Set.of(
            "clock_cuiaba",
            "node_and_quotas",
            "user_preferences",
            "user_overrides",
            "finops_ledger_and_projects"
    );

    public static final Set<String> VISAO_CONTEXT_KEYS = Set.of(
            "clock_cuiaba",
            "node_and_quotas",
            "user_preferences",
            "user_overrides",
            "finops_ledger_and_projects",
            "rag_knowledge_base"
    );

    public static final Set<String> DEBATE_SHARED_CONTEXT_KEYS = Set.of(
            "clock_cuiaba",
            "node_and_quotas",
            "user_preferences",
            "user_overrides",
            "finops_ledger_and_projects"
    );

    public static final Set<String> JARVIS_TOOLS = Set.of(
            "create_inbox_item",
            "create_routine",
            "enqueue_worker_task",
            "list_allowed_files",
            "read_allowed_file",
            "run_safe_shortcut"
    );

    public static final Set<String> ULTRON_TOOLS = Set.of(
            "enqueue_worker_task"
    );

    public static final Set<String> VISAO_TOOLS = Set.of(
            "save_preference",
            "enqueue_worker_task",
            "search_obsidian",
            "write_obsidian_note",
            "append_obsidian_daily"
    );

    public static final Set<String> JARVIS_TASK_TYPES = Set.of("FILE_JANITOR");
    public static final Set<String> ULTRON_TASK_TYPES = Set.of("CODE_FACTORY");
    public static final Set<String> VISAO_TASK_TYPES = Set.of("RAG_INDEX");

    private static final Map<String, Persona> TOOL_OWNER = Map.ofEntries(
            Map.entry("create_inbox_item", Persona.JARVIS),
            Map.entry("create_routine", Persona.JARVIS),
            Map.entry("list_allowed_files", Persona.JARVIS),
            Map.entry("read_allowed_file", Persona.JARVIS),
            Map.entry("run_safe_shortcut", Persona.JARVIS),
            Map.entry("save_preference", Persona.VISAO),
            Map.entry("search_obsidian", Persona.VISAO),
            Map.entry("write_obsidian_note", Persona.VISAO),
            Map.entry("append_obsidian_daily", Persona.VISAO)
    );

    private static final Map<String, Persona> TASK_OWNER = Map.of(
            "FILE_JANITOR", Persona.JARVIS,
            "CODE_FACTORY", Persona.ULTRON,
            "RAG_INDEX", Persona.VISAO
    );

    private static final Map<String, Persona> CONTEXT_OWNER = Map.ofEntries(
            Map.entry("daily_routines", Persona.JARVIS),
            Map.entry("inbox_and_backups", Persona.JARVIS),
            Map.entry("sarcasm_flag", Persona.JARVIS),
            Map.entry("user_overrides", Persona.ULTRON),
            Map.entry("finops_ledger_and_projects", Persona.ULTRON),
            Map.entry("rag_knowledge_base", Persona.VISAO)
    );

    private AgentCapabilityPolicy() {
    }

    public static boolean isContextKeyAllowed(Persona persona, String contributorKey, boolean debateMode) {
        if (contributorKey == null || contributorKey.isBlank()) {
            return false;
        }
        if (debateMode) {
            return DEBATE_SHARED_CONTEXT_KEYS.contains(contributorKey);
        }
        if (persona == null) {
            return true;
        }
        return switch (persona) {
            case JARVIS -> JARVIS_CONTEXT_KEYS.contains(contributorKey);
            case ULTRON -> ULTRON_CONTEXT_KEYS.contains(contributorKey);
            case VISAO -> VISAO_CONTEXT_KEYS.contains(contributorKey);
        };
    }

    public static boolean isToolAllowed(Persona persona, String toolName) {
        if (toolName == null || toolName.isBlank()) {
            return false;
        }
        if (persona == null) {
            return true;
        }
        return switch (persona) {
            case JARVIS -> JARVIS_TOOLS.contains(toolName);
            case ULTRON -> ULTRON_TOOLS.contains(toolName);
            case VISAO -> VISAO_TOOLS.contains(toolName);
        };
    }

    public static boolean isTaskTypeAllowed(Persona persona, String taskType) {
        if (taskType == null || taskType.isBlank()) {
            return false;
        }
        if (persona == null) {
            return true;
        }
        return switch (persona) {
            case JARVIS -> JARVIS_TASK_TYPES.contains(taskType);
            case ULTRON -> ULTRON_TASK_TYPES.contains(taskType);
            case VISAO -> VISAO_TASK_TYPES.contains(taskType);
        };
    }

    public static Set<String> allowedTaskTypes(Persona persona) {
        if (persona == null) {
            return Set.of("FILE_JANITOR", "CODE_FACTORY", "RAG_INDEX");
        }
        return switch (persona) {
            case JARVIS -> JARVIS_TASK_TYPES;
            case ULTRON -> ULTRON_TASK_TYPES;
            case VISAO -> VISAO_TASK_TYPES;
        };
    }

    public static Optional<Persona> ownerOfTool(String toolName) {
        return Optional.ofNullable(TOOL_OWNER.get(toolName));
    }

    public static Optional<Persona> ownerOfTaskType(String taskType) {
        return Optional.ofNullable(TASK_OWNER.get(taskType));
    }

    public static Optional<Persona> ownerOfContextKey(String contributorKey) {
        return Optional.ofNullable(CONTEXT_OWNER.get(contributorKey));
    }
}
