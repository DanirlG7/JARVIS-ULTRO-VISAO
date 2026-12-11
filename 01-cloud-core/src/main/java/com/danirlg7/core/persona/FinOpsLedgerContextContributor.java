package com.danirlg7.core.persona;

import com.danirlg7.core.finops.FinOpsLedgerService;
import com.danirlg7.core.node.ProjectReport;
import com.danirlg7.core.node.ProjectReportRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;

@Component
public class FinOpsLedgerContextContributor implements ContextContributor {

    private final FinOpsLedgerService ledgerService;
    private final ProjectReportRepository projectReportRepo;

    @Autowired
    public FinOpsLedgerContextContributor(
            FinOpsLedgerService ledgerService,
            ProjectReportRepository projectReportRepo
    ) {
        this.ledgerService = ledgerService;
        this.projectReportRepo = projectReportRepo;
    }

    @Override
    public String key() {
        return "finops_ledger_and_projects";
    }

    @Override
    public int order() {
        return 50;
    }

    @Override
    public boolean supports(ContextBuildRequest request) {
        return request != null && request.includeOperationalContext();
    }

    @Override
    public Optional<ContextBlock> contribute(ContextBuildRequest request) {
        FinOpsLedgerService.FinOpsWindowSummary last24h = ledgerService.summarizeLast24Hours();
        FinOpsLedgerService.FinOpsWindowSummary last7d = ledgerService.summarizeLast7Days();
        List<ProjectReport> reports = projectReportRepo == null
                ? List.of()
                : projectReportRepo.findTop10ByOrderByCreatedAtDescIdDesc();

        StringBuilder sb = new StringBuilder();
        sb.append("<telemetria_finops_e_projetos_reais>\n");
        sb.append("Consumo real registrado em ai_token_ledger (ultimas 24h): ")
                .append("chamadas=").append(last24h.totalCalls())
                .append(", tokens_in=").append(last24h.totalTokensIn())
                .append(", tokens_out=").append(last24h.totalTokensOut())
                .append(", rate_limits_429=").append(last24h.total429())
                .append('\n');
        for (FinOpsLedgerService.ProviderUsageSummary p : last24h.byProvider()) {
            sb.append("  * 24h ").append(p.providerName())
                    .append(": calls=").append(p.calls())
                    .append(", in=").append(p.tokensIn())
                    .append(", out=").append(p.tokensOut())
                    .append(", 429=").append(p.rateLimited429())
                    .append(", avgLatencyMs=").append(p.avgLatencyMs())
                    .append('\n');
        }
        sb.append("Acumulado real 7 dias: ")
                .append("chamadas=").append(last7d.totalCalls())
                .append(", tokens_in=").append(last7d.totalTokensIn())
                .append(", tokens_out=").append(last7d.totalTokensOut())
                .append(", rate_limits_429=").append(last7d.total429())
                .append('\n');
        if (reports.isEmpty()) {
            sb.append("Projetos recentes (project_reports): nenhum relatorio arquivado ainda.\n");
        } else {
            sb.append("Projetos recentes (project_reports):\n");
            reports.stream().limit(5).forEach(r -> sb.append("  * ")
                    .append(r.getProjectName())
                    .append(" (").append(r.getCreatedAt()).append("): ")
                    .append(truncate(r.getArchitectureSummary(), 180))
                    .append('\n'));
        }
        sb.append("</telemetria_finops_e_projetos_reais>");
        return Optional.of(new ContextBlock(key(), ContextSensitivity.SAFE_METADATA, sb.toString(), order()));
    }

    private static String truncate(String value, int maxLen) {
        if (value == null || value.isBlank()) {
            return "sem resumo";
        }
        String singleLine = value.replaceAll("[\\r\\n]+", " ").trim();
        return singleLine.length() <= maxLen ? singleLine : singleLine.substring(0, maxLen) + "...";
    }
}
