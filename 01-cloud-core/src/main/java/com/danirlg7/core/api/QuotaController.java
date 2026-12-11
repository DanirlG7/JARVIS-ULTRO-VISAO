package com.danirlg7.core.api;

import com.danirlg7.core.finops.FinOpsLedgerService;
import com.danirlg7.core.finops.QuotaSummary;
import com.danirlg7.core.finops.ResourceQuotaGovernor;
import com.danirlg7.core.scheduler.BriefingService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Clock;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
public class QuotaController {

    private final ResourceQuotaGovernor governor;
    private final Clock clock;
    private final FinOpsLedgerService finOpsLedgerService;

    public QuotaController(ResourceQuotaGovernor governor, Clock clock) {
        this(governor, clock, null);
    }

    @Autowired
    public QuotaController(
            ResourceQuotaGovernor governor,
            Clock clock,
            FinOpsLedgerService finOpsLedgerService
    ) {
        this.governor = governor;
        this.clock = clock;
        this.finOpsLedgerService = finOpsLedgerService;
    }

    @GetMapping("/api/quotas")
    public Map<String, Object> getQuotas() {
        List<QuotaSummary> providers = governor.summarizeQuotas();
        List<ResourceQuotaGovernor.NodeStatusSummary> nodes = governor.summarizeNodes();
        String cuiabaNow = clock.instant().atZone(BriefingService.CUIABA_ZONE)
                .format(DateTimeFormatter.ISO_OFFSET_DATE_TIME);
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("localOnline", governor.isLocalNodeOnline());
        payload.put("nodes", nodes);
        payload.put("serverTimeCuiaba", cuiabaNow);
        payload.put("providers", providers);
        if (finOpsLedgerService != null) {
            payload.put("ledger24h", finOpsLedgerService.summarizeLast24Hours());
            payload.put("ledger7d", finOpsLedgerService.summarizeLast7Days());
        }
        return payload;
    }
}
