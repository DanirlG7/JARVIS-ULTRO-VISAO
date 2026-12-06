package com.danirlg7.core.integrations.telegram;

import com.danirlg7.core.ai.AiProviderException;
import com.danirlg7.core.api.ResourceNotFoundException;
import com.danirlg7.core.finops.CircuitBreakerOpenException;
import com.danirlg7.core.finops.NoEligibleProviderException;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.finops.ProviderStatus;
import com.danirlg7.core.finops.ProviderTier;
import com.danirlg7.core.finops.QuotaSummary;
import com.danirlg7.core.finops.ResourceQuotaGovernor;
import com.danirlg7.core.finops.SensitiveDataLocalRequiredException;
import com.danirlg7.core.orchestrator.AiExecutionService;
import com.danirlg7.core.scheduler.BriefingService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

@Service
public class TelegramBotService {

    private static final Logger log = LoggerFactory.getLogger(TelegramBotService.class);
    private static final DateTimeFormatter CUIABA_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");
    private static final int MAX_INPUT_CHARS = 16000;

    private final TelegramProperties properties;
    private final TelegramClient telegramClient;
    private final TelegramNotificationService notificationService;
    private final AiExecutionService aiExecutionService;
    private final BriefingService briefingService;
    private final ResourceQuotaGovernor governor;
    private final Clock clock;

    private final AtomicLong nextOffset = new AtomicLong(0L);
    private final AtomicReference<Persona> activePersona = new AtomicReference<>(Persona.JARVIS);
    private final AtomicReference<Long> activeConversationId = new AtomicReference<>(null);
    private final AtomicReference<Persona> activeConversationPersona = new AtomicReference<>(null);

    public TelegramBotService(
            TelegramProperties properties,
            TelegramClient telegramClient,
            TelegramNotificationService notificationService,
            AiExecutionService aiExecutionService,
            BriefingService briefingService,
            ResourceQuotaGovernor governor,
            Clock clock
    ) {
        this.properties = properties;
        this.telegramClient = telegramClient;
        this.notificationService = notificationService;
        this.aiExecutionService = aiExecutionService;
        this.briefingService = briefingService;
        this.governor = governor;
        this.clock = clock;
    }

    public int pollAndProcessUpdates() {
        if (!properties.isPollingActive()) {
            return 0;
        }
        List<TelegramClient.TelegramUpdate> updates = telegramClient.getUpdates(
                nextOffset.get(),
                properties.getBoundedPollTimeoutSeconds()
        );
        notificationService.markPollSuccess();

        int processed = 0;
        for (TelegramClient.TelegramUpdate update : updates) {
            nextOffset.accumulateAndGet(update.updateId() + 1L, Math::max);
            handleUpdate(update);
            processed++;
        }
        return processed;
    }

    public void handleUpdate(TelegramClient.TelegramUpdate update) {
        if (update == null || update.message() == null) {
            return;
        }
        TelegramClient.TelegramMessage msg = update.message();
        if (msg.senderIsBot()) {
            return;
        }
        if (!isAuthorizedChat(msg.chatId())) {
            log.warn("Mensagem Telegram ignorada de chat nao autorizado (updateId={})", update.updateId());
            return;
        }

        String text = msg.text() == null ? "" : msg.text().trim();
        if (text.isEmpty()) {
            sendReplySafely(msg.chatId(), "Envie uma mensagem de texto ou /help para listar os comandos.");
            return;
        }
        if (text.length() > MAX_INPUT_CHARS) {
            sendReplySafely(msg.chatId(), "Mensagem muito longa (maximo " + MAX_INPUT_CHARS + " caracteres).");
            return;
        }

        String reply = dispatchMessage(text);
        sendReplySafely(msg.chatId(), reply);
    }

    long getNextOffset() {
        return nextOffset.get();
    }

    private String dispatchMessage(String text) {
        if (!text.startsWith("/")) {
            return executeAsk(activePersona.get(), text);
        }

        int spaceIdx = indexOfWhitespace(text);
        String rawCommand = spaceIdx < 0 ? text : text.substring(0, spaceIdx);
        String argument = spaceIdx < 0 ? "" : text.substring(spaceIdx).trim();

        int mentionIdx = rawCommand.indexOf('@');
        String command = (mentionIdx >= 0 ? rawCommand.substring(0, mentionIdx) : rawCommand)
                .toLowerCase(Locale.ROOT);

        return switch (command) {
            case "/start", "/help" -> buildHelpText();
            case "/status", "/quotas" -> buildStatusText();
            case "/briefing" -> handleBriefingCommand(argument);
            case "/novo", "/nova", "/reset" -> handleResetConversation();
            case "/jarvis" -> handlePersonaCommand(Persona.JARVIS, argument);
            case "/ultron" -> handlePersonaCommand(Persona.ULTRON, argument);
            case "/visao" -> handlePersonaCommand(Persona.VISAO, argument);
            case "/debate" -> handleDebateCommand(argument);
            default -> "Comando nao reconhecido. Envie /help para listar os comandos disponiveis.";
        };
    }

    private String handlePersonaCommand(Persona target, String argument) {
        Persona previous = activePersona.getAndSet(target);
        if (previous != target) {
            activeConversationId.set(null);
            activeConversationPersona.set(target);
        }
        if (argument.isBlank()) {
            return "Persona ativa alterada para " + target.name() + ". Envie sua mensagem.";
        }
        return executeAsk(target, argument);
    }

    private String handleResetConversation() {
        activeConversationId.set(null);
        activeConversationPersona.set(null);
        return "Nova conversa iniciada. Persona ativa: " + activePersona.get().name() + ".";
    }

    private String handleBriefingCommand(String argument) {
        String normalized = argument.trim().toLowerCase(Locale.ROOT);
        BriefingService.BriefingView view;
        if (normalized.equals("closing") || normalized.equals("fechamento") || normalized.equals("noite")) {
            view = briefingService.generateEveningClosing(false, false, false);
        } else if (normalized.equals("morning") || normalized.equals("matinal") || normalized.equals("manha")) {
            view = briefingService.generateMorningBriefing(false, false, false);
        } else if (normalized.isEmpty()) {
            String todayCuiaba = LocalDate.now(clock.withZone(BriefingService.CUIABA_ZONE)).toString();
            Optional<BriefingService.BriefingView> latestToday = briefingService.findLatestBriefing()
                    .filter(b -> todayCuiaba.equals(b.briefingDate()));
            view = latestToday.orElseGet(() -> briefingService.generateMorningBriefing(false, false, false));
        } else {
            return "Uso: /briefing [morning|closing]";
        }

        String header = "CLOSING".equalsIgnoreCase(view.type())
                ? "U.L.T.R.O.N. — Fechamento Noturno"
                : "J.A.R.V.I.S. — Briefing Matinal";
        if (view.catchUp()) {
            header += " [CATCH-UP]";
        }
        return header + "\n\n" + view.summary();
    }

    private String handleDebateCommand(String idea) {
        if (idea.isBlank()) {
            return "Uso: /debate <ideia ou decisao para analisar>";
        }
        try {
            AiExecutionService.DebateCommandResult res = aiExecutionService.debate(idea, null, "NORMAL", false);
            StringBuilder sb = new StringBuilder();
            sb.append("ARENA DE DEBATE\n\n")
                    .append("OPCAO A (J.A.R.V.I.S.):\n").append(res.optionA()).append("\n\n")
                    .append("OPCAO B (U.L.T.R.O.N.):\n").append(res.optionB()).append("\n\n")
                    .append("SINTESE (V.I.S.A.O.):\n").append(res.synthesis()).append("\n\n")
                    .append("[")
                    .append(res.callsCount())
                    .append(" chamadas · ")
                    .append(res.totalTokensIn())
                    .append("+")
                    .append(res.totalTokensOut())
                    .append(" tok]");
            if (res.burnRateAlert() && res.warnings() != null && !res.warnings().isEmpty()) {
                sb.append("\nAlerta FinOps: ").append(String.join("; ", res.warnings()));
            }
            return sb.toString();
        } catch (RuntimeException ex) {
            return formatAiError(ex);
        }
    }

    private String executeAsk(Persona persona, String message) {
        Long convId = (activeConversationPersona.get() == persona) ? activeConversationId.get() : null;
        try {
            AiExecutionService.AskCommandResult res = callAsk(persona, message, convId);
            activeConversationId.set(res.conversationId());
            activeConversationPersona.set(persona);

            StringBuilder sb = new StringBuilder(res.reply());
            sb.append("\n\n[")
                    .append(res.persona())
                    .append(" · ")
                    .append(res.provider())
                    .append(" · ")
                    .append(res.tokensIn())
                    .append("+")
                    .append(res.tokensOut())
                    .append(" tok]");
            if (res.burnRateAlert() && res.warning() != null && !res.warning().isBlank()) {
                sb.append("\n").append(res.warning());
            }
            return sb.toString();
        } catch (RuntimeException ex) {
            return formatAiError(ex);
        }
    }

    private AiExecutionService.AskCommandResult callAsk(Persona persona, String message, Long convId) {
        try {
            return aiExecutionService.ask(persona.name(), message, "NORMAL", false, convId);
        } catch (ResourceNotFoundException ex) {
            if (convId != null) {
                activeConversationId.set(null);
                return aiExecutionService.ask(persona.name(), message, "NORMAL", false, null);
            }
            throw ex;
        }
    }

    private String buildStatusText() {
        ZonedDateTime cuiabaNow = clock.instant().atZone(BriefingService.CUIABA_ZONE);
        boolean localOnline = governor.isLocalNodeOnline();
        List<ResourceQuotaGovernor.NodeStatusSummary> nodes = governor.summarizeNodes();
        List<QuotaSummary> quotas = governor.summarizeQuotas();

        StringBuilder sb = new StringBuilder();
        sb.append("STATUS DO ECOSSISTEMA (")
                .append(cuiabaNow.format(CUIABA_FMT))
                .append(" Cuiaba)\n");
        sb.append("PC Local: ").append(localOnline ? "ONLINE" : "OFFLINE");
        if (!nodes.isEmpty()) {
            sb.append(" (");
            for (int i = 0; i < nodes.size(); i++) {
                if (i > 0) {
                    sb.append(", ");
                }
                ResourceQuotaGovernor.NodeStatusSummary node = nodes.get(i);
                sb.append(node.nodeName()).append("=").append(node.state());
            }
            sb.append(")");
        }
        sb.append("\nPersona ativa no chat: ").append(activePersona.get().name());

        sb.append("\n\nCotas FREE_POOL ativas:");
        int shown = 0;
        for (QuotaSummary q : quotas) {
            if (q.tier() != ProviderTier.FREE_POOL || q.status() == ProviderStatus.DISABLED) {
                continue;
            }
            shown++;
            sb.append("\n- ").append(q.providerName())
                    .append(" [").append(q.status()).append("]: ")
                    .append(q.requestsUsedToday() == null ? 0 : q.requestsUsedToday());
            if (q.dailyRequestLimit() != null) {
                sb.append("/").append(q.dailyRequestLimit()).append(" req");
            } else {
                sb.append(" req");
            }
            if (q.burnRateAlert()) {
                sb.append(" (!>=80%)");
            }
        }
        if (shown == 0) {
            sb.append("\n- Nenhum provedor FREE_POOL ativo.");
        }
        return sb.toString();
    }

    private String buildHelpText() {
        return """
                Ecossistema J.A.R.V.I.S. / U.L.T.R.O.N. / V.I.S.A.O.
                Persona ativa atual: %s

                Comandos disponiveis:
                /jarvis <msg> - Pergunta ao J.A.R.V.I.S. (Opcao A)
                /ultron <msg> - Pergunta ao U.L.T.R.O.N. (Opcao B)
                /visao <msg> - Pergunta ao V.I.S.A.O. (sintese)
                /debate <ideia> - Arena de Debate (3 chamadas)
                /briefing [morning|closing] - Briefing do dia
                /quotas ou /status - Estado do PC e cotas FREE_POOL
                /novo - Reinicia o contexto da conversa atual
                /help - Exibe esta ajuda

                Texto livre sem "/" vai para a persona ativa.""".formatted(activePersona.get().name());
    }

    private String formatAiError(RuntimeException ex) {
        if (ex instanceof CircuitBreakerOpenException) {
            return "Circuit breaker ativo (limite de 30 chamadas em 10 min). Aguarde alguns minutos.";
        }
        if (ex instanceof SensitiveDataLocalRequiredException) {
            return "Dados sensiveis exigem o no local (Ollama) online.";
        }
        if (ex instanceof NoEligibleProviderException) {
            return "Nenhum provedor de IA elegivel disponivel no momento.";
        }
        if (ex instanceof AiProviderException ape) {
            if (ape.isTimeout()) {
                return "Timeout ao consultar o provedor de IA. Tente novamente em instantes.";
            }
            if (Integer.valueOf(429).equals(ape.getHttpStatus())) {
                return "Provedor atingiu rate limit (429) e entrou em cooldown.";
            }
            return "Provedor de IA indisponivel no momento (HTTP "
                    + (ape.getHttpStatus() == null ? "502" : ape.getHttpStatus()) + ").";
        }
        if (ex instanceof IllegalArgumentException) {
            return "Entrada invalida para processamento.";
        }
        log.warn("Erro inesperado ao processar comando Telegram: {}", ex.getClass().getSimpleName());
        return "Falha interna ao processar comando no nucleo.";
    }

    private boolean isAuthorizedChat(String incomingChatId) {
        if (!properties.isConfigured() || incomingChatId == null || incomingChatId.isBlank()) {
            return false;
        }
        byte[] expected = properties.getChatId().trim().getBytes(StandardCharsets.UTF_8);
        byte[] actual = incomingChatId.trim().getBytes(StandardCharsets.UTF_8);
        return MessageDigest.isEqual(expected, actual);
    }

    private void sendReplySafely(String chatId, String text) {
        try {
            telegramClient.sendMessage(chatId, text);
            notificationService.markPollSuccess();
        } catch (RuntimeException ex) {
            String safeErr = TelegramClient.sanitizeSecrets(ex.getMessage(), properties.getBotToken());
            notificationService.markPollError(safeErr);
            log.warn("Falha ao enviar resposta Telegram: {}", safeErr);
        }
    }

    private static int indexOfWhitespace(String text) {
        for (int i = 0; i < text.length(); i++) {
            if (Character.isWhitespace(text.charAt(i))) {
                return i;
            }
        }
        return -1;
    }
}
