package com.danirlg7.core.ai;

import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.orchestrator.PersonaRouter;
import com.danirlg7.core.security.ApiKeyFilter;
import com.danirlg7.core.security.SecurityProperties;
import com.danirlg7.core.security.SecurityUtils;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.io.IOException;
import java.net.SocketTimeoutException;
import java.net.URI;
import java.net.http.HttpTimeoutException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Cliente HTTP autenticado (X-API-Key) para o proxy Ollama do worker Windows local.
 * Contrato: POST {LOCAL_WORKER_URL}/ollama/generate e /ollama/embed (ADR-009, ADR-010, ADR-011).
 */
@Service
public class LocalWorkerOllamaClient implements AiClient {

    public static final String LOCAL_CHAT_PROVIDER = "ollama-qwen-7b";
    public static final String LOCAL_EMBED_PROVIDER = "ollama-nomic-embed-text";

    private static final Logger log = LoggerFactory.getLogger(LocalWorkerOllamaClient.class);
    private static final String OLLAMA_PREFIX = "ollama:";
    private static final Set<String> ALLOWED_GENERATE_MODELS = Set.of("qwen2.5-coder:7b");
    private static final Set<String> ALLOWED_EMBED_MODELS = Set.of("nomic-embed-text:latest");
    private static final int MIN_API_KEY_LENGTH = 16;

    private final AiProperties properties;
    private final SecurityProperties securityProperties;
    private final PersonaRouter personaRouter;
    private final RestClient generateRestClient;
    private final RestClient embedRestClient;
    private final Clock clock;
    private final boolean useRelativeUris;

    @Autowired
    public LocalWorkerOllamaClient(
            AiProperties properties,
            SecurityProperties securityProperties,
            PersonaRouter personaRouter,
            RestClient.Builder restClientBuilder,
            Clock clock
    ) {
        this.properties = properties;
        this.securityProperties = securityProperties;
        this.personaRouter = personaRouter;
        this.clock = clock;

        String normalizedBaseUrl = normalizeBaseUrl(properties.getLocalWorkerUrl());
        this.useRelativeUris = normalizedBaseUrl != null;
        this.generateRestClient = buildClient(
                restClientBuilder,
                normalizedBaseUrl,
                Math.max(1, properties.getLocalWorkerGenerateTimeoutSeconds())
        );
        this.embedRestClient = buildClient(
                restClientBuilder,
                normalizedBaseUrl,
                Math.max(1, properties.getLocalWorkerEmbedTimeoutSeconds())
        );
    }

    LocalWorkerOllamaClient(
            AiProperties properties,
            SecurityProperties securityProperties,
            PersonaRouter personaRouter,
            RestClient generateRestClient,
            RestClient embedRestClient,
            Clock clock
    ) {
        this.properties = properties;
        this.securityProperties = securityProperties;
        this.personaRouter = personaRouter;
        this.generateRestClient = generateRestClient;
        this.embedRestClient = embedRestClient;
        this.clock = clock;
        this.useRelativeUris = false;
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
                    LOCAL_CHAT_PROVIDER,
                    500,
                    1,
                    0,
                    0
            );
        }
        return generateWithMetadata(LOCAL_CHAT_PROVIDER, parsed, systemPrompt, prompt).content();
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
        String modelId = resolveGenerateModelId(providerName);
        String normalizedProvider = normalizeGenerateProviderName(providerName);
        if (prompt == null || prompt.isBlank()) {
            throw new IllegalArgumentException("Prompt obrigatorio para inferencia local");
        }

        String baseUrl = requireValidBaseUrl(normalizedProvider);
        String apiKey = requireValidApiKey(normalizedProvider);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", modelId);
        body.put("prompt", prompt);
        if (systemPrompt != null && !systemPrompt.isBlank()) {
            body.put("system", systemPrompt);
        }
        if (options != null && options.hasGenerationOverrides()) {
            Map<String, Object> ollamaOptions = new LinkedHashMap<>();
            if (options.temperature() != null) {
                ollamaOptions.put("temperature", options.temperature());
            }
            if (options.maxOutputTokens() != null) {
                ollamaOptions.put("num_predict", options.maxOutputTokens());
            }
            body.put("options", ollamaOptions);
        }

        Instant startedAt = clock.instant();
        String targetUri = useRelativeUris ? "/ollama/generate" : baseUrl + "/ollama/generate";

        try {
            JsonNode response = generateRestClient.post()
                    .uri(targetUri)
                    .header(ApiKeyFilter.API_KEY_HEADER, apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(JsonNode.class);

            int measuredLatency = elapsedMillis(startedAt);
            if (response == null || !response.isObject()) {
                throw new AiProviderException(
                        "Resposta invalida do worker Ollama local para modelo " + modelId,
                        normalizedProvider,
                        502,
                        false,
                        1,
                        0,
                        measuredLatency,
                        null
                );
            }

            String text = response.path("response").asText("").trim();
            if (text.isBlank()) {
                log.warn("Local worker Ollama empty response: model={}, persona={}, latencyMs={}",
                        modelId, persona, measuredLatency);
                throw new AiProviderException(
                        "Resposta vazia do worker Ollama local para modelo " + modelId,
                        normalizedProvider,
                        502,
                        false,
                        1,
                        0,
                        measuredLatency,
                        null
                );
            }

            int tokensIn = Math.max(0, response.path("tokens_in").asInt(0));
            int tokensOut = Math.max(0, response.path("tokens_out").asInt(0));
            int reportedLatency = response.path("latency_ms").asInt(-1);
            int latencyMs = reportedLatency >= 0 ? reportedLatency : measuredLatency;

            return new AiGenerationResult(
                    normalizedProvider,
                    modelId,
                    text,
                    tokensIn,
                    tokensOut,
                    latencyMs,
                    1,
                    200,
                    0
            );
        } catch (RestClientResponseException ex) {
            throw mapHttpException(ex, normalizedProvider, modelId, elapsedMillis(startedAt), apiKey);
        } catch (ResourceAccessException ex) {
            throw mapResourceAccessException(ex, normalizedProvider, modelId, elapsedMillis(startedAt), apiKey);
        } catch (RestClientException ex) {
            int latencyMs = elapsedMillis(startedAt);
            log.warn("Local worker Ollama client error: model={}, latencyMs={}, causeChain={}",
                    modelId, latencyMs, sanitizeCauseChain(ex, apiKey));
            throw new AiProviderException(
                    "Falha de comunicacao com worker Ollama local para modelo " + modelId,
                    normalizedProvider,
                    502,
                    false,
                    1,
                    0,
                    latencyMs,
                    null
            );
        }
    }

    public AiEmbeddingResult embed(String input) {
        return embed(LOCAL_EMBED_PROVIDER, input);
    }

    public AiEmbeddingResult embed(String providerName, String input) {
        String modelId = resolveEmbedModelId(providerName);
        String normalizedProvider = normalizeEmbedProviderName(providerName);
        if (input == null || input.isBlank()) {
            throw new IllegalArgumentException("Input obrigatorio para embedding local");
        }

        String baseUrl = requireValidBaseUrl(normalizedProvider);
        String apiKey = requireValidApiKey(normalizedProvider);

        Map<String, Object> body = Map.of(
                "model", modelId,
                "input", input
        );

        Instant startedAt = clock.instant();
        String targetUri = useRelativeUris ? "/ollama/embed" : baseUrl + "/ollama/embed";

        try {
            JsonNode response = embedRestClient.post()
                    .uri(targetUri)
                    .header(ApiKeyFilter.API_KEY_HEADER, apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(JsonNode.class);

            int measuredLatency = elapsedMillis(startedAt);
            if (response == null || !response.isObject()) {
                throw new AiProviderException(
                        "Resposta invalida do worker Ollama local para embedding " + modelId,
                        normalizedProvider,
                        502,
                        false,
                        1,
                        0,
                        measuredLatency,
                        null
                );
            }

            JsonNode vectorNode = response.get("embedding");
            if (vectorNode == null || !vectorNode.isArray() || vectorNode.isEmpty()) {
                throw new AiProviderException(
                        "Vetor de embedding ausente ou vazio para modelo " + modelId,
                        normalizedProvider,
                        502,
                        false,
                        1,
                        0,
                        measuredLatency,
                        null
                );
            }

            List<Double> vector = new ArrayList<>(vectorNode.size());
            for (JsonNode val : vectorNode) {
                if (!val.isNumber()) {
                    throw new AiProviderException(
                            "Vetor de embedding invalido para modelo " + modelId,
                            normalizedProvider,
                            502,
                            false,
                            1,
                            0,
                            measuredLatency,
                            null
                    );
                }
                vector.add(val.asDouble());
            }

            int declaredDims = response.path("dimensions").asInt(vector.size());
            if (declaredDims <= 0 || declaredDims != vector.size()) {
                throw new AiProviderException(
                        "Dimensao inconsistente no embedding para modelo " + modelId,
                        normalizedProvider,
                        502,
                        false,
                        1,
                        0,
                        measuredLatency,
                        null
                );
            }

            int reportedLatency = response.path("latency_ms").asInt(-1);
            int latencyMs = reportedLatency >= 0 ? reportedLatency : measuredLatency;

            return new AiEmbeddingResult(
                    normalizedProvider,
                    modelId,
                    List.copyOf(vector),
                    vector.size(),
                    latencyMs,
                    200
            );
        } catch (RestClientResponseException ex) {
            throw mapHttpException(ex, normalizedProvider, modelId, elapsedMillis(startedAt), apiKey);
        } catch (ResourceAccessException ex) {
            throw mapResourceAccessException(ex, normalizedProvider, modelId, elapsedMillis(startedAt), apiKey);
        } catch (RestClientException ex) {
            int latencyMs = elapsedMillis(startedAt);
            log.warn("Local worker Ollama embed client error: model={}, latencyMs={}, causeChain={}",
                    modelId, latencyMs, sanitizeCauseChain(ex, apiKey));
            throw new AiProviderException(
                    "Falha de comunicacao com worker Ollama local para embedding " + modelId,
                    normalizedProvider,
                    502,
                    false,
                    1,
                    0,
                    latencyMs,
                    null
            );
        }
    }

    private AiProviderException mapHttpException(
            RestClientResponseException ex,
            String normalizedProvider,
            String modelId,
            int latencyMs,
            String apiKey
    ) {
        int status = ex.getStatusCode().value();
        int rateLimited = status == 429 ? 1 : 0;
        if (status == 530) {
            log.warn("Local worker offline via Cloudflare Tunnel (HTTP 530): model={}, latencyMs={}",
                    modelId, latencyMs);
            return new AiProviderException(
                    "Worker local offline (tunel Cloudflare HTTP 530)",
                    normalizedProvider,
                    503,
                    false,
                    1,
                    0,
                    latencyMs,
                    null
            );
        }
        log.warn("Local worker Ollama HTTP error: model={}, status={}, latencyMs={}, detail={}",
                modelId, status, latencyMs, sanitizeSecrets(ex.getMessage(), apiKey));
        return new AiProviderException(
                "Erro HTTP " + status + " no worker Ollama local (" + modelId + ")",
                normalizedProvider,
                status,
                status == 504,
                1,
                rateLimited,
                latencyMs,
                null
        );
    }

    private AiProviderException mapResourceAccessException(
            ResourceAccessException ex,
            String normalizedProvider,
            String modelId,
            int latencyMs,
            String apiKey
    ) {
        boolean isTimeout = isTimeoutException(ex);
        Throwable root = ex.getMostSpecificCause() != null ? ex.getMostSpecificCause() : ex;
        log.warn("Local worker Ollama {} error: model={}, latencyMs={}, causeChain={}",
                isTimeout ? "timeout" : "network", modelId, latencyMs, sanitizeCauseChain(ex, apiKey));

        if (isTimeout) {
            return new AiProviderException(
                    "Timeout ao chamar worker Ollama local para modelo " + modelId,
                    normalizedProvider,
                    null,
                    true,
                    1,
                    0,
                    latencyMs,
                    root
            );
        }

        // Worker offline / conexao recusada -> fail-closed como 503 Service Unavailable (sem fallback externo)
        return new AiProviderException(
                "Worker Ollama local indisponivel para modelo " + modelId,
                normalizedProvider,
                503,
                false,
                1,
                0,
                latencyMs,
                root
        );
    }

    private String requireValidBaseUrl(String normalizedProvider) {
        String normalized = normalizeBaseUrl(properties.getLocalWorkerUrl());
        if (normalized == null) {
            throw new AiProviderException(
                    "LOCAL_WORKER_URL invalida ou nao configurada",
                    normalizedProvider,
                    503,
                    false,
                    1,
                    0,
                    0,
                    null
            );
        }
        return normalized;
    }

    private String requireValidApiKey(String normalizedProvider) {
        String inbound = properties == null ? null : properties.getLocalWorkerInboundToken();
        String apiKey = (inbound != null && !inbound.isBlank())
                ? inbound
                : (securityProperties == null ? null : securityProperties.getWorkerApiKey());
        if (SecurityUtils.isPlaceholderSecret(apiKey) || apiKey.trim().length() < MIN_API_KEY_LENGTH) {
            throw new AiProviderException(
                    "WORKER_INBOUND_TOKEN/WORKER_API_KEY nao configurada ou invalida",
                    normalizedProvider,
                    503,
                    false,
                    1,
                    0,
                    0,
                    null
            );
        }
        return apiKey.trim();
    }

    public String resolveGenerateModelId(String providerName) {
        String candidate = providerName == null || providerName.isBlank()
                ? properties.getLocalWorkerDefaultModel()
                : providerName.trim();
        if (LOCAL_CHAT_PROVIDER.equals(candidate)) {
            candidate = properties.getLocalWorkerDefaultModel();
        } else if (candidate.startsWith(OLLAMA_PREFIX)) {
            candidate = candidate.substring(OLLAMA_PREFIX.length());
        }
        String resolved = candidate == null ? "" : candidate.trim();
        if (!ALLOWED_GENERATE_MODELS.contains(resolved)) {
            throw new IllegalArgumentException("Modelo Ollama nao permitido na allowlist para generate");
        }
        return resolved;
    }

    public String resolveEmbedModelId(String providerName) {
        String candidate = providerName == null || providerName.isBlank()
                ? properties.getLocalWorkerEmbedModel()
                : providerName.trim();
        if (LOCAL_EMBED_PROVIDER.equals(candidate) || "nomic-embed-text".equals(candidate)) {
            candidate = properties.getLocalWorkerEmbedModel();
        } else if (candidate.startsWith(OLLAMA_PREFIX)) {
            candidate = candidate.substring(OLLAMA_PREFIX.length());
        }
        String resolved = candidate == null ? "" : candidate.trim();
        if (!ALLOWED_EMBED_MODELS.contains(resolved)) {
            throw new IllegalArgumentException("Modelo Ollama nao permitido na allowlist para embed");
        }
        return resolved;
    }

    private static String normalizeGenerateProviderName(String providerName) {
        if (providerName == null || providerName.isBlank() || LOCAL_CHAT_PROVIDER.equals(providerName.trim())) {
            return LOCAL_CHAT_PROVIDER;
        }
        return providerName.trim();
    }

    private static String normalizeEmbedProviderName(String providerName) {
        if (providerName == null || providerName.isBlank() || LOCAL_EMBED_PROVIDER.equals(providerName.trim())) {
            return LOCAL_EMBED_PROVIDER;
        }
        return providerName.trim();
    }

    static String normalizeBaseUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.isBlank()) {
            return null;
        }
        String trimmed = rawUrl.trim();
        while (trimmed.endsWith("/")) {
            trimmed = trimmed.substring(0, trimmed.length() - 1);
        }
        try {
            URI uri = URI.create(trimmed);
            String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
            if ((!"http".equals(scheme) && !"https".equals(scheme))
                    || uri.getHost() == null || uri.getHost().isBlank()) {
                return null;
            }
            return trimmed;
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private static boolean isTimeoutException(Throwable ex) {
        Throwable current = ex;
        int depth = 0;
        while (current != null && depth < 8) {
            if (current instanceof SocketTimeoutException || current instanceof HttpTimeoutException) {
                return true;
            }
            String className = current.getClass().getSimpleName().toLowerCase(Locale.ROOT);
            String msg = current.getMessage() == null ? "" : current.getMessage().toLowerCase(Locale.ROOT);
            if (className.contains("timeout") || msg.contains("timed out") || msg.contains("read timeout")) {
                return true;
            }
            current = current.getCause();
            depth++;
        }
        return false;
    }

    private static RestClient buildClient(RestClient.Builder baseBuilder, String baseUrl, int readTimeoutSeconds) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(Math.max(1, readTimeoutSeconds)));
        RestClient.Builder cloned = baseBuilder.clone().requestFactory(factory);
        if (baseUrl != null) {
            cloned.baseUrl(baseUrl);
        }
        return cloned.build();
    }

    private int elapsedMillis(Instant startedAt) {
        long ms = Duration.between(startedAt, clock.instant()).toMillis();
        return (int) Math.max(0L, Math.min(Integer.MAX_VALUE, ms));
    }

    static String sanitizeCauseChain(Throwable ex, String workerApiKey) {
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
                sb.append(": ").append(sanitizeSecrets(msg, workerApiKey));
            }
            current = current.getCause();
            depth++;
        }
        return sb.toString();
    }

    static String sanitizeSecrets(String raw, String workerApiKey) {
        if (raw == null || raw.isBlank()) {
            return "none";
        }
        String sanitized = raw.replace('\r', ' ').replace('\n', ' ');
        if (workerApiKey != null && !workerApiKey.isBlank()) {
            sanitized = sanitized.replace(workerApiKey.trim(), "[REDACTED]");
        }
        sanitized = sanitized
                .replaceAll("AIza[0-9A-Za-z_-]{10,}", "[REDACTED]")
                .replaceAll("(?i)(x-api-key|x-goog-api-key|authorization|bearer)\\s*[:=]?\\s*\\S+", "$1=[REDACTED]")
                .trim();
        if (sanitized.length() > 140) {
            sanitized = sanitized.substring(0, 140) + "...";
        }
        return sanitized;
    }
}
