package com.danirlg7.core.api;

import com.danirlg7.core.node.LocalTaskQueue;
import com.danirlg7.core.node.LocalTaskQueueRepository;
import com.danirlg7.core.node.NodeHeartbeat;
import com.danirlg7.core.node.NodeHeartbeatRepository;
import com.danirlg7.core.node.TaskStatus;
import com.danirlg7.core.scheduler.BackupHistory;
import com.danirlg7.core.scheduler.BackupHistoryService;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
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
    private final Clock clock;

    public InternalController(
            NodeHeartbeatRepository heartbeatRepo,
            LocalTaskQueueRepository taskQueueRepo,
            Clock clock
    ) {
        this(heartbeatRepo, taskQueueRepo, null, clock);
    }

    @Autowired
    public InternalController(
            NodeHeartbeatRepository heartbeatRepo,
            LocalTaskQueueRepository taskQueueRepo,
            BackupHistoryService backupHistoryService,
            Clock clock
    ) {
        this.heartbeatRepo = heartbeatRepo;
        this.taskQueueRepo = taskQueueRepo;
        this.backupHistoryService = backupHistoryService;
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
        return new TaskDoneResponse(id, targetStatus.name(), completedAt);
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
}
