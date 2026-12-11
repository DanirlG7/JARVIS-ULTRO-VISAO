package com.danirlg7.core.api;

import com.danirlg7.core.scheduler.BackupHistory;
import com.danirlg7.core.scheduler.BackupHistoryService;
import com.danirlg7.core.scheduler.BriefingService;
import com.danirlg7.core.scheduler.DailyEventInbox;
import com.danirlg7.core.scheduler.DailyEventInboxRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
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
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

@RestController
public class BriefingController {

    public record BriefingsResponse(
            List<BriefingService.BriefingView> briefings,
            BriefingService.BriefingView latest,
            String serverTimeCuiaba
    ) {
    }

    public record RunBriefingRequest(
            @Size(max = 20) String type,
            Boolean force
    ) {
    }

    public record CreateInboxItemRequest(
            @Size(max = 50) @Pattern(regexp = "^$|^[A-Za-z0-9_-]{1,40}$") String source,
            @NotBlank @Size(max = 32) @Pattern(regexp = "^[A-Za-z0-9_-]{1,32}$") String category,
            @NotBlank @Size(max = 4000) String summary,
            Instant dueDate,
            @Size(max = 15) String priority
    ) {
    }

    public record InboxItemResponse(
            Long id,
            String source,
            String category,
            String summary,
            Instant dueDate,
            String priority,
            boolean acknowledged
    ) {
        static InboxItemResponse from(DailyEventInbox item) {
            return new InboxItemResponse(
                    item.getId(),
                    item.getSource(),
                    item.getCategory(),
                    item.getSummary(),
                    item.getDueDate(),
                    item.getPriority(),
                    item.isAcknowledged()
            );
        }
    }

    public record BackupHistoryResponse(
            Long id,
            String backupDate,
            String fileName,
            long sizeBytes,
            boolean remoteSynced,
            boolean verifiedRestore,
            String status,
            String details,
            Instant createdAt
    ) {
        static BackupHistoryResponse from(BackupHistory entity) {
            return new BackupHistoryResponse(
                    entity.getId(),
                    entity.getBackupDate().toString(),
                    entity.getFileName(),
                    entity.getSizeBytes(),
                    entity.isRemoteSynced(),
                    entity.isVerifiedRestore(),
                    entity.getStatus(),
                    entity.getDetails(),
                    entity.getCreatedAt()
            );
        }
    }

    private final BriefingService briefingService;
    private final DailyEventInboxRepository inboxRepo;
    private final BackupHistoryService backupHistoryService;
    private final Clock clock;

    public BriefingController(
            BriefingService briefingService,
            DailyEventInboxRepository inboxRepo,
            Clock clock
    ) {
        this(briefingService, inboxRepo, null, clock);
    }

    @Autowired
    public BriefingController(
            BriefingService briefingService,
            DailyEventInboxRepository inboxRepo,
            BackupHistoryService backupHistoryService,
            Clock clock
    ) {
        this.briefingService = briefingService;
        this.inboxRepo = inboxRepo;
        this.backupHistoryService = backupHistoryService;
        this.clock = clock;
    }

    @GetMapping("/api/briefings")
    @Transactional(readOnly = true)
    public BriefingsResponse listBriefings() {
        List<BriefingService.BriefingView> briefings = briefingService.listRecentBriefings();
        BriefingService.BriefingView latest = briefings.isEmpty() ? null : briefings.getFirst();
        String cuiabaNow = clock.instant().atZone(BriefingService.CUIABA_ZONE)
                .format(DateTimeFormatter.ISO_OFFSET_DATE_TIME);
        return new BriefingsResponse(briefings, latest, cuiabaNow);
    }

    @PostMapping("/api/briefings/run")
    public BriefingService.BriefingView runBriefing(@RequestBody(required = false) @Valid RunBriefingRequest request) {
        String rawType = request == null || request.type() == null || request.type().isBlank()
                ? "MORNING"
                : request.type().trim().toUpperCase(Locale.ROOT);
        boolean force = request != null && Boolean.TRUE.equals(request.force());
        return switch (rawType) {
            case "MORNING" -> briefingService.generateMorningBriefing(false, force);
            case "CLOSING" -> briefingService.generateEveningClosing(false, force);
            default -> throw new IllegalArgumentException("Tipo invalido: use MORNING ou CLOSING");
        };
    }

    @PostMapping("/api/briefings/{id}/ack")
    @Transactional
    public BriefingService.BriefingView acknowledgeBriefing(@PathVariable("id") Long id) {
        DailyEventInbox item = inboxRepo.findById(id)
                .filter(entry -> BriefingService.BRIEFING_SOURCES.contains(entry.getSource()))
                .orElseThrow(() -> new ResourceNotFoundException("Briefing nao encontrado"));
        item.setAcknowledged(true);
        return BriefingService.toView(inboxRepo.save(item));
    }

    @GetMapping("/api/inbox")
    @Transactional(readOnly = true)
    public List<InboxItemResponse> listInbox() {
        return briefingService.listInboxItems().stream()
                .map(InboxItemResponse::from)
                .toList();
    }

    @PostMapping("/api/inbox")
    @Transactional
    public ResponseEntity<InboxItemResponse> createInboxItem(@Valid @RequestBody CreateInboxItemRequest request) {
        String source = (request.source() == null || request.source().isBlank())
                ? "HUD"
                : request.source().trim().toUpperCase(Locale.ROOT);
        if (BriefingService.BRIEFING_SOURCES.contains(source)) {
            throw new IllegalArgumentException("Origem reservada ao agendador do nucleo");
        }
        String category = request.category().trim().toUpperCase(Locale.ROOT);
        String priority = BriefingService.normalizeInboxPriority(request.priority());
        DailyEventInbox saved = inboxRepo.save(new DailyEventInbox(
                source,
                category,
                request.summary().trim(),
                request.dueDate(),
                priority,
                false
        ));
        return ResponseEntity.status(HttpStatus.CREATED).body(InboxItemResponse.from(saved));
    }

    @PostMapping("/api/inbox/{id}/ack")
    @Transactional
    public InboxItemResponse acknowledgeInboxItem(@PathVariable("id") Long id) {
        DailyEventInbox item = inboxRepo.findById(id)
                .filter(entry -> !BriefingService.BRIEFING_SOURCES.contains(entry.getSource()))
                .orElseThrow(() -> new ResourceNotFoundException("Item da inbox nao encontrado"));
        item.setAcknowledged(true);
        return InboxItemResponse.from(inboxRepo.save(item));
    }

    @GetMapping("/api/backups")
    @Transactional(readOnly = true)
    public List<BackupHistoryResponse> listBackups() {
        if (backupHistoryService == null) {
            return List.of();
        }
        return backupHistoryService.findRecent().stream()
                .map(BackupHistoryResponse::from)
                .toList();
    }
}
