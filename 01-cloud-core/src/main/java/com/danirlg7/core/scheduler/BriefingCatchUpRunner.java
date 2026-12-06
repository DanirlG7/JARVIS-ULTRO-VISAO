package com.danirlg7.core.scheduler;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.scheduler.enabled", havingValue = "true", matchIfMissing = true)
public class BriefingCatchUpRunner {

    private final BriefingService briefingService;

    public BriefingCatchUpRunner(BriefingService briefingService) {
        this.briefingService = briefingService;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void onApplicationReady() {
        briefingService.runCatchUpIfDue();
    }

    @Scheduled(
            fixedDelayString = "${app.scheduler.catchup-interval-ms:300000}",
            initialDelayString = "${app.scheduler.catchup-initial-delay-ms:300000}"
    )
    public void periodicCatchUpCheck() {
        briefingService.runCatchUpIfDue();
    }
}
