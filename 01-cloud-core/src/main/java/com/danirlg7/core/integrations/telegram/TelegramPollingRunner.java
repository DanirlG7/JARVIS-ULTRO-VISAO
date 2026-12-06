package com.danirlg7.core.integrations.telegram;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Instant;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

@Component
@ConditionalOnProperty(name = "app.scheduler.enabled", havingValue = "true", matchIfMissing = true)
public class TelegramPollingRunner {

    private static final Logger log = LoggerFactory.getLogger(TelegramPollingRunner.class);
    private static final int MAX_BACKOFF_SECONDS = 60;

    private final TelegramProperties properties;
    private final TelegramBotService botService;
    private final TelegramNotificationService notificationService;
    private final Clock clock;

    private final AtomicInteger consecutiveErrors = new AtomicInteger(0);
    private final AtomicReference<Instant> nextRetryAt = new AtomicReference<>(Instant.EPOCH);

    public TelegramPollingRunner(
            TelegramProperties properties,
            TelegramBotService botService,
            TelegramNotificationService notificationService,
            Clock clock
    ) {
        this.properties = properties;
        this.botService = botService;
        this.notificationService = notificationService;
        this.clock = clock;
    }

    @Scheduled(
            fixedDelayString = "${app.telegram.poll-interval-ms:2000}",
            initialDelayString = "${app.telegram.poll-initial-delay-ms:3000}"
    )
    public void pollOnce() {
        if (!properties.isPollingActive()) {
            return;
        }
        Instant now = clock.instant();
        if (now.isBefore(nextRetryAt.get())) {
            return;
        }

        try {
            botService.pollAndProcessUpdates();
            consecutiveErrors.set(0);
            nextRetryAt.set(Instant.EPOCH);
        } catch (RuntimeException ex) {
            int failures = consecutiveErrors.incrementAndGet();
            long backoffSeconds = Math.min(MAX_BACKOFF_SECONDS, 5L * failures);
            nextRetryAt.set(now.plusSeconds(backoffSeconds));
            String safeErr = TelegramClient.sanitizeSecrets(ex.getMessage(), properties.getBotToken());
            notificationService.markPollError(safeErr);
            log.warn("Erro no polling Telegram (tentativa={}, backoff={}s): {}", failures, backoffSeconds, safeErr);
        }
    }
}
