package com.danirlg7.core.scheduler;

import com.danirlg7.core.api.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
public class DailyRoutineService {

    private static final Pattern SAFE_CATEGORY = Pattern.compile("^[A-Za-z0-9_-]{1,32}$");
    private static final Pattern HHMM_PATTERN = Pattern.compile("^([01]\\d|2[0-3]):[0-5]\\d$");
    private static final Set<String> VALID_SCHEDULE_TYPES = Set.of("DAILY", "WEEKLY", "MONTHLY", "ONCE");
    private static final Set<String> VALID_PRIORITIES = Set.of("LOW", "NORMAL", "HIGH");
    private static final Map<DayOfWeek, String> DAY_CODE_BY_DOW = Map.of(
            DayOfWeek.MONDAY, "MON",
            DayOfWeek.TUESDAY, "TUE",
            DayOfWeek.WEDNESDAY, "WED",
            DayOfWeek.THURSDAY, "THU",
            DayOfWeek.FRIDAY, "FRI",
            DayOfWeek.SATURDAY, "SAT",
            DayOfWeek.SUNDAY, "SUN"
    );
    private static final Set<String> VALID_DAYS = Set.copyOf(DAY_CODE_BY_DOW.values());

    public record SaveRoutineCommand(
            String title,
            String category,
            String scheduleType,
            String daysOfWeek,
            Integer dayOfMonth,
            LocalDate targetDate,
            String targetTime,
            String priority,
            Boolean active,
            String notes
    ) {
    }

    private final DailyRoutineRepository routineRepo;
    private final Clock clock;

    public DailyRoutineService(DailyRoutineRepository routineRepo, Clock clock) {
        this.routineRepo = routineRepo;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<DailyRoutine> listAll() {
        return routineRepo.findAllByOrderByActiveDescTargetTimeAscIdAsc();
    }

    @Transactional(readOnly = true)
    public List<DailyRoutine> listForDate(LocalDate date) {
        LocalDate target = date == null ? clock.instant().atZone(BriefingService.CUIABA_ZONE).toLocalDate() : date;
        return routineRepo.findByActiveTrueOrderByTargetTimeAscIdAsc().stream()
                .filter(routine -> appliesToDate(routine, target))
                .sorted(Comparator
                        .comparing((DailyRoutine r) -> r.getTargetTime() == null ? "99:99" : r.getTargetTime())
                        .thenComparingInt(r -> priorityWeight(r.getPriority()))
                        .thenComparing(DailyRoutine::getId))
                .toList();
    }

    @Transactional
    public DailyRoutine create(SaveRoutineCommand cmd) {
        if (cmd == null) {
            throw new IllegalArgumentException("Payload de rotina obrigatorio");
        }
        ValidatedFields validated = validate(cmd, true);
        Instant now = clock.instant();
        DailyRoutine routine = new DailyRoutine(
                validated.title(),
                validated.category(),
                validated.scheduleType(),
                validated.daysOfWeek(),
                validated.dayOfMonth(),
                validated.targetDate(),
                validated.targetTime(),
                validated.priority(),
                validated.active(),
                validated.notes(),
                now,
                now
        );
        return routineRepo.save(routine);
    }

    @Transactional
    public DailyRoutine update(Long id, SaveRoutineCommand cmd) {
        if (cmd == null) {
            throw new IllegalArgumentException("Payload de rotina obrigatorio");
        }
        DailyRoutine existing = routineRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Rotina nao encontrada"));
        ValidatedFields validated = validate(cmd, existing.isActive());

        existing.setTitle(validated.title());
        existing.setCategory(validated.category());
        existing.setScheduleType(validated.scheduleType());
        existing.setDaysOfWeek(validated.daysOfWeek());
        existing.setDayOfMonth(validated.dayOfMonth());
        existing.setTargetDate(validated.targetDate());
        existing.setTargetTime(validated.targetTime());
        existing.setPriority(validated.priority());
        existing.setActive(validated.active());
        existing.setNotes(validated.notes());
        existing.setUpdatedAt(clock.instant());
        return routineRepo.save(existing);
    }

    @Transactional
    public void delete(Long id) {
        if (!routineRepo.existsById(id)) {
            throw new ResourceNotFoundException("Rotina nao encontrada");
        }
        routineRepo.deleteById(id);
    }

    public static boolean appliesToDate(DailyRoutine routine, LocalDate date) {
        if (routine == null || !routine.isActive() || date == null) {
            return false;
        }
        String type = routine.getScheduleType() == null ? "" : routine.getScheduleType().trim().toUpperCase(Locale.ROOT);
        return switch (type) {
            case "DAILY" -> true;
            case "WEEKLY" -> {
                String dayCode = DAY_CODE_BY_DOW.get(date.getDayOfWeek());
                String configured = routine.getDaysOfWeek();
                if (configured == null || configured.isBlank()) {
                    yield false;
                }
                yield Arrays.stream(configured.split(","))
                        .map(s -> s.trim().toUpperCase(Locale.ROOT))
                        .anyMatch(dayCode::equals);
            }
            case "MONTHLY" -> {
                Integer dom = routine.getDayOfMonth();
                if (dom == null) {
                    yield false;
                }
                int effectiveDay = Math.min(dom, date.lengthOfMonth());
                yield date.getDayOfMonth() == effectiveDay;
            }
            case "ONCE" -> routine.getTargetDate() != null && routine.getTargetDate().equals(date);
            default -> false;
        };
    }

    private record ValidatedFields(
            String title,
            String category,
            String scheduleType,
            String daysOfWeek,
            Integer dayOfMonth,
            LocalDate targetDate,
            String targetTime,
            String priority,
            boolean active,
            String notes
    ) {
    }

    private static ValidatedFields validate(SaveRoutineCommand cmd, boolean defaultActive) {
        if (cmd.title() == null || cmd.title().isBlank()) {
            throw new IllegalArgumentException("Titulo da rotina obrigatorio");
        }
        String title = cmd.title().trim();
        if (title.length() > 160) {
            throw new IllegalArgumentException("Titulo excede 160 caracteres");
        }

        if (cmd.category() == null || cmd.category().isBlank() || !SAFE_CATEGORY.matcher(cmd.category().trim()).matches()) {
            throw new IllegalArgumentException("Categoria invalida (use 1 a 32 caracteres A-Z, 0-9, _ ou -)");
        }
        String category = cmd.category().trim().toUpperCase(Locale.ROOT);

        if (cmd.scheduleType() == null || cmd.scheduleType().isBlank()) {
            throw new IllegalArgumentException("scheduleType obrigatorio (DAILY, WEEKLY, MONTHLY ou ONCE)");
        }
        String scheduleType = cmd.scheduleType().trim().toUpperCase(Locale.ROOT);
        if (!VALID_SCHEDULE_TYPES.contains(scheduleType)) {
            throw new IllegalArgumentException("scheduleType invalido (use DAILY, WEEKLY, MONTHLY ou ONCE)");
        }

        String normalizedDays = null;
        Integer dayOfMonth = null;
        LocalDate targetDate = null;

        switch (scheduleType) {
            case "WEEKLY" -> {
                if (cmd.daysOfWeek() == null || cmd.daysOfWeek().isBlank()) {
                    throw new IllegalArgumentException("daysOfWeek obrigatorio para rotina WEEKLY (ex.: MON,TUE,FRI)");
                }
                Set<String> tokens = Arrays.stream(cmd.daysOfWeek().split(","))
                        .map(s -> s.trim().toUpperCase(Locale.ROOT))
                        .filter(s -> !s.isBlank())
                        .collect(Collectors.toCollection(LinkedHashSet::new));
                if (tokens.isEmpty() || !VALID_DAYS.containsAll(tokens)) {
                    throw new IllegalArgumentException("daysOfWeek invalido (use MON,TUE,WED,THU,FRI,SAT,SUN)");
                }
                normalizedDays = String.join(",", tokens);
            }
            case "MONTHLY" -> {
                if (cmd.dayOfMonth() == null || cmd.dayOfMonth() < 1 || cmd.dayOfMonth() > 31) {
                    throw new IllegalArgumentException("dayOfMonth obrigatorio entre 1 e 31 para rotina MONTHLY");
                }
                dayOfMonth = cmd.dayOfMonth();
            }
            case "ONCE" -> {
                if (cmd.targetDate() == null) {
                    throw new IllegalArgumentException("targetDate obrigatoria para rotina ONCE");
                }
                targetDate = cmd.targetDate();
            }
            default -> {
                // DAILY nao exige campos extras
            }
        }

        String targetTime = null;
        if (cmd.targetTime() != null && !cmd.targetTime().isBlank()) {
            String trimmedTime = cmd.targetTime().trim();
            if (!HHMM_PATTERN.matcher(trimmedTime).matches()) {
                throw new IllegalArgumentException("targetTime invalido (use formato HH:mm)");
            }
            targetTime = trimmedTime;
        }

        String priority = (cmd.priority() == null || cmd.priority().isBlank())
                ? "NORMAL"
                : cmd.priority().trim().toUpperCase(Locale.ROOT);
        if (!VALID_PRIORITIES.contains(priority)) {
            throw new IllegalArgumentException("Prioridade invalida: use LOW, NORMAL ou HIGH");
        }

        boolean active = cmd.active() != null ? cmd.active() : defaultActive;
        String notes = (cmd.notes() == null || cmd.notes().isBlank()) ? null : cmd.notes().trim();
        if (notes != null && notes.length() > 2000) {
            throw new IllegalArgumentException("notes excede 2000 caracteres");
        }

        return new ValidatedFields(
                title,
                category,
                scheduleType,
                normalizedDays,
                dayOfMonth,
                targetDate,
                targetTime,
                priority,
                active,
                notes
        );
    }

    private static int priorityWeight(String priority) {
        if ("HIGH".equalsIgnoreCase(priority)) {
            return 0;
        }
        if ("NORMAL".equalsIgnoreCase(priority)) {
            return 1;
        }
        return 2;
    }
}
