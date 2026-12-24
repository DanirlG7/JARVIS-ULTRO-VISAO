package com.danirlg7.core.agents.jarvis;

import com.danirlg7.core.agents.shared.AgentCapabilityPolicy;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.node.LocalWorkerActionClient;
import com.danirlg7.core.scheduler.BackupHistory;
import com.danirlg7.core.scheduler.BackupHistoryService;
import com.danirlg7.core.scheduler.BriefingService;
import com.danirlg7.core.scheduler.DailyEventInbox;
import com.danirlg7.core.scheduler.DailyRoutine;
import com.danirlg7.core.scheduler.DailyRoutineService;
import com.danirlg7.core.scheduler.UrgencyRadarService;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * Fachada de dominio do J.A.R.V.I.S. (secretario executivo, briefings 06:30/22:30,
 * rotinas, inbox, backups, radar de urgencias e arquivos/FILE_JANITOR seguros).
 * Delega aos servicos existentes sem duplicar logica nem remover recursos de outros agentes.
 */
@Service
public class JarvisAgentBoundary {

    private final BriefingService briefingService;
    private final DailyRoutineService routineService;
    private final BackupHistoryService backupHistoryService;
    private final UrgencyRadarService urgencyRadarService;
    private final LocalWorkerActionClient workerActionClient;

    public JarvisAgentBoundary(
            BriefingService briefingService,
            DailyRoutineService routineService,
            BackupHistoryService backupHistoryService,
            UrgencyRadarService urgencyRadarService,
            LocalWorkerActionClient workerActionClient
    ) {
        this.briefingService = briefingService;
        this.routineService = routineService;
        this.backupHistoryService = backupHistoryService;
        this.urgencyRadarService = urgencyRadarService;
        this.workerActionClient = workerActionClient;
    }

    public Persona persona() {
        return Persona.JARVIS;
    }

    public Set<String> allowedContextKeys() {
        return AgentCapabilityPolicy.JARVIS_CONTEXT_KEYS;
    }

    public Set<String> allowedTools() {
        return AgentCapabilityPolicy.JARVIS_TOOLS;
    }

    public Set<String> allowedTaskTypes() {
        return AgentCapabilityPolicy.JARVIS_TASK_TYPES;
    }

    public BriefingService.BriefingView generateMorningBriefing(boolean catchUp, boolean force) {
        return briefingService.generateMorningBriefing(catchUp, force);
    }

    public BriefingService.BriefingView generateEveningClosing(boolean catchUp, boolean force) {
        return briefingService.generateEveningClosing(catchUp, force);
    }

    public Optional<BriefingService.BriefingView> findLatestBriefing() {
        return briefingService.findLatestBriefing();
    }

    public List<DailyEventInbox> listInboxItems() {
        return briefingService.listInboxItems();
    }

    public List<DailyRoutine> listRoutinesForDate(LocalDate date) {
        return routineService.listForDate(date);
    }

    public List<BackupHistory> listRecentBackups() {
        return backupHistoryService.findRecent();
    }

    public UrgencyRadarService.RadarSnapshot radarSnapshot() {
        return urgencyRadarService.buildSnapshot();
    }

    public LocalWorkerActionClient.WorkerFileListResult listAllowedFiles(String path, int maxEntries) {
        return workerActionClient.listFiles(path, maxEntries);
    }
}
