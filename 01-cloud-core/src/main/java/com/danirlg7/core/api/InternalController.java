package com.danirlg7.core.api;

import com.danirlg7.core.integrations.obsidian.ObsidianBridgeService;
import com.danirlg7.core.node.LocalTaskQueue;
import com.danirlg7.core.node.LocalTaskQueueRepository;
import com.danirlg7.core.node.NodeHeartbeat;
import com.danirlg7.core.node.NodeHeartbeatRepository;
import com.danirlg7.core.node.ProjectReport;
import com.danirlg7.core.node.ProjectReportRepository;
import com.danirlg7.core.node.TaskStatus;
import com.danirlg7.core.rag.KnowledgeRagService;
import com.danirlg7.core.scheduler.BackupHistory;
import com.danirlg7.core.scheduler.BackupHistoryService;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@RestController
public class InternalController {

    private static final Set<String> VALID_NODE_STATES = Set.of("GAMING", "WORK", "IDLE", "ECO", "ACTIVE");
    private static final Set<TaskStatus> VALID_TERMINAL_TASK_STATUSES = Set.of(TaskStatus.DONE, TaskStatus.FAILED);

    public record HeartbeatRequest(
            @NotBlank @Size(max = 50) String node,
            @NotBlank @Size(max = 20) String state
    ) {
    }

    public record HeartbeatResponse(
            boolean ok,
            String node,
            String state,
            Instant lastSeen
    ) {
    }

    public record NextTaskResponse(
            Long id,
            @JsonProperty("task_type") String taskType,
            Map<String, Object> payload
    ) {
    }

    public record TaskDoneRequest(
            @NotBlank @Size(max = 20) String status,
            Object result
    ) {
    }

    public record TaskDoneResponse(
            Long id,
            String status,
            Instant completedAt
    ) {
    }

    public record TaskRequeueResponse(
            Long id,
            String status,
            Instant requeuedAt
    ) {
    }

    public record RagUpsertChunkItem(
            @NotBlank @Size(max = 60) String pillar,
            @NotBlank @Size(max = 500) String filePath,
            @Min(0) int chunkIndex,
            @NotBlank @Size(max = 16000) String contentChunk,
            @Size(max = 64) String contentHash,
            List<Double> embedding
    ) {
    }

    public record RagUpsertRequest(
            @NotEmpty List<@Valid RagUpsertChunkItem> chunks
    ) {
    }

    public record RagUpsertResponse(int upsertedCount) {
    }

    public record RagHashesResponse(Map<String, Map<Integer, String>> hashes) {
    }

    public record RagSyncActiveFile(
            @NotBlank @Size(max = 500) String filePath,
            @Min(0) int chunkCount
    ) {
    }

    public record RagSyncRequest(
            @Size(max = 300) String prefix,
            List<@Valid RagSyncActiveFile> activeFiles
    ) {
    }

    public record RecordBackupRequest(
            LocalDate backupDate,
            @NotBlank @Size(max = 160) String fileName,
            @Min(0) Long sizeBytes,
            Boolean remoteSynced,
            Boolean verifiedRestore,
            @Size(max = 20) String status,
            @Size(max = 400) String details
    ) {
    }

    public record RecordBackupResponse(
            Long id,
            String backupDate,
            String fileName,
            long sizeBytes,
            boolean remoteSynced,
            boolean verifiedRestore,
            String status,
            Instant createdAt
    ) {
    }

    private final NodeHeartbeatRepository heartbeatRepo;
    private final LocalTaskQueueRepository taskQueueRepo;
    private final BackupHistoryService backupHistoryService;
    private final ProjectReportRepository projectReportRepo;
    private final KnowledgeRagService ragService;
    private final ObsidianBridgeService obsidianBridgeService;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public InternalController(
            NodeHeartbeatRepository heartbeatRepo,
            LocalTaskQueueRepository taskQueueRepo,
            Clock clock
    ) {
        this(heartbeatRepo, taskQueueRepo, null, clock);
    }

    public InternalController(
            NodeHeartbeatRepository heartbeatRepo,
            LocalTaskQueueRepository taskQueueRepo,
            BackupHistoryService backupHistoryService,
            Clock clock
    ) {
        this(heartbeatRepo, taskQueueRepo, backupHistoryService, null, null, null, clock);
    }

    public InternalController(
            NodeHeartbeatRepository heartbeatRepo,
            LocalTaskQueueRepository taskQueueRepo,
            BackupHistoryService backupHistoryService,
            ProjectReportRepository projectReportRepo,
            KnowledgeRagService ragService,
            ObjectMapper objectMapper,
            Clock clock
    ) {
        this(heartbeatRepo, taskQueueRepo, backupHistoryService, projectReportRepo, ragService, null, objectMapper, clock);
    }

    @Autowired
    public InternalController(
            NodeHeartbeatRepository heartbeatRepo,
            LocalTaskQueueRepository taskQueueRepo,
            BackupHistoryService backupHistoryService,
            ProjectReportRepository projectReportRepo,
            KnowledgeRagService ragService,
            ObsidianBridgeService obsidianBridgeService,
            ObjectMapper objectMapper,
            Clock clock
    ) {
        this.heartbeatRepo = heartbeatRepo;
        this.taskQueueRepo = taskQueueRepo;
        this.backupHistoryService = backupHistoryService;
        this.projectReportRepo = projectReportRepo;
        this.ragService = ragService;
        this.obsidianBridgeService = obsidianBridgeService;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    @PostMapping("/api/internal/heartbeat")
    @Transactional
    public HeartbeatResponse heartbeat(@Valid @RequestBody HeartbeatRequest request) {
        String normalizedState = request.state().trim().toUpperCase(Locale.ROOT);
        if (!VALID_NODE_STATES.contains(normalizedState)) {
            throw new IllegalArgumentException("Estado de no invalido");
        }
        String normalizedNode = request.node().trim();
        Instant now = clock.instant();
        heartbeatRepo.save(new NodeHeartbeat(normalizedNode, normalizedState, now));
        return new HeartbeatResponse(true, normalizedNode, normalizedState, now);
    }

    @GetMapping("/api/internal/tasks/next")
    @Transactional
    public ResponseEntity<NextTaskResponse> nextTask() {
        Optional<LocalTaskQueue> next = taskQueueRepo.findFirstByStatusOrderByCreatedAtAscIdAsc(TaskStatus.PENDING);
        if (next.isEmpty()) {
            return ResponseEntity.noContent().build();
        }
        LocalTaskQueue task = next.get();
        int claimed = taskQueueRepo.claimIfPending(task.getId());
        if (claimed == 0) {
            return ResponseEntity.noContent().build();
        }
        return ResponseEntity.ok(new NextTaskResponse(
                task.getId(),
                task.getTaskType(),
                task.getPayloadJson()
        ));
    }

    @PostMapping("/api/internal/tasks/{id}/done")
    @Transactional
    public TaskDoneResponse completeTask(
            @PathVariable("id") Long id,
            @Valid @RequestBody TaskDoneRequest request
    ) {
        TaskStatus targetStatus = parseTerminalStatus(request.status());
        Instant completedAt = clock.instant();
        int updated = taskQueueRepo.completeTask(id, targetStatus, completedAt);
        if (updated == 0) {
            throw new ResourceNotFoundException("Tarefa nao encontrada");
        }
        LocalTaskQueue task = taskQueueRepo.findById(id).orElse(null);
        if (task != null && request.result() != null) {
            Map<String, Object> resultMap = toResultMap(request.result());
            task.setResultJson(resultMap);
            taskQueueRepo.save(task);
            if ("CODE_FACTORY".equalsIgnoreCase(task.getTaskType())
                    && targetStatus == TaskStatus.DONE
                    && projectReportRepo != null) {
                persistProjectReport(task, resultMap, completedAt);
            }
        }
        return new TaskDoneResponse(id, targetStatus.name(), completedAt);
    }

    @PostMapping("/api/internal/tasks/{id}/requeue")
    @Transactional
    public TaskRequeueResponse requeueTask(@PathVariable("id") Long id) {
        int requeued = taskQueueRepo.requeueIfRunning(id);
        if (requeued == 0) {
            Optional<LocalTaskQueue> existing = taskQueueRepo.findById(id);
            if (existing.isEmpty()) {
                throw new ResourceNotFoundException("Tarefa nao encontrada");
            }
            throw new IllegalArgumentException("Somente tarefas em RUNNING podem retornar para PENDING");
        }
        return new TaskRequeueResponse(id, TaskStatus.PENDING.name(), clock.instant());
    }

    @PostMapping("/api/internal/rag/upsert")
    public RagUpsertResponse upsertRagChunks(@Valid @RequestBody RagUpsertRequest request) {
        if (ragService == null) {
            throw new IllegalStateException("Servico RAG indisponivel");
        }
        List<KnowledgeRagService.UpsertChunkInput> items = request.chunks().stream()
                .map(c -> new KnowledgeRagService.UpsertChunkInput(
                        c.pillar(),
                        c.filePath(),
                        c.chunkIndex(),
                        c.contentChunk(),
                        c.contentHash(),
                        c.embedding()
                ))
                .toList();
        return new RagUpsertResponse(ragService.upsertBatch(items));
    }

    @GetMapping("/api/internal/rag/hashes")
    public RagHashesResponse getRagHashes(@RequestParam(value = "prefix", required = false) String prefix) {
        if (ragService == null) {
            throw new IllegalStateException("Servico RAG indisponivel");
        }
        return new RagHashesResponse(ragService.getExistingHashesForPrefix(prefix));
    }

    @PostMapping("/api/internal/rag/sync")
    public KnowledgeRagService.SyncResult syncRagPrefix(@Valid @RequestBody RagSyncRequest request) {
        if (ragService == null) {
            throw new IllegalStateException("Servico RAG indisponivel");
        }
        List<KnowledgeRagService.ActiveFileChunkCount> active = request.activeFiles() == null
                ? List.of()
                : request.activeFiles().stream()
                .map(f -> new KnowledgeRagService.ActiveFileChunkCount(f.filePath(), f.chunkCount()))
                .toList();
        return ragService.syncPrefixAndPruneOrphans(request.prefix(), active);
    }

    @PostMapping("/api/internal/backups")
    @Transactional
    public ResponseEntity<RecordBackupResponse> recordBackup(@Valid @RequestBody RecordBackupRequest request) {
        if (backupHistoryService == null) {
            throw new IllegalStateException("Servico de historico de backups indisponivel");
        }
        BackupHistory saved = backupHistoryService.record(new BackupHistoryService.RecordBackupCommand(
                request.backupDate(),
                request.fileName(),
                request.sizeBytes(),
                request.remoteSynced(),
                request.verifiedRestore(),
                request.status(),
                request.details()
        ));
        return ResponseEntity.status(HttpStatus.CREATED).body(new RecordBackupResponse(
                saved.getId(),
                saved.getBackupDate().toString(),
                saved.getFileName(),
                saved.getSizeBytes(),
                saved.isRemoteSynced(),
                saved.isVerifiedRestore(),
                saved.getStatus(),
                saved.getCreatedAt()
        ));
    }

    private static TaskStatus parseTerminalStatus(String rawStatus) {
        String normalized = rawStatus.trim().toUpperCase(Locale.ROOT);
        try {
            TaskStatus parsed = TaskStatus.valueOf(normalized);
            if (!VALID_TERMINAL_TASK_STATUSES.contains(parsed)) {
                throw new IllegalArgumentException("Status final deve ser DONE ou FAILED");
            }
            return parsed;
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Status final deve ser DONE ou FAILED");
        }
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> toResultMap(Object rawResult) {
        if (rawResult instanceof Map<?, ?> map) {
            Map<String, Object> copy = new LinkedHashMap<>();
            map.forEach((k, v) -> copy.put(String.valueOf(k), v));
            return copy;
        }
        if (objectMapper != null) {
            try {
                return objectMapper.convertValue(rawResult, new TypeReference<Map<String, Object>>() {
                });
            } catch (IllegalArgumentException ignored) {
                // Encapsula valores escalares ou listas em JSON map
            }
        }
        return Map.of("value", String.valueOf(rawResult));
    }

    private void persistProjectReport(LocalTaskQueue task, Map<String, Object> resultMap, Instant createdAt) {
        Map<String, Object> payload = task.getPayloadJson() == null ? Map.of() : task.getPayloadJson();
        String projectName = firstNonBlank(
                stringVal(resultMap.get("project_name")),
                stringVal(payload.get("project_name")),
                "projeto-" + task.getId()
        );
        if (projectName.length() > 120) {
            projectName = projectName.substring(0, 120);
        }
        String originalPrompt = firstNonBlank(
                stringVal(resultMap.get("original_prompt")),
                stringVal(payload.get("prompt")),
                stringVal(payload.get("project_prompt")),
                "CODE_FACTORY task #" + task.getId()
        );
        String architectureSummary = firstNonBlank(
                stringVal(resultMap.get("architecture_summary")),
                stringVal(resultMap.get("report_excerpt")),
                stringVal(resultMap.get("status")),
                "Relatorio gerado pelo 03-local-worker"
        );
        String futureImprovements = firstNonBlank(
                stringVal(resultMap.get("future_improvements")),
                "Revisar backlog tecnico no ULTRON_REPORT.md"
        );
        ProjectReport savedReport = projectReportRepo.save(new ProjectReport(
                projectName,
                originalPrompt,
                architectureSummary,
                futureImprovements,
                createdAt
        ));
        if (obsidianBridgeService != null) {
            obsidianBridgeService.mirrorProjectReportNonBlocking(savedReport);
        }
    }

    private static String stringVal(Object value) {
        return value == null ? "" : String.valueOf(value).trim();
    }

    private static String firstNonBlank(String... candidates) {
        for (String c : candidates) {
            if (c != null && !c.isBlank()) {
                return c;
            }
        }
        return "";
    }
}
