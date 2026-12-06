package com.danirlg7.core.ai;

import java.util.List;

public record AiEmbeddingResult(
        String providerName,
        String modelId,
        List<Double> embedding,
        int dimensions,
        int latencyMs,
        int httpStatus
) {
}
