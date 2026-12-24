package com.danirlg7.core.agents;

import com.danirlg7.core.agents.shared.AgentCapabilityPolicy;
import com.danirlg7.core.agents.ultron.UltronAgentBoundary;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.orchestrator.ControlledToolExecutor;
import com.danirlg7.core.persona.PersonaProfile;
import com.danirlg7.core.persona.PersonaProfileService;
import com.danirlg7.core.scheduler.DailyEventInboxRepository;
import com.danirlg7.core.scheduler.DailyRoutineService;
import com.danirlg7.core.node.LocalTaskQueueRepository;
import com.danirlg7.core.persona.UserPreferenceService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verifyNoInteractions;

@ExtendWith(MockitoExtension.class)
class AgentCapabilityPolicyTest {

    @Mock
    private DailyEventInboxRepository inboxRepo;

    @Mock
    private DailyRoutineService routineService;

    @Mock
    private UserPreferenceService preferenceService;

    @Mock
    private LocalTaskQueueRepository taskQueueRepo;

    @Test
    void enforcesJarvisIsolationWithoutDeletingToolsFromOtherAgents() {
        assertThat(AgentCapabilityPolicy.isContextKeyAllowed(Persona.JARVIS, "sarcasm_flag", false)).isTrue();
        assertThat(AgentCapabilityPolicy.isContextKeyAllowed(Persona.JARVIS, "user_overrides", false)).isFalse();
        assertThat(AgentCapabilityPolicy.isContextKeyAllowed(Persona.JARVIS, "finops_ledger_and_projects", false)).isFalse();
        assertThat(AgentCapabilityPolicy.isContextKeyAllowed(Persona.JARVIS, "rag_knowledge_base", false)).isFalse();

        assertThat(AgentCapabilityPolicy.isContextKeyAllowed(Persona.ULTRON, "user_overrides", false)).isTrue();
        assertThat(AgentCapabilityPolicy.isContextKeyAllowed(Persona.ULTRON, "finops_ledger_and_projects", false)).isTrue();
        assertThat(AgentCapabilityPolicy.isContextKeyAllowed(Persona.JARVIS, "finops_ledger_and_projects", true)).isTrue();

        assertThat(AgentCapabilityPolicy.isContextKeyAllowed(Persona.VISAO, "rag_knowledge_base", false)).isTrue();
        assertThat(AgentCapabilityPolicy.isToolAllowed(Persona.VISAO, "save_preference")).isTrue();
        assertThat(AgentCapabilityPolicy.isToolAllowed(Persona.VISAO, "search_obsidian")).isTrue();
        assertThat(AgentCapabilityPolicy.isToolAllowed(Persona.JARVIS, "save_preference")).isFalse();
        assertThat(AgentCapabilityPolicy.isToolAllowed(Persona.JARVIS, "search_obsidian")).isFalse();

        assertThat(AgentCapabilityPolicy.isTaskTypeAllowed(Persona.JARVIS, "FILE_JANITOR")).isTrue();
        assertThat(AgentCapabilityPolicy.isTaskTypeAllowed(Persona.JARVIS, "CODE_FACTORY")).isFalse();
        assertThat(AgentCapabilityPolicy.isTaskTypeAllowed(Persona.JARVIS, "RAG_INDEX")).isFalse();
        assertThat(AgentCapabilityPolicy.isTaskTypeAllowed(Persona.ULTRON, "CODE_FACTORY")).isTrue();
        assertThat(AgentCapabilityPolicy.isTaskTypeAllowed(Persona.VISAO, "RAG_INDEX")).isTrue();
    }

    @Test
    void rejectsOutOfScopeToolCallsWithOwnerHintWithoutInvokingRepositories() {
        ControlledToolExecutor executor = new ControlledToolExecutor(
                inboxRepo,
                routineService,
                preferenceService,
                taskQueueRepo,
                null,
                null,
                null,
                new ObjectMapper(),
                Clock.fixed(Instant.parse("2026-12-24T08:00:00Z"), ZoneOffset.UTC)
        );

        String reply = """
                Aguardando encaminhamento.
                <tool_call>{"tool":"save_preference","args":{"prefKey":"x","prefValue":"y"}}</tool_call>
                <tool_call>{"tool":"enqueue_worker_task","args":{"taskType":"CODE_FACTORY","payload":{"project_dir":"C:\\\\Repo"}}}</tool_call>
                <tool_call>{"tool":"enqueue_worker_task","args":{"taskType":"RAG_INDEX","payload":{"mode":"ALL_VAULTS"}}}</tool_call>
                """;

        ControlledToolExecutor.ToolExecutionOutcome outcome = executor.executeToolsInReply(reply, true, Persona.JARVIS);

        assertThat(outcome.actionsExecuted()).hasSize(3);
        assertThat(outcome.actionsExecuted().get(0).status()).isEqualTo("REJECTED");
        assertThat(outcome.actionsExecuted().get(0).detail()).contains("VISAO");
        assertThat(outcome.actionsExecuted().get(1).status()).isEqualTo("REJECTED");
        assertThat(outcome.actionsExecuted().get(1).detail()).contains("ULTRON");
        assertThat(outcome.actionsExecuted().get(2).status()).isEqualTo("REJECTED");
        assertThat(outcome.actionsExecuted().get(2).detail()).contains("VISAO");
        verifyNoInteractions(preferenceService, taskQueueRepo, inboxRepo, routineService);
    }

    @Test
    void preservesUltronNightlyFinOpsAuditPromptAndJarvisV6FitsWithinLimit() {
        UltronAgentBoundary ultron = new UltronAgentBoundary();
        String auditPrompt = ultron.buildNightlyFinOpsAuditPrompt(
                "24/12/2026", "22:30", "NO HORARIO", "nenhuma",
                2, 1, 1, "FATURA=2", 10, 0, 0, true,
                "pc=IDLE", "2026-12-24", 1, 0
        );
        assertThat(auditPrompt).contains("Auditoria do dia").contains("FinOps").contains("user_overrides");

        PersonaProfile jarvis = PersonaProfileService.buildDefaultProfile(
                Persona.JARVIS, Instant.parse("2026-12-24T08:00:00Z")
        );
        assertThat(jarvis.getSystemPrompt().length()).isLessThan(12000);
        assertThat(jarvis.getSubtitle()).isEqualTo("Secretário Executivo Sênior e Radar de Urgências");
    }
}
