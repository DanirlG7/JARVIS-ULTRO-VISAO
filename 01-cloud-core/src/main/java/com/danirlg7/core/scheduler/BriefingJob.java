package com.danirlg7.core.scheduler;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.scheduler.enabled", havingValue = "true", matchIfMissing = true)
public class BriefingJob {

    private final BriefingService briefingService;

    public BriefingJob(BriefingService briefingService) {
        this.briefingService = briefingService;
    }

    @Scheduled(cron = "0 30 6 * * *", zone = "America/Cuiaba")
    public void runMorningBriefing() {
        briefingService.generateMorningBriefing(false, false);
    }
}
