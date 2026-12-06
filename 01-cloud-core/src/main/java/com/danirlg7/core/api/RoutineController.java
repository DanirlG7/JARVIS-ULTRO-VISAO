package com.danirlg7.core.api;

import com.danirlg7.core.scheduler.BriefingService;
import com.danirlg7.core.scheduler.DailyRoutine;
import com.danirlg7.core.scheduler.DailyRoutineService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

@RestController
public class RoutineController {

    public record SaveRoutineRequest(
            @NotBlank @Size(max = 160) String title,
            @NotBlank @Size(max = 32) String category,
            @NotBlank @Size(max = 16) String scheduleType,
            @Size(max = 32) String daysOfWeek,
            @Min(1) @Max(31) Integer dayOfMonth,
            LocalDate targetDate,
            @Size(max = 5) String targetTime,
            @Size(max = 15) String priority,
            Boolean active,
            @Size(max = 2000) String notes
    ) {
    }

    public record RoutineResponse(
            Long id,
            String title,
            String category,
            String scheduleType,
            String daysOfWeek,
            Integer dayOfMonth,
            LocalDate targetDate,
            String targetTime,
            String priority,
            boolean active,
            String notes,
            Instant createdAt,
            Instant updatedAt
    ) {
        static RoutineResponse from(DailyRoutine entity) {
            return new RoutineResponse(
                    entity.getId(),
                    entity.getTitle(),
                    entity.getCategory(),
                    entity.getScheduleType(),
                    entity.getDaysOfWeek(),
                    entity.getDayOfMonth(),
                    entity.getTargetDate(),
                    entity.getTargetTime(),
                    entity.getPriority(),
                    entity.isActive(),
                    entity.getNotes(),
                    entity.getCreatedAt(),
                    entity.getUpdatedAt()
            );
        }
    }

    public record TodayRoutinesResponse(
            String dateCuiaba,
            List<RoutineResponse> routines
    ) {
    }

    private final DailyRoutineService routineService;
    private final Clock clock;

    public RoutineController(DailyRoutineService routineService, Clock clock) {
        this.routineService = routineService;
        this.clock = clock;
    }

    @GetMapping("/api/routines")
    public List<RoutineResponse> listAll() {
        return routineService.listAll().stream()
                .map(RoutineResponse::from)
                .toList();
    }

    @GetMapping("/api/routines/today")
    public TodayRoutinesResponse listToday() {
        LocalDate today = clock.instant().atZone(BriefingService.CUIABA_ZONE).toLocalDate();
        List<RoutineResponse> routines = routineService.listForDate(today).stream()
                .map(RoutineResponse::from)
                .toList();
        return new TodayRoutinesResponse(today.toString(), routines);
    }

    @PostMapping("/api/routines")
    public ResponseEntity<RoutineResponse> create(@Valid @RequestBody SaveRoutineRequest request) {
        DailyRoutine created = routineService.create(toCommand(request));
        return ResponseEntity.status(HttpStatus.CREATED).body(RoutineResponse.from(created));
    }

    @PutMapping("/api/routines/{id}")
    public RoutineResponse update(
            @PathVariable("id") Long id,
            @Valid @RequestBody SaveRoutineRequest request
    ) {
        return RoutineResponse.from(routineService.update(id, toCommand(request)));
    }

    @DeleteMapping("/api/routines/{id}")
    public ResponseEntity<Void> delete(@PathVariable("id") Long id) {
        routineService.delete(id);
        return ResponseEntity.noContent().build();
    }

    private static DailyRoutineService.SaveRoutineCommand toCommand(SaveRoutineRequest req) {
        return new DailyRoutineService.SaveRoutineCommand(
                req.title(),
                req.category(),
                req.scheduleType(),
                req.daysOfWeek(),
                req.dayOfMonth(),
                req.targetDate(),
                req.targetTime(),
                req.priority(),
                req.active(),
                req.notes()
        );
    }
}
