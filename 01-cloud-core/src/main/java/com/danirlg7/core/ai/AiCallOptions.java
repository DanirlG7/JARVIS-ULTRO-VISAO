package com.danirlg7.core.ai;

public record AiCallOptions(
        Double temperature,
        Integer maxOutputTokens
) {
    public static AiCallOptions defaults() {
        return new AiCallOptions(null, null);
    }

    public boolean hasGenerationOverrides() {
        return temperature != null || maxOutputTokens != null;
    }
}
