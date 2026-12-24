package com.danirlg7.core.agents.ultron;

import com.danirlg7.core.agents.shared.AgentCapabilityPolicy;
import com.danirlg7.core.finops.Persona;
import org.springframework.stereotype.Service;

import java.util.Set;

/**
 * Fronteira de dominio do U.L.T.R.O.N. (auditoria FinOps, user_overrides completos,
 * Arena de Debate Opcao B e fabrica de codigo CODE_FACTORY).
 * Preserva integralmente o prompt original de fechamento/auditoria noturna que saiu
 * do slot CLOSING (22:30) do J.A.R.V.I.S. para que nada seja descartado.
 */
@Service
public class UltronAgentBoundary {

    public Persona persona() {
        return Persona.ULTRON;
    }

    public Set<String> allowedContextKeys() {
        return AgentCapabilityPolicy.ULTRON_CONTEXT_KEYS;
    }

    public Set<String> allowedTools() {
        return AgentCapabilityPolicy.ULTRON_TOOLS;
    }

    public Set<String> allowedTaskTypes() {
        return AgentCapabilityPolicy.ULTRON_TASK_TYPES;
    }

    /**
     * Prompt original de auditoria noturna FinOps/overrides preservado do BriefingService
     * (antes da passagem do CLOSING 22:30 ao J.A.R.V.I.S.). Pronto para ser acionado em
     * rotina propria de auditoria do U.L.T.R.O.N. sem perda de funcionalidade.
     */
    public String buildNightlyFinOpsAuditPrompt(
            String dateBr,
            String timeBr,
            String statusJanela,
            String routinesSummary,
            int pendingCount,
            long highPriorityCount,
            long dueSoonCount,
            String categoriesSummary,
            int totalRequestsUsed,
            long burnAlerts,
            long cooldownCount,
            boolean localOnline,
            String nodeSummary,
            String backupSummary,
            int overridesCount,
            long failedOverrides
    ) {
        return String.format(
                "Gere o Fechamento Noturno completo das 22:30 (Cuiaba: %s %s, status=%s), estruturado por topicos sem corte artificial de linhas. "
                        + "Auditoria do dia: rotina programada=%s; pendencias ainda abertas=%d (alta prioridade=%d, prazos ate 48h=%d, categorias=%s); "
                        + "uso FREE_POOL hoje=%d reqs (alertas 80%%=%d, cooldown=%d); no local online=%s (%s); "
                        + "ultimo backup=%s; user_overrides recentes=%d (falharam depois=%d). "
                        + "Avalie FinOps, desperdicios, riscos e preparo objetivo para amanha.",
                dateBr,
                timeBr,
                statusJanela,
                routinesSummary,
                pendingCount,
                highPriorityCount,
                dueSoonCount,
                categoriesSummary,
                totalRequestsUsed,
                burnAlerts,
                cooldownCount,
                localOnline,
                nodeSummary,
                backupSummary,
                overridesCount,
                failedOverrides
        );
    }
}
