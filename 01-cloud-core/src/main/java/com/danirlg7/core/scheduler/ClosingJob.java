package com.danirlg7.core.scheduler;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.scheduler.enabled", havingValue = "true", matchIfMissing = true)
public class ClosingJob {

    private final BriefingService briefingService;

    public ClosingJob(BriefingService briefingService) {
        this.briefingService = briefingService;
    }

    @Scheduled(cron = "0 30 22 * * *", zone = "America/Cuiaba")
    public void runEveningClosing() {
        briefingService.generateEveningClosing(false, false);
    }
}
