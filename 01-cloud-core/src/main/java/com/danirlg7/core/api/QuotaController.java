package com.danirlg7.core.api;

import com.danirlg7.core.finops.QuotaSummary;
import com.danirlg7.core.finops.ResourceQuotaGovernor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
public class QuotaController {

    private final ResourceQuotaGovernor governor;

    public QuotaController(ResourceQuotaGovernor governor) {
        this.governor = governor;
    }

    @GetMapping("/api/quotas")
    public Map<String, Object> getQuotas() {
        List<QuotaSummary> providers = governor.summarizeQuotas();
        return Map.of(
                "localOnline", governor.isLocalNodeOnline(),
                "providers", providers
        );
    }
}
