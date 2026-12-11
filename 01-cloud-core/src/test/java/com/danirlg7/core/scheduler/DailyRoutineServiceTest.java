package com.danirlg7.core.scheduler;

import com.danirlg7.core.finops.MutableClock;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DailyRoutineServiceTest {

    @Mock
    private DailyRoutineRepository routineRepo;

    @Test
    void matchesDailyWeeklyMonthlyIncludingMonthEndAndOnceSchedules() {
        MutableClock clock = new MutableClock(Instant.parse("2026-02-28T13:00:00Z"));
        DailyRoutineService service = new DailyRoutineService(routineRepo, clock);

        DailyRoutine daily = new DailyRoutine("Backup", "BACKUP", "DAILY", null, null, null, "06:30", "NORMAL", true, null,
                clock.instant(), clock.instant());
        DailyRoutine weekend = new DailyRoutine("Planejamento", "GERAL", "WEEKLY", "SAT,SUN", null, null, "09:00", "LOW", true, null,
                clock.instant(), clock.instant());
        DailyRoutine weekday = new DailyRoutine("TRAEL", "TRAEL", "WEEKLY", "MON,TUE,WED,THU,FRI", null, null, "07:30", "HIGH", true, null,
                clock.instant(), clock.instant());
        DailyRoutine monthly31 = new DailyRoutine("Fechamento fatura", "FINANCEIRO", "MONTHLY", null, 31, null, "08:00", "HIGH", true, null,
                clock.instant(), clock.instant());
        DailyRoutine onceMatch = new DailyRoutine("Prova UNIC", "UNIC", "ONCE", null, null, LocalDate.of(2026, 2, 28), "19:00", "HIGH", true, null,
                clock.instant(), clock.instant());

        when(routineRepo.findByActiveTrueOrderByTargetTimeAscIdAsc())
                .thenReturn(List.of(daily, weekend, weekday, monthly31, onceMatch));

        // 2026-02-28 is Saturday (end of non-leap Feb)
        List<DailyRoutine> feb28 = service.listForDate(LocalDate.of(2026, 2, 28));
        assertThat(feb28).extracting(DailyRoutine::getTitle)
                .containsExactly("Backup", "Fechamento fatura", "Planejamento", "Prova UNIC");
    }

    @Test
    void validatesCategoryScheduleRulesAndTimeFormat() {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-06T12:00:00Z"));
        DailyRoutineService service = new DailyRoutineService(routineRepo, clock);

        assertThatThrownBy(() -> service.create(new DailyRoutineService.SaveRoutineCommand(
                "Teste", "CAT\nINJECT", "DAILY", null, null, null, "07:30", "NORMAL", true, null
        ))).isInstanceOf(IllegalArgumentException.class);

        assertThatThrownBy(() -> service.create(new DailyRoutineService.SaveRoutineCommand(
                "Teste", "TRAEL", "WEEKLY", null, null, null, "07:30", "NORMAL", true, null
        ))).isInstanceOf(IllegalArgumentException.class);

        assertThatThrownBy(() -> service.create(new DailyRoutineService.SaveRoutineCommand(
                "Teste", "TRAEL", "DAILY", null, null, null, "25:99", "NORMAL", true, null
        ))).isInstanceOf(IllegalArgumentException.class);

        when(routineRepo.save(any(DailyRoutine.class))).thenAnswer(inv -> inv.getArgument(0));
        DailyRoutine saved = service.create(new DailyRoutineService.SaveRoutineCommand(
                "Aulas UNIC", "unic", "weekly", "mon, fri", null, null, "19:00", "high", true, "Sala 204"
        ));
        assertThat(saved.getCategory()).isEqualTo("UNIC");
        assertThat(saved.getScheduleType()).isEqualTo("WEEKLY");
        assertThat(saved.getDaysOfWeek()).isEqualTo("MON,FRI");
        assertThat(saved.getPriority()).isEqualTo("HIGH");
    }
}
