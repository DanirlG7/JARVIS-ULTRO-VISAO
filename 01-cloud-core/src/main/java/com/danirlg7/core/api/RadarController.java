package com.danirlg7.core.api;

import com.danirlg7.core.scheduler.UrgencyRadarService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class RadarController {

    private final UrgencyRadarService radarService;

    public RadarController(UrgencyRadarService radarService) {
        this.radarService = radarService;
    }

    @GetMapping("/api/radar")
    public UrgencyRadarService.RadarSnapshot getRadar() {
        return radarService.buildSnapshot();
    }
}
