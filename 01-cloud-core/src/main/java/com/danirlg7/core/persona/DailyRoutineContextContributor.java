package com.danirlg7.core.persona;

import com.danirlg7.core.scheduler.BriefingService;
import com.danirlg7.core.scheduler.DailyRoutine;
import com.danirlg7.core.scheduler.DailyRoutineService;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Component
public class DailyRoutineContextContributor implements ContextContributor {

    private final DailyRoutineService routineService;
    private final Clock clock;

    public DailyRoutineContextContributor(DailyRoutineService routineService, Clock clock) {
        this.routineService = routineService;
        this.clock = clock;
    }

    @Override
    public String key() {
        return "daily_routines";
    }

    @Override
    public int order() {
        return 20;
    }

    @Override
    public boolean supports(ContextBuildRequest request) {
        return request != null && request.includeOperationalContext();
    }

    @Override
    public Optional<ContextBlock> contribute(ContextBuildRequest request) {
        LocalDate today = clock.instant().atZone(BriefingService.CUIABA_ZONE).toLocalDate();
        List<DailyRoutine> todayRoutines = routineService.listForDate(today);
        if (todayRoutines.isEmpty()) {
            return Optional.of(new ContextBlock(
                    key(),
                    ContextSensitivity.SAFE_METADATA,
                    "Rotina de hoje (" + today + "): nenhum compromisso recorrente ativo cadastrado.",
                    order()
            ));
        }

        boolean includeNotes = request.sensitiveAllowed();
        StringBuilder sb = new StringBuilder();
        sb.append("Rotina de hoje (").append(today).append("): ").append(todayRoutines.size()).append(" compromisso(s)");
        for (DailyRoutine routine : todayRoutines) {
            sb.append("\n- [")
                    .append(routine.getTargetTime() != null ? routine.getTargetTime() : "DIA_TODO")
                    .append(" | ")
                    .append(PersonaContextBuilder.sanitizeInline(routine.getCategory(), 32))
                    .append(" | ")
                    .append(PersonaContextBuilder.sanitizeInline(routine.getPriority(), 16))
                    .append("] ")
                    .append(PersonaContextBuilder.sanitizeInline(routine.getTitle(), 160));
            if (includeNotes && routine.getNotes() != null && !routine.getNotes().isBlank()) {
                sb.append(" (Obs: ").append(PersonaContextBuilder.sanitizeInline(routine.getNotes(), 240)).append(")");
            }
        }
        ContextSensitivity sensitivity = includeNotes
                ? ContextSensitivity.SENSITIVE_LOCAL_ONLY
                : ContextSensitivity.SAFE_METADATA;
        return Optional.of(new ContextBlock(key(), sensitivity, sb.toString(), order()));
    }
}
