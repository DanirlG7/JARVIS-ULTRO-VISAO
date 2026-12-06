package com.danirlg7.core.persona;

import com.danirlg7.core.scheduler.BriefingService;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import java.util.Optional;

@Component
public class ClockContextContributor implements ContextContributor {

    private static final DateTimeFormatter DATE_BR = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter TIME_BR = DateTimeFormatter.ofPattern("HH:mm");
    private static final Map<DayOfWeek, String> WEEKDAY_PT = Map.of(
            DayOfWeek.MONDAY, "Segunda-feira",
            DayOfWeek.TUESDAY, "Terca-feira",
            DayOfWeek.WEDNESDAY, "Quarta-feira",
            DayOfWeek.THURSDAY, "Quinta-feira",
            DayOfWeek.FRIDAY, "Sexta-feira",
            DayOfWeek.SATURDAY, "Sabado",
            DayOfWeek.SUNDAY, "Domingo"
    );

    private final Clock clock;

    public ClockContextContributor(Clock clock) {
        this.clock = clock;
    }

    @Override
    public String key() {
        return "clock_cuiaba";
    }

    @Override
    public int order() {
        return 10;
    }

    @Override
    public boolean supports(ContextBuildRequest request) {
        return request != null && request.includeOperationalContext();
    }

    @Override
    public Optional<ContextBlock> contribute(ContextBuildRequest request) {
        ZonedDateTime now = clock.instant().atZone(BriefingService.CUIABA_ZONE);
        LocalTime time = now.toLocalTime();
        String period = resolvePeriod(time);
        String content = String.format(
                "Data/Hora America/Cuiaba: %s (%s) %s | Periodo: %s | Janelas automaticas: Briefing 06:30 / Fechamento 22:30",
                now.format(DATE_BR),
                WEEKDAY_PT.getOrDefault(now.getDayOfWeek(), now.getDayOfWeek().name()),
                now.format(TIME_BR),
                period
        );
        return Optional.of(new ContextBlock(key(), ContextSensitivity.SAFE_METADATA, content, order()));
    }

    private static String resolvePeriod(LocalTime time) {
        int hour = time.getHour();
        if (hour < 6) {
            return "MADRUGADA";
        }
        if (hour < 12) {
            return "MANHA";
        }
        if (hour < 18) {
            return "TARDE";
        }
        return "NOITE";
    }
}
