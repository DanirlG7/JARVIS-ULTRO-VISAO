package com.danirlg7.core.scheduler;

import com.danirlg7.core.integrations.telegram.TelegramNotificationService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.LocalDate;

@Component
@ConditionalOnProperty(name = "app.scheduler.enabled", havingValue = "true", matchIfMissing = true)
public class UrgencyRadarJob {

    private static final Logger log = LoggerFactory.getLogger(UrgencyRadarJob.class);

    private final UrgencyRadarService radarService;
    private final TelegramNotificationService telegramNotifier;

    @Autowired
    public UrgencyRadarJob(
            UrgencyRadarService radarService,
            TelegramNotificationService telegramNotifier
    ) {
        this.radarService = radarService;
        this.telegramNotifier = telegramNotifier;
    }

    @Scheduled(
            fixedDelayString = "${app.scheduler.radar-interval-ms:600000}",
            initialDelayString = "${app.scheduler.radar-initial-delay-ms:90000}"
    )
    public void runProactiveRadar() {
        if (telegramNotifier == null || !telegramNotifier.statusSnapshot().configured()) {
            return;
        }
        try {
            UrgencyRadarService.RadarSnapshot snapshot = radarService.buildSnapshot();
            if (snapshot.alerts().isEmpty()) {
                return;
            }
            LocalDate today = Instant.now().atZone(BriefingService.CUIABA_ZONE).toLocalDate();
            for (UrgencyRadarService.RadarAlert alert : snapshot.alerts()) {
                if (UrgencyRadarService.SEVERITY_CRITICAL.equals(alert.severity())
                        || ("INBOX".equals(alert.category()) && UrgencyRadarService.SEVERITY_HIGH.equals(alert.severity()))) {
                    String alertKey = today + ":" + alert.id();
                    String msg = "RADAR [" + alert.severity() + "] " + alert.title()
                            + (alert.summary() != null && !alert.summary().isBlank() ? "\n" + alert.summary() : "");
                    telegramNotifier.notifyDeduplicatedAlert(alertKey, msg);
                }
            }
        } catch (RuntimeException ex) {
            log.warn("Execucao do UrgencyRadarJob falhou de forma segura: {}", ex.getMessage());
        }
    }
}
