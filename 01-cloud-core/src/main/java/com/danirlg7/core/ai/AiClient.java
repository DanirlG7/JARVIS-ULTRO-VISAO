package com.danirlg7.core.ai;

public interface AiClient {
    /** persona: JARVIS | ULTRON | VISAO. Implementacoes: GeminiClient, GroqClient, OllamaClient. */
    String generate(String persona, String prompt);
}
