package com.danirlg7.core.ai;

import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.orchestrator.PersonaRouter;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.web.client.RestClientCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

@Service
public class GeminiClient implements AiClient {

    private static final Logger log = LoggerFactory.getLogger(GeminiClient.class);
    private static final String GOOGLE_PREFIX = "google:";
    private static final Pattern SAFE_MODEL_ID = Pattern.compile("^[a-zA-Z0-9._-]+$");

    private final AiProperties properties;
    private final PersonaRouter personaRouter;
    private final RestClient restClient;
    private final Clock clock;

    @Configuration
    static class HttpTimeoutConfig {
        @Bean
        RestClientCustomizer geminiTimeoutCustomizer(AiProperties props) {
            int timeoutSeconds = Math.max(1, props.getGeminiTimeoutSeconds());
            return builder -> {
                SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
                factory.setConnectTimeout(Duration.ofSeconds(Math.min(10, timeoutSeconds)));
                factory.setReadTimeout(Duration.ofSeconds(timeoutSeconds));
                builder.requestFactory(factory);
            };
        }
    }

    @Autowired
    public GeminiClient(
            AiProperties properties,
            PersonaRouter personaRouter,
            RestClient.Builder restClientBuilder,
            Clock clock
    ) {
        this.properties = properties;
        this.personaRouter = personaRouter;
        String baseUrl = properties.getGeminiBaseUrl() == null || properties.getGeminiBaseUrl().isBlank()
                ? "https://generativelanguage.googleapis.com"
                : properties.getGeminiBaseUrl().trim();
        this.restClient = restClientBuilder.baseUrl(baseUrl).build();
        this.clock = clock;
    }

    @Override
    public String generate(String persona, String prompt) {
        Persona parsed = personaRouter.parsePersona(persona);
        String systemPrompt;
        try {
            systemPrompt = personaRouter.systemPrompt(parsed.name());
        } catch (IOException ex) {
            throw new AiProviderException(
                    "Falha ao ler prompt da persona " + parsed.name(),
                    GOOGLE_PREFIX + properties.getGeminiDefaultModel(),
                    500,
                    1,
                    0,
                    0
            );
        }
        String providerName = GOOGLE_PREFIX + extractModelId(properties.getGeminiDefaultModel());
        return generateWithMetadata(providerName, parsed, systemPrompt, prompt).content();
    }

    public AiGenerationResult generateWithMetadata(
            String providerName,
            Persona persona,
            String systemPrompt,
            String prompt
    ) {
        return generateWithMetadata(providerName, persona, systemPrompt, prompt, AiCallOptions.defaults());
    }

    public AiGenerationResult generateWithMetadata(
            String providerName,
            Persona persona,
            String systemPrompt,
            String prompt,
            AiCallOptions options
    ) {
        String modelId = extractModelId(providerName);
        String normalizedProvider = GOOGLE_PREFIX + modelId;

        String apiKey = properties.getGeminiApiKey();
        if (apiKey == null || apiKey.isBlank()) {
            throw new AiProviderException(
                    "GEMINI_API_KEY nao configurada",
                    normalizedProvider,
                    503,
                    1,
                    0,
                    0
            );
        }

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("system_instruction", Map.of("parts", List.of(Map.of("text", systemPrompt))));
        body.put("contents", List.of(Map.of("role", "user", "parts", List.of(Map.of("text", prompt)))));
        if (options != null && options.hasGenerationOverrides()) {
            Map<String, Object> generationConfig = new LinkedHashMap<>();
            if (options.temperature() != null) {
                generationConfig.put("temperature", options.temperature());
            }
            if (options.maxOutputTokens() != null) {
                generationConfig.put("maxOutputTokens", options.maxOutputTokens());
            }
            body.put("generationConfig", generationConfig);
        }

        int maxAttempts = Math.max(1, Math.min(3, properties.getGeminiMaxAttempts()));
        long baseBackoffMs = Math.max(0L, Math.min(2000L, properties.getGeminiRetryBackoffMs()));
        Instant startedAt = clock.instant();

        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                JsonNode response = restClient.post()
                        .uri("/v1beta/models/{model}:generateContent", modelId)
                        .header("x-goog-api-key", apiKey.trim())
                        .contentType(MediaType.APPLICATION_JSON)
                        .accept(MediaType.APPLICATION_JSON)
                        .body(body)
                        .retrieve()
                        .body(JsonNode.class);

                int latencyMs = elapsedMillis(startedAt);
                String text = extractText(response);
                if (text.isBlank()) {
                    log.warn("Gemini upstream empty response: model={}, attempt={}/{}, latencyMs={}",
                            modelId, attempt, maxAttempts, latencyMs);
                    if (attempt < maxAttempts && sleepBackoff(baseBackoffMs * attempt)) {
                        continue;
                    }
                    throw new AiProviderException(
                            "Resposta vazia da API Gemini para modelo " + modelId,
                            normalizedProvider,
                            502,
                            false,
                            attempt,
                            0,
                            latencyMs,
                            null
                    );
                }

                JsonNode usage = response.path("usageMetadata");
                int tokensIn = Math.max(0, usage.path("promptTokenCount").asInt(0));
                int tokensOut = Math.max(0, usage.path("candidatesTokenCount").asInt(0));

                return new AiGenerationResult(
                        normalizedProvider,
                        modelId,
                        text,
                        tokensIn,
                        tokensOut,
                        latencyMs,
                        attempt,
                        200,
                        0
                );
            } catch (RestClientResponseException ex) {
                int latencyMs = elapsedMillis(startedAt);
                int status = ex.getStatusCode().value();
                int rateLimited = status == 429 ? 1 : 0;
                log.warn("Gemini upstream HTTP error: model={}, status={}, attempt={}/{}, latencyMs={}",
                        modelId, status, attempt, maxAttempts, latencyMs);
                boolean transientHttp = status >= 500;
                if (transientHttp && attempt < maxAttempts && sleepBackoff(baseBackoffMs * attempt)) {
                    continue;
                }
                throw new AiProviderException(
                        "Erro HTTP " + status + " na chamada ao modelo " + modelId,
                        normalizedProvider,
                        status,
                        status == 504,
                        attempt,
                        rateLimited,
                        latencyMs,
                        null
                );
            } catch (ResourceAccessException ex) {
                int latencyMs = elapsedMillis(startedAt);
                log.warn("Gemini upstream network/timeout error: model={}, attempt={}/{}, latencyMs={}, causeChain={}",
                        modelId, attempt, maxAttempts, latencyMs, sanitizeCauseChain(ex));
                if (attempt < maxAttempts && sleepBackoff(baseBackoffMs * attempt)) {
                    continue;
                }
                Throwable root = ex.getMostSpecificCause() != null ? ex.getMostSpecificCause() : ex;
                throw new AiProviderException(
                        "Timeout ou falha de rede ao chamar modelo " + modelId,
                        normalizedProvider,
                        null,
                        true,
                        attempt,
                        0,
                        latencyMs,
                        root
                );
            } catch (RestClientException ex) {
                int latencyMs = elapsedMillis(startedAt);
                log.warn("Gemini upstream client error: model={}, attempt={}/{}, latencyMs={}, causeChain={}",
                        modelId, attempt, maxAttempts, latencyMs, sanitizeCauseChain(ex));
                throw new AiProviderException(
                        "Falha de comunicacao com provedor para modelo " + modelId,
                        normalizedProvider,
                        502,
                        false,
                        attempt,
                        0,
                        latencyMs,
                        null
                );
            }
        }

        throw new AiProviderException(
                "Falha inesperada apos tentativas ao modelo " + modelId,
                normalizedProvider,
                502,
                false,
                maxAttempts,
                0,
                elapsedMillis(startedAt),
                null
        );
    }

    private static boolean sleepBackoff(long millis) {
        if (millis <= 0L) {
            return true;
        }
        try {
            Thread.sleep(millis);
            return true;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    static String sanitizeCauseChain(Throwable ex) {
        if (ex == null) {
            return "none";
        }
        StringBuilder sb = new StringBuilder();
        Throwable current = ex;
        int depth = 0;
        while (current != null && depth < 6) {
            if (depth > 0) {
                sb.append(" -> ");
            }
            sb.append(current.getClass().getSimpleName());
            String msg = current.getMessage();
            if (msg != null && !msg.isBlank()) {
                String sanitized = msg.replace('\r', ' ').replace('\n', ' ')
                        .replaceAll("AIza[0-9A-Za-z_-]{10,}", "[REDACTED]")
                        .replaceAll("(?i)(x-goog-api-key|authorization|bearer)\\s*[:=]?\\s*\\S+", "$1=[REDACTED]")
                        .replaceAll("(?i)([?&]key=)[^&\\s]+", "$1[REDACTED]")
                        .trim();
                if (sanitized.length() > 120) {
                    sanitized = sanitized.substring(0, 120) + "...";
                }
                sb.append(": ").append(sanitized);
            }
            current = current.getCause();
            depth++;
        }
        return sb.toString();
    }

    public String extractModelId(String providerName) {
        String candidate = providerName;
        if (candidate != null && candidate.startsWith(GOOGLE_PREFIX)) {
            candidate = candidate.substring(GOOGLE_PREFIX.length());
        }
        if (candidate == null || candidate.isBlank()) {
            candidate = properties.getGeminiDefaultModel();
        }
        String trimmed = candidate == null ? "" : candidate.trim();
        if (!SAFE_MODEL_ID.matcher(trimmed).matches()) {
            throw new IllegalArgumentException("Identificador de modelo Gemini invalido");
        }
        return trimmed;
    }

    private int elapsedMillis(Instant startedAt) {
        long ms = Duration.between(startedAt, clock.instant()).toMillis();
        return (int) Math.max(0L, Math.min(Integer.MAX_VALUE, ms));
    }

    private static String extractText(JsonNode response) {
        if (response == null) {
            return "";
        }
        JsonNode candidates = response.path("candidates");
        if (!candidates.isArray() || candidates.isEmpty()) {
            return "";
        }
        JsonNode parts = candidates.get(0).path("content").path("parts");
        if (!parts.isArray() || parts.isEmpty()) {
            return "";
        }
        StringBuilder sb = new StringBuilder();
        for (JsonNode part : parts) {
            JsonNode textNode = part.get("text");
            if (textNode != null && textNode.isTextual()) {
                sb.append(textNode.asText());
            }
        }
        return sb.toString().trim();
    }
}
