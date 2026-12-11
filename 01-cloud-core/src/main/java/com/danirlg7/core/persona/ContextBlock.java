package com.danirlg7.core.persona;

public record ContextBlock(
        String key,
        ContextSensitivity sensitivity,
        String content,
        int order
) {
}
