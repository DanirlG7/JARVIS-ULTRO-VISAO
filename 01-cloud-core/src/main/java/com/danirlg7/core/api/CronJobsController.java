package com.danirlg7.core.api;

import com.danirlg7.core.finops.ResourceQuotaGovernor;
import com.danirlg7.core.integrations.gmail.GmailTriageService;
import com.danirlg7.core.integrations.telegram.TelegramNotificationService;
import com.danirlg7.core.scheduler.BriefingService;
import com.danirlg7.core.scheduler.JobExecutionLock;
import com.danirlg7.core.scheduler.UrgencyRadarService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;

/**
 * Endpoints disparados pelo cron-job.org com X-Cron-Secret (travas 6, 7 e 13).
 * Todos os jobs sao idempotentes via JobExecutionLock (pg_try_advisory_xact_lock no Neon).
 */
@RestController
@RequestMapping("/internal/jobs")
public class CronJobsController {

    private static final Logger log = LoggerFactory.getLogger(CronJobsController.class);

    public record JobTriggerResponse(
            String job,
            String status,
            String reason,
            Instant executedAt
    ) {
    }

    private final JobExecutionLock jobLock;
    private final BriefingService briefingService;
    private final UrgencyRadarService radarService;
    private final TelegramNotificationService telegramNotifier;
    private final GmailTriageService gmailTriageService;
    private final ResourceQuotaGovernor governor;
    private final Clock clock;

    @Autowired
    public CronJobsController(
            JobExecutionLock jobLock,
            BriefingService briefingService,
            UrgencyRadarService radarService,
            TelegramNotificationService telegramNotifier,
            GmailTriageService gmailTriageService,
            ResourceQuotaGovernor governor,
            Clock clock
    ) {
        this.jobLock = jobLock;
        this.briefingService = briefingService;
        this.radarService = radarService;
        this.telegramNotifier = telegramNotifier;
        this.gmailTriageService = gmailTriageService;
        this.governor = governor;
        this.clock = clock;
    }

    @PostMapping("/briefing")
    public ResponseEntity<JobTriggerResponse> runMorningBriefing(
            @RequestParam(name = "force", defaultValue = "false") boolean force
    ) {
        Instant now = clock.instant();
        LocalDate today = now.atZone(BriefingService.CUIABA_ZONE).toLocalDate();
        String lockKey = "job:briefing:" + today;
        Optional<JobTriggerResponse> result = jobLock.executeIfUnlocked(lockKey, () -> {
            briefingService.generateMorningBriefing(false, force);
            return new JobTriggerResponse("briefing", "executed", "ok", now);
        });
        return ResponseEntity.ok(result.orElseGet(
                () -> new JobTriggerResponse("briefing", "skipped", "locked", now)
        ));
    }

    @PostMapping("/closing")
    public ResponseEntity<JobTriggerResponse> runEveningClosing(
            @RequestParam(name = "force", defaultValue = "false") boolean force
    ) {
        Instant now = clock.instant();
        LocalDate today = now.atZone(BriefingService.CUIABA_ZONE).toLocalDate();
        String lockKey = "job:closing:" + today;
        Optional<JobTriggerResponse> result = jobLock.executeIfUnlocked(lockKey, () -> {
            briefingService.generateEveningClosing(false, force);
            return new JobTriggerResponse("closing", "executed", "ok", now);
        });
        return ResponseEntity.ok(result.orElseGet(
                () -> new JobTriggerResponse("closing", "skipped", "locked", now)
        ));
    }

    @PostMapping("/radar")
    public ResponseEntity<JobTriggerResponse> runUrgencyRadar() {
        Instant now = clock.instant();
        LocalDate today = now.atZone(BriefingService.CUIABA_ZONE).toLocalDate();
        Optional<JobTriggerResponse> result = jobLock.executeIfUnlocked("job:radar", () -> {
            UrgencyRadarService.RadarSnapshot snapshot = radarService.buildSnapshot();
            int notified = 0;
            if (telegramNotifier != null && !snapshot.alerts().isEmpty()) {
                for (UrgencyRadarService.RadarAlert alert : snapshot.alerts()) {
                    if (UrgencyRadarService.SEVERITY_CRITICAL.equals(alert.severity())
                            || ("INBOX".equals(alert.category()) && UrgencyRadarService.SEVERITY_HIGH.equals(alert.severity()))) {
                        String alertKey = today + ":" + alert.id();
                        String msg = "RADAR [" + alert.severity() + "] " + alert.title()
                                + (alert.summary() != null && !alert.summary().isBlank() ? "\n" + alert.summary() : "");
                        telegramNotifier.notifyDeduplicatedAlert(alertKey, msg);
                        notified++;
                    }
                }
            }
            return new JobTriggerResponse("radar", "executed", "alerts=" + notified, now);
        });
        return ResponseEntity.ok(result.orElseGet(
                () -> new JobTriggerResponse("radar", "skipped", "locked", now)
        ));
    }

    @PostMapping("/gmail-triage")
    public ResponseEntity<JobTriggerResponse> runGmailTriage() {
        Instant now = clock.instant();
        Optional<JobTriggerResponse> result = jobLock.executeIfUnlocked("job:gmail-triage", () -> {
            if (!gmailTriageService.isConfigured()) {
                return new JobTriggerResponse("gmail-triage", "skipped", "gmail_not_configured", now);
            }
            if (!governor.isLocalNodeOnline()) {
                return new JobTriggerResponse("gmail-triage", "skipped", "worker_offline", now);
            }
            try {
                GmailTriageService.TriageRunResult triage = gmailTriageService.runTriage(null, null);
                return new JobTriggerResponse(
                        "gmail-triage",
                        "executed",
                        "processed=" + triage.newlyTriagedCount(),
                        now
                );
            } catch (RuntimeException ex) {
                log.warn("Job gmail-triage falhou de forma segura: {}", ex.getClass().getSimpleName());
                return new JobTriggerResponse("gmail-triage", "skipped", "safe_failure", now);
            }
        });
        return ResponseEntity.ok(result.orElseGet(
                () -> new JobTriggerResponse("gmail-triage", "skipped", "locked", now)
        ));
    }
}
