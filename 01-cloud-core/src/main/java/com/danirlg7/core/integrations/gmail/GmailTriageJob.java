package com.danirlg7.core.integrations.gmail;

import com.danirlg7.core.finops.ResourceQuotaGovernor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Agendamento de triagem automatica de Gmail (executa somente quando configurado e PC local online).
 */
@Component
@ConditionalOnProperty(name = "app.scheduler.enabled", havingValue = "true", matchIfMissing = true)
public class GmailTriageJob {

    private static final Logger log = LoggerFactory.getLogger(GmailTriageJob.class);

    private final GmailTriageService triageService;
    private final ResourceQuotaGovernor governor;

    public GmailTriageJob(GmailTriageService triageService, ResourceQuotaGovernor governor) {
        this.triageService = triageService;
        this.governor = governor;
    }

    @Scheduled(
            fixedDelayString = "${app.gmail.poll-interval-ms:1800000}",
            initialDelayString = "${app.gmail.poll-initial-delay-ms:180000}"
    )
    public void runScheduledTriage() {
        if (!triageService.isConfigured() || !governor.isLocalNodeOnline()) {
            return;
        }
        try {
            triageService.runTriage(null, null);
        } catch (RuntimeException ex) {
            log.warn("Triagem automatica de Gmail ignorada/falhou de forma segura: {}", ex.getClass().getSimpleName());
        }
    }
}
