package com.danirlg7.core.persona;

import com.danirlg7.core.finops.ProviderStatus;
import com.danirlg7.core.finops.ProviderTier;
import com.danirlg7.core.finops.QuotaSummary;
import com.danirlg7.core.finops.ResourceQuotaGovernor;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;

@Component
public class NodeAndQuotaContextContributor implements ContextContributor {

    private final ResourceQuotaGovernor governor;

    public NodeAndQuotaContextContributor(ResourceQuotaGovernor governor) {
        this.governor = governor;
    }

    @Override
    public String key() {
        return "node_and_quotas";
    }

    @Override
    public int order() {
        return 30;
    }

    @Override
    public boolean supports(ContextBuildRequest request) {
        return request != null && request.includeOperationalContext();
    }

    @Override
    public Optional<ContextBlock> contribute(ContextBuildRequest request) {
        boolean localOnline = governor.isLocalNodeOnline();
        List<ResourceQuotaGovernor.NodeStatusSummary> nodes = governor.summarizeNodes();
        List<QuotaSummary> quotas = governor.summarizeQuotas();

        String nodeSummary = nodes.isEmpty()
                ? "nenhum heartbeat registrado"
                : nodes.stream()
                .map(n -> PersonaContextBuilder.sanitizeInline(n.nodeName(), 40)
                        + "=" + PersonaContextBuilder.sanitizeInline(n.state(), 20)
                        + (n.online() ? "(ONLINE)" : "(STALE)"))
                .collect(Collectors.joining(", "));

        int freePoolRequests = quotas.stream()
                .filter(q -> q.tier() == ProviderTier.FREE_POOL)
                .mapToInt(q -> q.requestsUsedToday() == null ? 0 : q.requestsUsedToday())
                .sum();
        long burnAlerts = quotas.stream().filter(QuotaSummary::burnRateAlert).count();
        long cooldownCount = quotas.stream().filter(q -> q.status() == ProviderStatus.COOLDOWN).count();

        String content = String.format(
                "Worker PC local (RX 6600): onlineParaInferencia=%s (%s) | FREE_POOL hoje=%d reqs (alertas >=80%%=%d, cooldown=%d)",
                localOnline,
                nodeSummary,
                freePoolRequests,
                burnAlerts,
                cooldownCount
        );
        return Optional.of(new ContextBlock(key(), ContextSensitivity.SAFE_METADATA, content, order()));
    }
}
