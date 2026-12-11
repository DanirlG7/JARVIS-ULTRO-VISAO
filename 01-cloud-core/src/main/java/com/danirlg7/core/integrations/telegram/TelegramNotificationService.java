package com.danirlg7.core.integrations.telegram;

import com.danirlg7.core.scheduler.BriefingService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

@Service
public class TelegramNotificationService {

    public record TelegramStatusSnapshot(
            boolean enabled,
            boolean configured,
            boolean pollingEnabled,
            boolean pollingActive,
            Instant lastPollSuccessAt,
            Instant lastAlertSentAt,
            String lastError
    ) {
    }

    public record TestSendResult(
            boolean configured,
            boolean sent,
            String detail
    ) {
    }

    private static final Logger log = LoggerFactory.getLogger(TelegramNotificationService.class);
    private static final DateTimeFormatter CUIABA_TS = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    private final TelegramProperties properties;
    private final TelegramClient telegramClient;
    private final Clock clock;
    private final Map<String, LocalDate> burnAlertSentDates = new ConcurrentHashMap<>();

    private volatile Instant lastPollSuccessAt;
    private volatile Instant lastAlertSentAt;
    private volatile String lastError;

    public TelegramNotificationService(
            TelegramProperties properties,
            TelegramClient telegramClient,
            Clock clock
    ) {
        this.properties = properties;
        this.telegramClient = telegramClient;
        this.clock = clock;
        if (properties.isEnabled() && properties.hasValidToken() && !properties.hasValidChatId()) {
            log.warn("TELEGRAM_BOT_TOKEN definido, mas TELEGRAM_CHAT_ID invalido ou ausente; integracao Telegram desativada");
        }
    }

    public void notifyBriefing(BriefingService.BriefingView view) {
        if (!properties.isConfigured() || view == null) {
            return;
        }
        String header = "CLOSING".equalsIgnoreCase(view.type())
                ? "U.L.T.R.O.N. — Fechamento Noturno"
                : "J.A.R.V.I.S. — Briefing Matinal";
        if (view.catchUp()) {
            header += " [CATCH-UP]";
        }
        String body = header + "\n\n" + (view.summary() == null ? "" : view.summary().trim());
        sendAlertSafely(body, "briefing-" + view.type());
    }

    public void notifyBurnRateAlert(String providerName, String warningMessage) {
        if (!properties.isConfigured() || providerName == null || providerName.isBlank()) {
            return;
        }
        LocalDate todayCuiaba = clock.instant().atZone(BriefingService.CUIABA_ZONE).toLocalDate();
        AtomicBoolean shouldNotify = new AtomicBoolean(false);
        burnAlertSentDates.compute(providerName, (ignored, lastDate) -> {
            if (lastDate == null || lastDate.isBefore(todayCuiaba)) {
                shouldNotify.set(true);
                return todayCuiaba;
            }
            return lastDate;
        });
        if (!shouldNotify.get()) {
            return;
        }
        if (burnAlertSentDates.size() > 100) {
            burnAlertSentDates.entrySet().removeIf(entry -> entry.getValue().isBefore(todayCuiaba));
        }

        String detail = (warningMessage == null || warningMessage.isBlank())
                ? "Consumo >= 80% da cota diaria."
                : warningMessage.trim();
        String text = "[FinOps U.L.T.R.O.N.] Alerta de burn rate (>= 80%)\n"
                + "Provedor: " + providerName + "\n"
                + detail;

        if (!sendAlertSafely(text, "burn-rate-" + providerName)) {
            burnAlertSentDates.remove(providerName, todayCuiaba);
        }
    }

    public void sendProactiveMessage(String message) {
        if (!properties.isConfigured() || message == null || message.isBlank()) {
            return;
        }
        sendAlertSafely(message.trim(), "proactive");
    }

    public void notifyDeduplicatedAlert(String alertKey, String message) {
        if (!properties.isConfigured() || alertKey == null || alertKey.isBlank() || message == null || message.isBlank()) {
            return;
        }
        LocalDate todayCuiaba = clock.instant().atZone(BriefingService.CUIABA_ZONE).toLocalDate();
        AtomicBoolean shouldNotify = new AtomicBoolean(false);
        burnAlertSentDates.compute("radar:" + alertKey.trim(), (ignored, lastDate) -> {
            if (lastDate == null || lastDate.isBefore(todayCuiaba)) {
                shouldNotify.set(true);
                return todayCuiaba;
            }
            return lastDate;
        });
        if (!shouldNotify.get()) {
            return;
        }
        if (burnAlertSentDates.size() > 200) {
            burnAlertSentDates.entrySet().removeIf(entry -> entry.getValue().isBefore(todayCuiaba));
        }
        if (!sendAlertSafely(message.trim(), "radar-" + alertKey)) {
            burnAlertSentDates.remove("radar:" + alertKey.trim(), todayCuiaba);
        }
    }

    public TestSendResult sendTestNotification(String customMessage) {
        if (!properties.isConfigured()) {
            return new TestSendResult(
                    false,
                    false,
                    "Integracao Telegram nao configurada (defina TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID numerico)"
            );
        }
        String text = (customMessage != null && !customMessage.isBlank())
                ? customMessage.trim()
                : "J.A.R.V.I.S. / U.L.T.R.O.N.: canal Telegram operacional ("
                + clock.instant().atZone(BriefingService.CUIABA_ZONE).format(CUIABA_TS) + " Cuiaba).";
        try {
            telegramClient.sendMessage(properties.getChatId().trim(), text);
            lastAlertSentAt = clock.instant();
            lastError = null;
            return new TestSendResult(true, true, "Mensagem de teste enviada ao Telegram");
        } catch (TelegramClientException ex) {
            String safeErr = TelegramClient.sanitizeSecrets(ex.getMessage(), properties.getBotToken());
            lastError = safeErr;
            return new TestSendResult(true, false, safeErr);
        }
    }

    public void markPollSuccess() {
        lastPollSuccessAt = clock.instant();
        lastError = null;
    }

    public void markPollError(String error) {
        lastError = TelegramClient.sanitizeSecrets(error, properties.getBotToken());
    }

    public TelegramStatusSnapshot statusSnapshot() {
        return new TelegramStatusSnapshot(
                properties.isEnabled(),
                properties.isConfigured(),
                properties.isPollingEnabled(),
                properties.isPollingActive(),
                lastPollSuccessAt,
                lastAlertSentAt,
                lastError
        );
    }

    private boolean sendAlertSafely(String text, String alertKind) {
        try {
            telegramClient.sendMessage(properties.getChatId().trim(), text);
            lastAlertSentAt = clock.instant();
            lastError = null;
            return true;
        } catch (RuntimeException ex) {
            String safeErr = TelegramClient.sanitizeSecrets(ex.getMessage(), properties.getBotToken());
            lastError = safeErr;
            log.warn("Falha ao enviar alerta Telegram ({}): {}", alertKind, safeErr);
            return false;
        }
    }
}
