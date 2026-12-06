package com.danirlg7.core.api;

import com.danirlg7.core.finops.QuotaSummary;
import com.danirlg7.core.finops.ResourceQuotaGovernor;
import com.danirlg7.core.scheduler.BriefingService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Clock;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

@RestController
public class QuotaController {

    private final ResourceQuotaGovernor governor;
    private final Clock clock;

    public QuotaController(ResourceQuotaGovernor governor, Clock clock) {
        this.governor = governor;
        this.clock = clock;
    }

    @GetMapping("/api/quotas")
    public Map<String, Object> getQuotas() {
        List<QuotaSummary> providers = governor.summarizeQuotas();
        List<ResourceQuotaGovernor.NodeStatusSummary> nodes = governor.summarizeNodes();
        String cuiabaNow = clock.instant().atZone(BriefingService.CUIABA_ZONE)
                .format(DateTimeFormatter.ISO_OFFSET_DATE_TIME);
        return Map.of(
                "localOnline", governor.isLocalNodeOnline(),
                "nodes", nodes,
                "serverTimeCuiaba", cuiabaNow,
                "providers", providers
        );
    }
}
