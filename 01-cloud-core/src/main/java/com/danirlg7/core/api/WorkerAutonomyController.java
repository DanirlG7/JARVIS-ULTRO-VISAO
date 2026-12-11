package com.danirlg7.core.api;

import com.danirlg7.core.node.LocalTaskQueue;
import com.danirlg7.core.node.LocalTaskQueueRepository;
import com.danirlg7.core.node.LocalWorkerActionClient;
import com.danirlg7.core.node.ProjectReport;
import com.danirlg7.core.node.ProjectReportRepository;
import com.danirlg7.core.node.TaskStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@RestController
public class WorkerAutonomyController {

    private static final Set<String> ALLOWED_TASK_TYPES = Set.of("FILE_JANITOR", "CODE_FACTORY", "RAG_INDEX");

    public record ListFilesRequest(
            @NotBlank @Size(max = 500) String path,
            @Min(1) @Max(200) Integer maxEntries
    ) {
    }

    public record ReadFileRequest(
            @NotBlank @Size(max = 500) String path,
            @Min(256) @Max(131072) Integer maxBytes
    ) {
    }

    public record RunShortcutRequest(
            @NotBlank @Size(max = 60) String action,
            @NotBlank @Size(max = 500) String target
    ) {
    }

    public record EnqueueTaskRequest(
            @NotBlank @Size(max = 40) String taskType,
            Map<String, Object> payload
    ) {
    }

    public record WorkerTaskView(
            Long id,
            String taskType,
            Map<String, Object> payload,
            Map<String, Object> result,
            String status,
            Instant createdAt,
            Instant completedAt
    ) {
        static WorkerTaskView from(LocalTaskQueue entity) {
            return new WorkerTaskView(
                    entity.getId(),
                    entity.getTaskType(),
                    entity.getPayloadJson(),
                    entity.getResultJson(),
                    entity.getStatus().name(),
                    entity.getCreatedAt(),
                    entity.getCompletedAt()
            );
        }
    }

    public record ProjectReportView(
            Long id,
            String projectName,
            String originalPrompt,
            String architectureSummary,
            String futureImprovements,
            Instant createdAt
    ) {
        static ProjectReportView from(ProjectReport r) {
            return new ProjectReportView(
                    r.getId(),
                    r.getProjectName(),
                    r.getOriginalPrompt(),
                    r.getArchitectureSummary(),
                    r.getFutureImprovements(),
                    r.getCreatedAt()
            );
        }
    }

    private final LocalWorkerActionClient workerClient;
    private final LocalTaskQueueRepository taskQueueRepo;
    private final ProjectReportRepository projectReportRepo;
    private final Clock clock;

    public WorkerAutonomyController(
            LocalWorkerActionClient workerClient,
            LocalTaskQueueRepository taskQueueRepo,
            ProjectReportRepository projectReportRepo,
            Clock clock
    ) {
        this.workerClient = workerClient;
        this.taskQueueRepo = taskQueueRepo;
        this.projectReportRepo = projectReportRepo;
        this.clock = clock;
    }

    @PostMapping("/api/worker/files/list")
    public LocalWorkerActionClient.WorkerFileListResult listFiles(@Valid @RequestBody ListFilesRequest request) {
        return workerClient.listFiles(request.path(), request.maxEntries());
    }

    @PostMapping("/api/worker/files/read")
    public LocalWorkerActionClient.WorkerFileReadResult readFile(@Valid @RequestBody ReadFileRequest request) {
        return workerClient.readFile(request.path(), request.maxBytes());
    }

    @PostMapping("/api/worker/shortcuts/run")
    public LocalWorkerActionClient.WorkerShortcutResult runShortcut(@Valid @RequestBody RunShortcutRequest request) {
        return workerClient.runShortcut(request.action(), request.target());
    }

    @GetMapping("/api/worker/tasks")
    @Transactional(readOnly = true)
    public List<WorkerTaskView> listTasks() {
        return taskQueueRepo.findTop20ByOrderByCreatedAtDescIdDesc().stream()
                .map(WorkerTaskView::from)
                .toList();
    }

    @PostMapping("/api/worker/tasks")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public WorkerTaskView enqueueTask(@Valid @RequestBody EnqueueTaskRequest request) {
        String normalizedType = request.taskType().trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_TASK_TYPES.contains(normalizedType)) {
            throw new IllegalArgumentException("taskType invalido; use FILE_JANITOR, CODE_FACTORY ou RAG_INDEX");
        }
        Map<String, Object> payload = request.payload() == null
                ? Map.of()
                : new LinkedHashMap<>(request.payload());
        LocalTaskQueue saved = taskQueueRepo.save(new LocalTaskQueue(
                normalizedType,
                payload,
                TaskStatus.PENDING,
                clock.instant()
        ));
        return WorkerTaskView.from(saved);
    }

    @GetMapping("/api/projects/reports")
    @Transactional(readOnly = true)
    public List<ProjectReportView> listProjectReports() {
        return projectReportRepo.findTop10ByOrderByCreatedAtDescIdDesc().stream()
                .map(ProjectReportView::from)
                .toList();
    }
}
