package com.danirlg7.core.orchestrator;

import com.danirlg7.core.agents.shared.AgentCapabilityPolicy;
import com.danirlg7.core.ai.AiCallOptions;
import com.danirlg7.core.ai.AiGenerationResult;
import com.danirlg7.core.ai.AiProviderException;
import com.danirlg7.core.ai.LocalWorkerOllamaClient;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.finops.ResourceQuotaGovernor;
import com.danirlg7.core.node.LocalTaskQueue;
import com.danirlg7.core.node.LocalTaskQueueRepository;
import com.danirlg7.core.node.LocalWorkerActionClient;
import com.danirlg7.core.node.TaskStatus;
import com.danirlg7.core.node.WorkerOperationException;
import com.danirlg7.core.persona.PersonaContextBuilder;
import com.danirlg7.core.persona.UserPreferenceService;
import com.danirlg7.core.scheduler.DailyEventInbox;
import com.danirlg7.core.scheduler.DailyEventInboxRepository;
import com.danirlg7.core.scheduler.DailyRoutine;
import com.danirlg7.core.scheduler.DailyRoutineService;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Executor controlado de acoes emitidas via <tool_call>{...}</tool_call> no chat.
 * Sem acoes destrutivas, teto de 3 acoes por turno e isolamento estrito de arquivos locais (ADR-011).
 */
@Service
public class ControlledToolExecutor {

    private static final Logger log = LoggerFactory.getLogger(ControlledToolExecutor.class);
    private static final int MAX_TOOLS_PER_TURN = 3;
    private static final Pattern TOOL_CALL_PATTERN = Pattern.compile("(?is)<tool_call>\\s*(\\{.*?\\})\\s*</tool_call>");
    private static final Set<String> ALLOWED_TASK_TYPES = Set.of("FILE_JANITOR", "CODE_FACTORY", "RAG_INDEX");
    private static final Set<String> ALLOWED_SHORTCUT_ACTIONS = Set.of(
            "OPEN_ALLOWED_DIR", "OPEN_ALLOWED_FILE", "OPEN_ALLOWED_URL", "LAUNCH_ALLOWED_APP", "OPEN_OBSIDIAN_NOTE"
    );

    public record ExecutedAction(
            String tool,
            String status,
            String detail,
            Map<String, Object> data
    ) {
    }

    public record ToolExecutionOutcome(
            String cleanReply,
            List<ExecutedAction> actionsExecuted
    ) {
    }

    private final DailyEventInboxRepository inboxRepo;
    private final DailyRoutineService routineService;
    private final UserPreferenceService preferenceService;
    private final LocalTaskQueueRepository taskQueueRepo;
    private final LocalWorkerActionClient workerActionClient;
    private final LocalWorkerOllamaClient localWorkerOllamaClient;
    private final ResourceQuotaGovernor governor;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    @Autowired
    public ControlledToolExecutor(
            DailyEventInboxRepository inboxRepo,
            DailyRoutineService routineService,
            UserPreferenceService preferenceService,
            LocalTaskQueueRepository taskQueueRepo,
            LocalWorkerActionClient workerActionClient,
            LocalWorkerOllamaClient localWorkerOllamaClient,
            ResourceQuotaGovernor governor,
            ObjectMapper objectMapper,
            Clock clock
    ) {
        this.inboxRepo = inboxRepo;
        this.routineService = routineService;
        this.preferenceService = preferenceService;
        this.taskQueueRepo = taskQueueRepo;
        this.workerActionClient = workerActionClient;
        this.localWorkerOllamaClient = localWorkerOllamaClient;
        this.governor = governor;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    public ToolExecutionOutcome executeToolsInReply(String rawReply, boolean sensitiveAllowed) {
        return executeToolsInReply(rawReply, sensitiveAllowed, null);
    }

    public ToolExecutionOutcome executeToolsInReply(String rawReply, boolean sensitiveAllowed, Persona persona) {
        if (rawReply == null || rawReply.isBlank()) {
            return new ToolExecutionOutcome("", List.of());
        }
        Matcher matcher = TOOL_CALL_PATTERN.matcher(rawReply);
        List<ExecutedAction> actions = new ArrayList<>();
        StringBuilder cleaned = new StringBuilder();
        int executedCount = 0;

        while (matcher.find()) {
            String jsonBlock = matcher.group(1);
            if (executedCount < MAX_TOOLS_PER_TURN) {
                actions.add(executeSingleBlock(jsonBlock, sensitiveAllowed, persona));
                executedCount++;
            } else if (actions.size() == MAX_TOOLS_PER_TURN) {
                actions.add(new ExecutedAction(
                        "rate_limit",
                        "SKIPPED",
                        "Limite maximo de 3 acoes por turno atingido.",
                        Map.of()
                ));
            }
            matcher.appendReplacement(cleaned, "");
        }
        matcher.appendTail(cleaned);

        String finalReply = cleaned.toString().trim();
        if (finalReply.isBlank() && !actions.isEmpty()) {
            StringBuilder fallback = new StringBuilder("Acoes executadas:\n");
            for (ExecutedAction a : actions) {
                fallback.append("- [").append(a.status()).append("] ").append(a.tool())
                        .append(": ").append(a.detail()).append('\n');
            }
            finalReply = fallback.toString().trim();
        }
        return new ToolExecutionOutcome(finalReply, List.copyOf(actions));
    }

    private ExecutedAction executeSingleBlock(String jsonBlock, boolean sensitiveAllowed, Persona persona) {
        JsonNode root;
        try {
            root = objectMapper.readTree(jsonBlock);
        } catch (Exception ex) {
            return new ExecutedAction("unknown", "FAILED", "JSON de ferramenta invalido", Map.of());
        }
        String tool = root.path("tool").asText("").trim().toLowerCase(Locale.ROOT);
        JsonNode args = root.path("args");
        if (tool.isEmpty()) {
            return new ExecutedAction("unknown", "FAILED", "Campo tool ausente", Map.of());
        }

        if (persona != null && !AgentCapabilityPolicy.isToolAllowed(persona, tool)) {
            String ownerLabel = AgentCapabilityPolicy.ownerOfTool(tool).map(Persona::name).orElse("OUTRO_AGENTE");
            return new ExecutedAction(
                    tool,
                    "REJECTED",
                    "Ferramenta exclusiva de " + ownerLabel + " (fora do escopo de " + persona.name() + ").",
                    Map.of("owner", ownerLabel)
            );
        }

        try {
            return switch (tool) {
                case "create_inbox_item" -> handleCreateInboxItem(args);
                case "create_routine" -> handleCreateRoutine(args);
                case "save_preference" -> handleSavePreference(args, sensitiveAllowed);
                case "enqueue_worker_task" -> handleEnqueueWorkerTask(args, persona);
                case "run_safe_shortcut" -> handleRunSafeShortcut(args);
                case "list_allowed_files" -> handleListAllowedFiles(args);
                case "read_allowed_file" -> handleReadAllowedFile(args, sensitiveAllowed);
                case "search_obsidian" -> handleSearchObsidian(args, sensitiveAllowed);
                case "write_obsidian_note" -> handleWriteObsidianNote(args);
                case "append_obsidian_daily" -> handleAppendObsidianDaily(args);
                default -> new ExecutedAction(tool, "REJECTED", "Ferramenta nao permitida na allowlist", Map.of());
            };
        } catch (IllegalArgumentException | WorkerOperationException ex) {
            return new ExecutedAction(tool, "FAILED", ex.getMessage(), Map.of());
        } catch (RuntimeException ex) {
            log.warn("Falha inesperada na ferramenta {}: {}", tool, ex.getMessage());
            return new ExecutedAction(tool, "FAILED", "Erro ao executar acao controlada", Map.of());
        }
    }

    private ExecutedAction handleCreateInboxItem(JsonNode args) {
        String category = normalizeUpperOrDefault(args.path("category").asText(""), "GERAL", 32);
        String summary = args.path("summary").asText("").trim();
        if (summary.isBlank()) {
            throw new IllegalArgumentException("summary obrigatorio em create_inbox_item");
        }
        String priority = normalizePriority(args.path("priority").asText("NORMAL"));
        Instant dueDate = parseOptionalInstant(args.path("dueDate").asText(null));
        DailyEventInbox saved = inboxRepo.save(new DailyEventInbox(
                "CHAT_TOOL",
                category,
                truncate(summary, 500),
                dueDate,
                priority,
                false
        ));
        return new ExecutedAction(
                "create_inbox_item",
                "OK",
                "Item adicionado a inbox (#" + saved.getId() + " [" + category + "])",
                Map.of("inboxId", saved.getId(), "category", category, "priority", priority)
        );
    }

    private ExecutedAction handleCreateRoutine(JsonNode args) {
        String title = args.path("title").asText("").trim();
        String category = args.path("category").asText("GERAL").trim();
        String scheduleType = args.path("scheduleType").asText("DAILY").trim();
        String daysOfWeek = blankToNull(args.path("daysOfWeek").asText(null));
        Integer dayOfMonth = args.hasNonNull("dayOfMonth") ? args.path("dayOfMonth").asInt() : null;
        LocalDate targetDate = parseOptionalLocalDate(args.path("targetDate").asText(null));
        String targetTime = blankToNull(args.path("targetTime").asText(null));
        String priority = normalizePriority(args.path("priority").asText("NORMAL"));
        String notes = blankToNull(args.path("notes").asText(null));

        DailyRoutine saved = routineService.create(new DailyRoutineService.SaveRoutineCommand(
                title,
                category,
                scheduleType,
                daysOfWeek,
                dayOfMonth,
                targetDate,
                targetTime,
                priority,
                true,
                notes
        ));
        return new ExecutedAction(
                "create_routine",
                "OK",
                "Rotina criada: " + saved.getTitle() + " (" + saved.getScheduleType() + ")",
                Map.of("routineId", saved.getId(), "title", saved.getTitle(), "scheduleType", saved.getScheduleType())
        );
    }

    private ExecutedAction handleSavePreference(JsonNode args, boolean sensitiveAllowed) {
        String prefKey = args.path("prefKey").asText("").trim();
        String prefValue = args.path("prefValue").asText("").trim();
        String category = args.path("category").asText("GERAL").trim();
        String rawSource = args.path("source").asText("").trim().toUpperCase(Locale.ROOT);
        String source = "INFERRED".equals(rawSource) ? "INFERRED" : "LEARNED";
        BigDecimal confidence = "INFERRED".equals(source) ? new BigDecimal("0.65") : new BigDecimal("0.85");
        boolean sensitive = sensitiveAllowed || args.path("sensitive").asBoolean(false);
        var saved = preferenceService.upsert(new UserPreferenceService.SavePreferenceCommand(
                prefKey,
                category,
                prefValue,
                source,
                confidence,
                sensitive,
                true
        ));
        return new ExecutedAction(
                "save_preference",
                "OK",
                "Preferencia salva: " + saved.getPrefKey(),
                Map.of("preferenceId", saved.getId(), "prefKey", saved.getPrefKey(), "confidence", saved.getConfidence())
        );
    }

    private ExecutedAction handleEnqueueWorkerTask(JsonNode args, Persona persona) {
        String taskType = args.path("taskType").asText("").trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_TASK_TYPES.contains(taskType)) {
            throw new IllegalArgumentException("taskType invalido; use FILE_JANITOR, CODE_FACTORY ou RAG_INDEX");
        }
        if (persona != null && !AgentCapabilityPolicy.isTaskTypeAllowed(persona, taskType)) {
            String ownerLabel = AgentCapabilityPolicy.ownerOfTaskType(taskType).map(Persona::name).orElse("OUTRO_AGENTE");
            return new ExecutedAction(
                    "enqueue_worker_task",
                    "REJECTED",
                    "Tarefa " + taskType + " exclusiva de " + ownerLabel + " (fora do escopo de " + persona.name() + ").",
                    Map.of("taskType", taskType, "owner", ownerLabel)
            );
        }
        Map<String, Object> payload = new LinkedHashMap<>();
        JsonNode payloadNode = args.path("payload");
        if (payloadNode.isObject()) {
            payload.putAll(objectMapper.convertValue(payloadNode, new TypeReference<Map<String, Object>>() {
            }));
        }

        if ("FILE_JANITOR".equals(taskType)) {
            String targetDir = String.valueOf(payload.getOrDefault("target_dir", "")).trim();
            if (targetDir.isBlank()) {
                throw new IllegalArgumentException("target_dir obrigatorio para FILE_JANITOR");
            }
            if (isExplicitFalse(payload.get("dry_run"))) {
                Map<String, Object> confirmPayload = new LinkedHashMap<>(payload);
                confirmPayload.put("target_dir", targetDir);
                confirmPayload.put("dry_run", false);
                return new ExecutedAction(
                        "enqueue_worker_task",
                        "CONFIRMATION_REQUIRED",
                        "Confirmacao explicita obrigatoria para mover duplicados no disco (FILE_JANITOR dry_run=false em " + targetDir + ").",
                        Map.of(
                                "confirmType", "WORKER_TASK",
                                "taskType", "FILE_JANITOR",
                                "payload", confirmPayload,
                                "dryRunLocked", true
                        )
                );
            }
            payload.put("target_dir", targetDir);
            payload.put("dry_run", true);
        }

        LocalTaskQueue task = taskQueueRepo.save(new LocalTaskQueue(
                taskType,
                payload,
                TaskStatus.PENDING,
                clock.instant()
        ));
        String detail = "FILE_JANITOR".equals(taskType)
                ? "Simulacao FILE_JANITOR (dry_run=true) enfileirada (#" + task.getId() + ")"
                : "Tarefa " + taskType + " enfileirada (#" + task.getId() + ")";
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("taskId", task.getId());
        data.put("taskType", taskType);
        data.put("status", task.getStatus().name());
        if ("FILE_JANITOR".equals(taskType)) {
            data.put("dryRun", true);
        }
        return new ExecutedAction(
                "enqueue_worker_task",
                "OK",
                detail,
                data
        );
    }

    private ExecutedAction handleRunSafeShortcut(JsonNode args) {
        String action = args.path("action").asText("").trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_SHORTCUT_ACTIONS.contains(action)) {
            throw new IllegalArgumentException("action invalida em run_safe_shortcut");
        }
        String target = args.path("target").asText("").trim();
        if (target.isBlank()) {
            throw new IllegalArgumentException("target obrigatorio em run_safe_shortcut");
        }
        return new ExecutedAction(
                "run_safe_shortcut",
                "CONFIRMATION_REQUIRED",
                "Confirmacao explicita obrigatoria antes de acionar atalho no PC: " + action + " -> " + truncate(target, 160),
                Map.of(
                        "confirmType", "WORKER_SHORTCUT",
                        "action", action,
                        "target", target
                )
        );
    }

    private ExecutedAction handleListAllowedFiles(JsonNode args) {
        if (workerActionClient == null) {
            return new ExecutedAction("list_allowed_files", "FAILED", "Cliente de worker nao configurado", Map.of());
        }
        String path = args.path("path").asText("").trim();
        int maxEntries = args.hasNonNull("maxEntries") ? args.path("maxEntries").asInt(30) : 30;
        LocalWorkerActionClient.WorkerFileListResult listed = workerActionClient.listFiles(path, maxEntries);
        List<String> names = listed.entries().stream()
                .limit(12)
                .map(e -> (e.isDir() ? "[DIR] " : "") + e.name())
                .toList();
        return new ExecutedAction(
                "list_allowed_files",
                "OK",
                listed.entries().size() + " entrada(s) em " + listed.path(),
                Map.of("path", listed.path(), "count", listed.entries().size(), "sample", names, "state", listed.state())
        );
    }

    private ExecutedAction handleReadAllowedFile(JsonNode args, boolean sensitiveAllowed) {
        if (!sensitiveAllowed) {
            return new ExecutedAction(
                    "read_allowed_file",
                    "BLOCKED_PRIVACY",
                    "Leitura de arquivo local via chat requer modo sensitive=true (ADR-011).",
                    Map.of()
            );
        }
        if (workerActionClient == null) {
            return new ExecutedAction("read_allowed_file", "FAILED", "Cliente de worker nao configurado", Map.of());
        }
        String path = args.path("path").asText("").trim();
        Integer maxBytes = args.hasNonNull("maxBytes") ? args.path("maxBytes").asInt() : 16384;
        LocalWorkerActionClient.WorkerFileReadResult read = workerActionClient.readFile(path, maxBytes);

        // Sumariza apenas via Ollama local (jamais envia arquivo para FREE_POOL)
        String summaryPreview = PersonaContextBuilder.sanitizeInline(read.content(), 400);
        if (localWorkerOllamaClient != null && governor != null && governor.isLocalNodeOnline()
                && read.content() != null && !read.content().isBlank()) {
            try {
                AiGenerationResult res = localWorkerOllamaClient.generateWithMetadata(
                        LocalWorkerOllamaClient.LOCAL_CHAT_PROVIDER,
                        Persona.JARVIS,
                        "Resumo curto local e privado do arquivo.",
                        "Resuma objetivamente este arquivo (" + read.name() + ") sem copiar segredos:\n"
                                + PersonaContextBuilder.sanitizeInline(read.content(), 3200),
                        new AiCallOptions(0.2, 260)
                );
                if (res != null) {
                    governor.recordExecution(
                            LocalWorkerOllamaClient.LOCAL_CHAT_PROVIDER,
                            Persona.JARVIS,
                            res.tokensIn(),
                            res.tokensOut(),
                            res.latencyMs(),
                            res.attemptCount(),
                            res.httpStatus(),
                            res.rateLimited429Count()
                    );
                    if (res.content() != null && !res.content().isBlank()) {
                        summaryPreview = res.content().trim();
                    }
                }
            } catch (AiProviderException ex) {
                governor.recordExecution(
                        LocalWorkerOllamaClient.LOCAL_CHAT_PROVIDER,
                        Persona.JARVIS,
                        0,
                        0,
                        ex.getLatencyMs(),
                        ex.getAttemptCount(),
                        ex.getHttpStatus(),
                        ex.getRateLimited429Count()
                );
                log.debug("Resumo local de arquivo no Ollama falhou; mantendo preview local truncado: {}", ex.getMessage());
            }
        }
        return new ExecutedAction(
                "read_allowed_file",
                "OK",
                "Arquivo lido localmente: " + read.name() + " (" + read.sizeBytes() + " bytes)",
                Map.of(
                        "name", read.name(),
                        "path", read.path(),
                        "sizeBytes", read.sizeBytes(),
                        "localSummary", summaryPreview
                )
        );
    }

    private ExecutedAction handleSearchObsidian(JsonNode args, boolean sensitiveAllowed) {
        if (!sensitiveAllowed) {
            return new ExecutedAction(
                    "search_obsidian",
                    "BLOCKED_PRIVACY",
                    "Busca direta no Obsidian via chat requer modo sensitive=true (ADR-011).",
                    Map.of()
            );
        }
        if (workerActionClient == null) {
            return new ExecutedAction("search_obsidian", "FAILED", "Cliente de worker nao configurado", Map.of());
        }
        String query = args.path("query").asText("").trim();
        if (query.isBlank()) {
            throw new IllegalArgumentException("query obrigatoria em search_obsidian");
        }
        Integer maxResults = args.hasNonNull("maxResults") ? args.path("maxResults").asInt(5) : 5;
        String vaultName = blankToNull(args.path("vaultName").asText(null));
        LocalWorkerActionClient.ObsidianSearchResult found = workerActionClient.searchObsidian(query, maxResults, vaultName);
        if (found == null) {
            return new ExecutedAction("search_obsidian", "FAILED", "Worker nao retornou resposta de busca Obsidian", Map.of());
        }
        List<Map<String, Object>> previews = found.matches().stream()
                .limit(5)
                .map(m -> Map.<String, Object>of(
                        "vault", m.vault(),
                        "title", m.title(),
                        "relativePath", m.relativePath(),
                        "fullPath", m.fullPath(),
                        "tags", m.tags(),
                        "snippet", PersonaContextBuilder.sanitizeInline(m.snippet(), 200)
                ))
                .toList();
        return new ExecutedAction(
                "search_obsidian",
                "OK",
                found.matches().size() + " nota(s) encontrada(s) nos vaults Obsidian (" + found.totalScanned() + " varridas)",
                Map.of("query", found.query(), "matches", previews, "state", found.state())
        );
    }

    private ExecutedAction handleWriteObsidianNote(JsonNode args) {
        String filename = args.path("filename").asText("").trim();
        String content = args.path("content").asText("").trim();
        if (filename.isBlank() || content.isBlank()) {
            throw new IllegalArgumentException("filename e content sao obrigatorios em write_obsidian_note");
        }
        String folder = args.path("folder").asText("06-Projetos").trim();
        if (folder.isBlank()) {
            folder = "06-Projetos";
        }
        String title = blankToNull(args.path("title").asText(null));
        String mode = args.path("mode").asText("append").trim();
        String sectionHeading = blankToNull(args.path("sectionHeading").asText(null));
        List<String> tags = extractStringArray(args.path("tags"));
        List<String> wikilinks = extractStringArray(args.path("wikilinks"));

        Map<String, Object> confirmData = new LinkedHashMap<>();
        confirmData.put("confirmType", "OBSIDIAN_NOTE");
        confirmData.put("folder", folder);
        confirmData.put("filename", filename);
        if (title != null) {
            confirmData.put("title", title);
        }
        confirmData.put("content", truncate(content, 12000));
        confirmData.put("tags", tags);
        confirmData.put("wikilinks", wikilinks);
        confirmData.put("mode", mode);
        if (sectionHeading != null) {
            confirmData.put("sectionHeading", sectionHeading);
        }
        confirmData.put("source", "jarvis-chat");

        return new ExecutedAction(
                "write_obsidian_note",
                "CONFIRMATION_REQUIRED",
                "Confirmacao explicita obrigatoria antes de gravar nota no Obsidian: " + folder + "/" + filename,
                confirmData
        );
    }

    private ExecutedAction handleAppendObsidianDaily(JsonNode args) {
        String content = args.path("content").asText("").trim();
        if (content.isBlank()) {
            throw new IllegalArgumentException("content obrigatorio em append_obsidian_daily");
        }
        String heading = args.path("heading").asText("Captura via Chat").trim();
        if (heading.isBlank()) {
            heading = "Captura via Chat";
        }
        List<String> tags = extractStringArray(args.path("tags"));
        return new ExecutedAction(
                "append_obsidian_daily",
                "CONFIRMATION_REQUIRED",
                "Confirmacao explicita obrigatoria antes de registrar na Nota Diaria do Obsidian: " + truncate(heading, 80),
                Map.of(
                        "confirmType", "OBSIDIAN_DAILY",
                        "heading", heading,
                        "content", truncate(content, 12000),
                        "tags", tags,
                        "source", "jarvis-chat"
                )
        );
    }

    private static List<String> extractStringArray(JsonNode node) {
        if (node == null || !node.isArray()) {
            return List.of();
        }
        List<String> items = new ArrayList<>();
        for (JsonNode item : node) {
            String clean = item.asText("").trim();
            if (!clean.isEmpty()) {
                items.add(clean);
            }
            if (items.size() >= 10) {
                break;
            }
        }
        return List.copyOf(items);
    }

    private static Instant parseOptionalInstant(String raw) {
        if (raw == null || raw.isBlank() || "null".equalsIgnoreCase(raw.trim())) {
            return null;
        }
        try {
            return Instant.parse(raw.trim());
        } catch (DateTimeParseException ex) {
            return null;
        }
    }

    private static LocalDate parseOptionalLocalDate(String raw) {
        if (raw == null || raw.isBlank() || "null".equalsIgnoreCase(raw.trim())) {
            return null;
        }
        try {
            return LocalDate.parse(raw.trim());
        } catch (DateTimeParseException ex) {
            return null;
        }
    }

    private static String blankToNull(String raw) {
        if (raw == null || raw.isBlank() || "null".equalsIgnoreCase(raw.trim())) {
            return null;
        }
        return raw.trim();
    }

    private static String normalizePriority(String raw) {
        String upper = raw == null ? "NORMAL" : raw.trim().toUpperCase(Locale.ROOT);
        if ("HIGH".equals(upper) || "LOW".equals(upper) || "NORMAL".equals(upper)) {
            return upper;
        }
        return "NORMAL";
    }

    private static String normalizeUpperOrDefault(String raw, String fallback, int maxLen) {
        if (raw == null || raw.isBlank()) {
            return fallback;
        }
        String upper = raw.trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9_-]+", "_");
        if (upper.isBlank()) {
            return fallback;
        }
        return upper.length() > maxLen ? upper.substring(0, maxLen) : upper;
    }

    private static boolean isExplicitFalse(Object value) {
        if (value == null) {
            return false;
        }
        if (value instanceof Boolean b) {
            return !b;
        }
        return "false".equalsIgnoreCase(String.valueOf(value).trim());
    }

    private static String truncate(String text, int maxLen) {
        return text.length() <= maxLen ? text : text.substring(0, maxLen).trim();
    }
}
