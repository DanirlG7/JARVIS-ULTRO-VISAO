package com.danirlg7.core.integrations.obsidian;

import com.danirlg7.core.node.LocalTaskQueue;
import com.danirlg7.core.node.LocalTaskQueueRepository;
import com.danirlg7.core.node.LocalWorkerActionClient;
import com.danirlg7.core.node.ProjectReport;
import com.danirlg7.core.node.ProjectReportRepository;
import com.danirlg7.core.node.TaskStatus;
import com.danirlg7.core.node.WorkerOperationException;
import com.danirlg7.core.orchestrator.ChatConversation;
import com.danirlg7.core.orchestrator.ChatConversationRepository;
import com.danirlg7.core.persona.UserPreference;
import com.danirlg7.core.persona.UserPreferenceService;
import com.danirlg7.core.rag.KnowledgeRagService;
import com.danirlg7.core.scheduler.BriefingService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Ponte bidirecional do Cerebro Conjunto com o Obsidian:
 * - Leitura/busca combinada (vaults ao vivo via worker + pgvector local ADR-011)
 * - Escrita segura e espelhamento nao bloqueante (briefings, memorias V.I.S.A.O., licoes e CODE_FACTORY).
 */
@Service
public class ObsidianBridgeService {

    private static final Logger log = LoggerFactory.getLogger(ObsidianBridgeService.class);
    private static final ZoneId CUIABA_ZONE = ZoneId.of("America/Cuiaba");
    private static final DateTimeFormatter DATE_TIME_BR = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    public record CombinedStatus(
            boolean workerOnline,
            String workerState,
            String writeRoot,
            List<LocalWorkerActionClient.ObsidianVaultInfo> vaults,
            KnowledgeRagService.RagStatusSnapshot rag
    ) {
    }

    public record CombinedSearchResult(
            String query,
            boolean workerOnline,
            String workerError,
            int totalScanned,
            List<LocalWorkerActionClient.ObsidianNoteMatch> liveMatches,
            boolean vectorUsed,
            List<KnowledgeRagService.RagChunkMatch> semanticMatches
    ) {
    }

    public record ReindexEnqueueResult(
            Long taskId,
            String taskType,
            String status,
            String mode
    ) {
    }

    public record BrainSyncResult(
            int preferencesExported,
            int compressedMemoriesExported,
            int projectReportsExported,
            List<String> writtenFiles
    ) {
    }

    private final LocalWorkerActionClient workerClient;
    private final KnowledgeRagService ragService;
    private final LocalTaskQueueRepository taskQueueRepo;
    private final UserPreferenceService preferenceService;
    private final ChatConversationRepository conversationRepo;
    private final ProjectReportRepository projectReportRepo;
    private final Clock clock;

    @Autowired
    public ObsidianBridgeService(
            LocalWorkerActionClient workerClient,
            KnowledgeRagService ragService,
            LocalTaskQueueRepository taskQueueRepo,
            UserPreferenceService preferenceService,
            ChatConversationRepository conversationRepo,
            ProjectReportRepository projectReportRepo,
            Clock clock
    ) {
        this.workerClient = workerClient;
        this.ragService = ragService;
        this.taskQueueRepo = taskQueueRepo;
        this.preferenceService = preferenceService;
        this.conversationRepo = conversationRepo;
        this.projectReportRepo = projectReportRepo;
        this.clock = clock;
    }

    public CombinedStatus getStatus() {
        KnowledgeRagService.RagStatusSnapshot ragStatus = ragService.status();
        if (workerClient == null) {
            return new CombinedStatus(false, "OFFLINE", "", List.of(), ragStatus);
        }
        try {
            LocalWorkerActionClient.ObsidianStatusResult worker = workerClient.getObsidianStatus();
            return new CombinedStatus(
                    worker.ok(),
                    worker.state(),
                    worker.writeRoot(),
                    worker.vaults(),
                    ragStatus
            );
        } catch (WorkerOperationException ex) {
            return new CombinedStatus(false, ex.getHttpStatus() == 503 ? "UNAVAILABLE" : "OFFLINE", "", List.of(), ragStatus);
        }
    }

    public CombinedSearchResult searchCombined(String query, Integer limit, String vaultName) {
        int topK = limit == null ? 8 : Math.max(1, Math.min(20, limit));
        boolean workerOnline = false;
        String workerError = null;
        int totalScanned = 0;
        List<LocalWorkerActionClient.ObsidianNoteMatch> liveMatches = List.of();

        if (workerClient != null) {
            try {
                LocalWorkerActionClient.ObsidianSearchResult res = workerClient.searchObsidian(query, topK, vaultName);
                workerOnline = true;
                totalScanned = res.totalScanned();
                liveMatches = res.matches();
            } catch (WorkerOperationException ex) {
                workerError = ex.getMessage();
            }
        }

        KnowledgeRagService.RagSearchResponse semantic = ragService.search(query, topK, false);
        return new CombinedSearchResult(
                query == null ? "" : query.trim(),
                workerOnline,
                workerError,
                totalScanned,
                liveMatches,
                semantic.vectorUsed(),
                semantic.matches()
        );
    }

    public LocalWorkerActionClient.ObsidianWriteResult writeNote(
            String folder,
            String filename,
            String title,
            String content,
            List<String> tags,
            List<String> wikilinks,
            String mode,
            String sectionHeading,
            String source
    ) {
        if (workerClient == null) {
            throw new WorkerOperationException(503, "Worker local nao configurado");
        }
        return workerClient.writeObsidianNote(
                folder,
                filename,
                title,
                content,
                tags,
                wikilinks,
                mode,
                sectionHeading,
                source
        );
    }

    public LocalWorkerActionClient.ObsidianWriteResult appendDaily(
            String heading,
            String content,
            String date,
            List<String> tags,
            String source
    ) {
        if (workerClient == null) {
            throw new WorkerOperationException(503, "Worker local nao configurado");
        }
        return workerClient.appendObsidianDaily(heading, content, date, tags, source);
    }

    public ReindexEnqueueResult enqueueReindexAllVaults() {
        LocalTaskQueue saved = taskQueueRepo.save(new LocalTaskQueue(
                "RAG_INDEX",
                Map.of("mode", "ALL_VAULTS", "sync", true),
                TaskStatus.PENDING,
                clock.instant()
        ));
        return new ReindexEnqueueResult(saved.getId(), saved.getTaskType(), saved.getStatus().name(), "ALL_VAULTS");
    }

    public BrainSyncResult syncBrainMemoryToObsidian() {
        if (workerClient == null) {
            throw new WorkerOperationException(503, "Worker local nao configurado");
        }
        String stamp = clock.instant().atZone(CUIABA_ZONE).format(DATE_TIME_BR);
        List<String> written = new ArrayList<>();

        List<UserPreference> prefs = preferenceService != null ? preferenceService.listActive(true) : List.of();
        String prefsMd = buildPreferencesMarkdown(prefs, stamp);
        var prefsRes = workerClient.writeObsidianNote(
                "05-Jarvis-Memoria",
                "Licoes-Aprendidas.md",
                "Lições Aprendidas e Preferências (J.A.R.V.I.S.)",
                prefsMd,
                List.of("jarvis", "memoria", "preferencias"),
                List.of("00-Painel-Cerebro", "05-Jarvis-Memoria/Indice-Memoria-IA"),
                "create_or_replace",
                null,
                "jarvis-sync"
        );
        written.add(prefsRes.relativePath());

        List<ChatConversation> convs = conversationRepo != null
                ? conversationRepo.findTop20ByOrderByCreatedAtDescIdDesc().stream()
                .filter(c -> c.getCompressedSummary() != null && !c.getCompressedSummary().isBlank())
                .toList()
                : List.of();
        String memMd = buildCompressedMemoriesMarkdown(convs, stamp);
        var memRes = workerClient.writeObsidianNote(
                "05-Jarvis-Memoria",
                "Memorias-VISAO.md",
                "Memórias Comprimidas (V.I.S.Ã.O.)",
                memMd,
                List.of("visao", "memoria", "resumos"),
                List.of("00-Painel-Cerebro", "05-Jarvis-Memoria/Indice-Memoria-IA"),
                "create_or_replace",
                null,
                "visao-sync"
        );
        written.add(memRes.relativePath());

        List<ProjectReport> reports = projectReportRepo != null
                ? projectReportRepo.findTop10ByOrderByCreatedAtDescIdDesc()
                : List.of();
        String reportsMd = buildProjectReportsMarkdown(reports, stamp);
        var reportsRes = workerClient.writeObsidianNote(
                "05-Jarvis-Memoria",
                "Relatorios-Projetos.md",
                "Relatórios Mark I -> Mark II (U.L.T.R.O.N.)",
                reportsMd,
                List.of("ultron", "code-factory", "projetos"),
                List.of("00-Painel-Cerebro", "06-Projetos/JARVIS-ULTRO-VISAO"),
                "create_or_replace",
                null,
                "ultron-sync"
        );
        written.add(reportsRes.relativePath());

        return new BrainSyncResult(prefs.size(), convs.size(), reports.size(), List.copyOf(written));
    }

    public void mirrorBriefingNonBlocking(BriefingService.BriefingView view) {
        if (workerClient == null || view == null || view.summary() == null || view.summary().isBlank()) {
            return;
        }
        try {
            String heading = "CLOSING".equalsIgnoreCase(view.type())
                    ? "Fechamento Noturno (22:30)"
                    : "Briefing Matinal (06:30)";
            if (view.catchUp()) {
                heading += " [CATCH-UP]";
            }
            workerClient.appendObsidianDaily(
                    heading,
                    view.summary(),
                    view.briefingDate(),
                    List.of("briefing", view.type().toLowerCase()),
                    "CLOSING".equalsIgnoreCase(view.type()) ? "ultron" : "jarvis"
            );
        } catch (RuntimeException ex) {
            log.debug("Espelhamento de briefing no Obsidian ignorado (worker indisponivel/estado bloqueado): {}", ex.getMessage());
        }
    }

    public void mirrorProjectReportNonBlocking(ProjectReport report) {
        if (workerClient == null || report == null) {
            return;
        }
        try {
            String content = """
                    ## Solicitação Original
                    %s

                    ## Arquitetura Entregue
                    %s

                    ## Próxima Evolução (Mark II)
                    %s
                    """.formatted(
                    report.getOriginalPrompt(),
                    report.getArchitectureSummary(),
                    report.getFutureImprovements()
            );
            workerClient.writeObsidianNote(
                    "05-Jarvis-Memoria",
                    "Projeto-" + report.getProjectName(),
                    "Relatório Técnico: " + report.getProjectName(),
                    content,
                    List.of("ultron", "code-factory", "projeto"),
                    List.of("05-Jarvis-Memoria/Relatorios-Projetos", "00-Painel-Cerebro"),
                    "create_or_replace",
                    null,
                    "ultron"
            );
        } catch (RuntimeException ex) {
            log.debug("Espelhamento de relatorio CODE_FACTORY no Obsidian ignorado: {}", ex.getMessage());
        }
    }

    public void mirrorCompressedMemoryNonBlocking(ChatConversation conversation) {
        if (workerClient == null || conversation == null || conversation.getCompressedSummary() == null
                || conversation.getCompressedSummary().isBlank()) {
            return;
        }
        try {
            String title = conversation.getTitle() == null || conversation.getTitle().isBlank()
                    ? "Conversa #" + conversation.getId()
                    : conversation.getTitle();
            String body = "**Persona:** " + conversation.getPersona().name()
                    + (conversation.isContainsSensitive() ? " · **Modo Local Sensível**" : "")
                    + "\n\n" + conversation.getCompressedSummary().trim();
            workerClient.writeObsidianNote(
                    "05-Jarvis-Memoria",
                    "Memorias-VISAO.md",
                    "Memórias Comprimidas (V.I.S.Ã.O.)",
                    body,
                    List.of("visao", "memoria"),
                    List.of("00-Painel-Cerebro"),
                    "upsert_section",
                    "Conversa #" + conversation.getId() + " — " + title,
                    "visao"
            );
        } catch (RuntimeException ex) {
            log.debug("Espelhamento de memoria V.I.S.A.O. no Obsidian ignorado: {}", ex.getMessage());
        }
    }

    private static String buildPreferencesMarkdown(List<UserPreference> prefs, String stamp) {
        StringBuilder sb = new StringBuilder();
        sb.append("Atualizado em **").append(stamp).append("** (America/Cuiaba).\n\n");
        if (prefs.isEmpty()) {
            sb.append("_Nenhuma preferência ativa registrada ainda._\n");
            return sb.toString();
        }
        for (UserPreference p : prefs) {
            sb.append("- **`").append(p.getPrefKey()).append("`** [")
                    .append(p.getCategory()).append(" · ").append(p.getSource())
                    .append(" · conf=").append(p.getConfidence())
                    .append(" · x").append(p.getReinforcementCount())
                    .append(p.isSensitive() ? " · SENSÍVEL" : "")
                    .append("]: ").append(p.getPrefValue()).append('\n');
        }
        return sb.toString();
    }

    private static String buildCompressedMemoriesMarkdown(List<ChatConversation> convs, String stamp) {
        StringBuilder sb = new StringBuilder();
        sb.append("Atualizado em **").append(stamp).append("** (America/Cuiaba).\n\n");
        if (convs.isEmpty()) {
            sb.append("_Nenhuma memória comprimida registrada ainda._\n");
            return sb.toString();
        }
        for (ChatConversation c : convs) {
            String title = c.getTitle() == null || c.getTitle().isBlank() ? "Conversa #" + c.getId() : c.getTitle();
            sb.append("## Conversa #").append(c.getId()).append(" — ").append(title).append("\n\n")
                    .append("- **Persona:** ").append(c.getPersona().name())
                    .append(c.isContainsSensitive() ? " · **Local/Sensível**" : "")
                    .append("\n\n")
                    .append(c.getCompressedSummary().trim())
                    .append("\n\n");
        }
        return sb.toString();
    }

    private static String buildProjectReportsMarkdown(List<ProjectReport> reports, String stamp) {
        StringBuilder sb = new StringBuilder();
        sb.append("Atualizado em **").append(stamp).append("** (America/Cuiaba).\n\n");
        if (reports.isEmpty()) {
            sb.append("_Nenhum relatório da fábrica CODE_FACTORY registrado ainda._\n");
            return sb.toString();
        }
        for (ProjectReport r : reports) {
            sb.append("## ").append(r.getProjectName()).append("\n\n")
                    .append("- **Solicitação:** ").append(r.getOriginalPrompt()).append('\n')
                    .append("- **Arquitetura:** ").append(r.getArchitectureSummary()).append('\n')
                    .append("- **Mark II:** ").append(r.getFutureImprovements()).append("\n\n");
        }
        return sb.toString();
    }
}
