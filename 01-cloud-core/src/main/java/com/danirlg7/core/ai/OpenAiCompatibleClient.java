package com.danirlg7.core.ai;

import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.orchestrator.PersonaRouter;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Cliente HTTP para provedores compativeis com a API OpenAI (Groq LLM e Groq Whisper STT).
 * Nunca expoe Authorization/Bearer ou prefixos gsk_/sk- em logs ou excecoes.
 */
@Service
public class OpenAiCompatibleClient implements AiClient {

    public static final String GROQ_PREFIX = "groq:";
    public static final String OPENAI_PREFIX = "openai:";
    public static final String WHISPER_PROVIDER = "groq:whisper-large-v3-turbo";

    private static final Logger log = LoggerFactory.getLogger(OpenAiCompatibleClient.class);
    private static final Pattern SAFE_MODEL_ID = Pattern.compile("^[a-zA-Z0-9._/-]+$");
    private static final Pattern SAFE_LANG = Pattern.compile("^[a-zA-Z]{2,8}(-[a-zA-Z0-9]{2,8})?$");
    private static final int MAX_AUDIO_BYTES = 10 * 1024 * 1024;

    private record EndpointConfig(String normalizedProvider, String modelId, String baseUrl, String apiKey) {
    }

    private final AiProperties properties;
    private final PersonaRouter personaRouter;
    private final RestClient restClient;
    private final Clock clock;

    @Autowired
    public OpenAiCompatibleClient(
            AiProperties properties,
            PersonaRouter personaRouter,
            RestClient.Builder restClientBuilder,
            Clock clock
    ) {
        this.properties = properties;
        this.personaRouter = personaRouter;
        int timeoutSeconds = Math.max(1, properties.getGroqTimeoutSeconds());
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(Math.min(10, timeoutSeconds)));
        factory.setReadTimeout(Duration.ofSeconds(timeoutSeconds));
        this.restClient = restClientBuilder.clone().requestFactory(factory).build();
        this.clock = clock;
    }

    OpenAiCompatibleClient(
            AiProperties properties,
            PersonaRouter personaRouter,
            RestClient restClient,
            Clock clock
    ) {
        this.properties = properties;
        this.personaRouter = personaRouter;
        this.restClient = restClient;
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
                    GROQ_PREFIX + properties.getGroqDefaultModel(),
                    500,
                    1,
                    0,
                    0
            );
        }
        String providerName = GROQ_PREFIX + extractModelId(GROQ_PREFIX + properties.getGroqDefaultModel());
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
        if (prompt == null || prompt.isBlank()) {
            throw new IllegalArgumentException("Prompt obrigatorio para inferencia");
        }
        EndpointConfig endpoint = resolveEndpoint(providerName);
        if (endpoint.apiKey() == null || endpoint.apiKey().isBlank()) {
            throw new AiProviderException(
                    "Chave de API nao configurada para " + endpoint.normalizedProvider(),
                    endpoint.normalizedProvider(),
                    503,
                    false,
                    1,
                    0,
                    0,
                    null
            );
        }

        List<Map<String, String>> messages = new ArrayList<>(2);
        if (systemPrompt != null && !systemPrompt.isBlank()) {
            messages.add(Map.of("role", "system", "content", systemPrompt));
        }
        messages.add(Map.of("role", "user", "content", prompt));

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", endpoint.modelId());
        body.put("messages", messages);
        if (options != null && options.hasGenerationOverrides()) {
            if (options.temperature() != null) {
                body.put("temperature", options.temperature());
            }
            if (options.maxOutputTokens() != null) {
                body.put("max_tokens", options.maxOutputTokens());
            }
        }

        int maxAttempts = Math.max(1, Math.min(3, properties.getGroqMaxAttempts()));
        long baseBackoffMs = Math.max(0L, Math.min(2000L, properties.getGroqRetryBackoffMs()));
        Instant startedAt = clock.instant();
        String url = endpoint.baseUrl() + "/chat/completions";

        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                JsonNode response = restClient.post()
                        .uri(url)
                        .header("Authorization", "Bearer " + endpoint.apiKey().trim())
                        .contentType(MediaType.APPLICATION_JSON)
                        .accept(MediaType.APPLICATION_JSON)
                        .body(body)
                        .retrieve()
                        .body(JsonNode.class);

                int latencyMs = elapsedMillis(startedAt);
                String text = extractChoiceText(response);
                if (text.isBlank()) {
                    log.warn("OpenAI-compatible upstream empty response: model={}, attempt={}/{}, latencyMs={}",
                            endpoint.modelId(), attempt, maxAttempts, latencyMs);
                    if (attempt < maxAttempts && sleepBackoff(baseBackoffMs * attempt)) {
                        continue;
                    }
                    throw new AiProviderException(
                            "Resposta vazia da API para modelo " + endpoint.modelId(),
                            endpoint.normalizedProvider(),
                            502,
                            false,
                            attempt,
                            0,
                            latencyMs,
                            null
                    );
                }

                JsonNode usage = response.path("usage");
                int tokensIn = Math.max(0, usage.path("prompt_tokens").asInt(0));
                int tokensOut = Math.max(0, usage.path("completion_tokens").asInt(0));

                return new AiGenerationResult(
                        endpoint.normalizedProvider(),
                        endpoint.modelId(),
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
                log.warn("OpenAI-compatible upstream HTTP error: model={}, persona={}, status={}, attempt={}/{}, latencyMs={}",
                        endpoint.modelId(), persona, status, attempt, maxAttempts, latencyMs);
                boolean transientHttp = status >= 500;
                if (transientHttp && attempt < maxAttempts && sleepBackoff(baseBackoffMs * attempt)) {
                    continue;
                }
                throw new AiProviderException(
                        "Erro HTTP " + status + " na chamada ao modelo " + endpoint.modelId(),
                        endpoint.normalizedProvider(),
                        status,
                        status == 504,
                        attempt,
                        rateLimited,
                        latencyMs,
                        null
                );
            } catch (ResourceAccessException ex) {
                int latencyMs = elapsedMillis(startedAt);
                log.warn("OpenAI-compatible upstream network/timeout error: model={}, attempt={}/{}, latencyMs={}, causeChain={}",
                        endpoint.modelId(), attempt, maxAttempts, latencyMs, sanitizeCauseChain(ex, endpoint.apiKey()));
                if (attempt < maxAttempts && sleepBackoff(baseBackoffMs * attempt)) {
                    continue;
                }
                Throwable root = ex.getMostSpecificCause() != null ? ex.getMostSpecificCause() : ex;
                throw new AiProviderException(
                        "Timeout ou falha de rede ao chamar modelo " + endpoint.modelId(),
                        endpoint.normalizedProvider(),
                        null,
                        true,
                        attempt,
                        0,
                        latencyMs,
                        root
                );
            } catch (RestClientException ex) {
                int latencyMs = elapsedMillis(startedAt);
                log.warn("OpenAI-compatible upstream client error: model={}, attempt={}/{}, latencyMs={}, causeChain={}",
                        endpoint.modelId(), attempt, maxAttempts, latencyMs, sanitizeCauseChain(ex, endpoint.apiKey()));
                throw new AiProviderException(
                        "Falha de comunicacao com provedor para modelo " + endpoint.modelId(),
                        endpoint.normalizedProvider(),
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
                "Falha inesperada apos tentativas ao modelo " + endpoint.modelId(),
                endpoint.normalizedProvider(),
                502,
                false,
                maxAttempts,
                0,
                elapsedMillis(startedAt),
                null
        );
    }

    public AudioTranscriptionResult transcribeAudio(
            byte[] audioBytes,
            String filename,
            String language,
            String promptHint
    ) {
        if (audioBytes == null || audioBytes.length == 0) {
            throw new IllegalArgumentException("Arquivo de audio vazio");
        }
        if (audioBytes.length > MAX_AUDIO_BYTES) {
            throw new IllegalArgumentException("Arquivo de audio excede limite de 10 MB");
        }

        String apiKey = properties.getGroqApiKey();
        if (apiKey == null || apiKey.isBlank()) {
            throw new AiProviderException(
                    "GROQ_API_KEY nao configurada para transcricao Whisper",
                    WHISPER_PROVIDER,
                    503,
                    false,
                    1,
                    0,
                    0,
                    null
            );
        }

        String modelId = extractModelId(properties.getGroqWhisperModel());
        String normalizedProvider = GROQ_PREFIX + modelId;
        String baseUrl = normalizeBaseUrl(properties.getGroqBaseUrl(), "https://api.groq.com/openai/v1");
        String safeFilename = sanitizeAudioFilename(filename);
        String safeLanguage = normalizeLanguage(language);

        MultiValueMap<String, Object> parts = new LinkedMultiValueMap<>();
        ByteArrayResource resource = new ByteArrayResource(audioBytes) {
            @Override
            public String getFilename() {
                return safeFilename;
            }
        };
        parts.add("file", resource);
        parts.add("model", modelId);
        parts.add("response_format", "json");
        if (safeLanguage != null) {
            parts.add("language", safeLanguage);
        }
        if (promptHint != null && !promptHint.isBlank()) {
            String trimmedHint = promptHint.trim();
            parts.add("prompt", trimmedHint.length() > 400 ? trimmedHint.substring(0, 400) : trimmedHint);
        }

        int maxAttempts = Math.max(1, Math.min(3, properties.getGroqMaxAttempts()));
        long baseBackoffMs = Math.max(0L, Math.min(2000L, properties.getGroqRetryBackoffMs()));
        Instant startedAt = clock.instant();
        String url = baseUrl + "/audio/transcriptions";

        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                JsonNode response = restClient.post()
                        .uri(url)
                        .header("Authorization", "Bearer " + apiKey.trim())
                        .contentType(MediaType.MULTIPART_FORM_DATA)
                        .accept(MediaType.APPLICATION_JSON)
                        .body(parts)
                        .retrieve()
                        .body(JsonNode.class);

                int latencyMs = elapsedMillis(startedAt);
                String text = response == null ? "" : response.path("text").asText("").trim();
                if (text.isBlank()) {
                    if (attempt < maxAttempts && sleepBackoff(baseBackoffMs * attempt)) {
                        continue;
                    }
                    throw new AiProviderException(
                            "Transcricao vazia retornada pelo Whisper",
                            normalizedProvider,
                            502,
                            false,
                            attempt,
                            0,
                            latencyMs,
                            null
                    );
                }
                return new AudioTranscriptionResult(
                        normalizedProvider,
                        modelId,
                        text,
                        latencyMs,
                        attempt,
                        200,
                        0
                );
            } catch (RestClientResponseException ex) {
                int latencyMs = elapsedMillis(startedAt);
                int status = ex.getStatusCode().value();
                int rateLimited = status == 429 ? 1 : 0;
                log.warn("Groq Whisper HTTP error: model={}, status={}, attempt={}/{}, latencyMs={}",
                        modelId, status, attempt, maxAttempts, latencyMs);
                boolean transientHttp = status >= 500;
                if (transientHttp && attempt < maxAttempts && sleepBackoff(baseBackoffMs * attempt)) {
                    continue;
                }
                throw new AiProviderException(
                        "Erro HTTP " + status + " na transcricao Whisper",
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
                log.warn("Groq Whisper network/timeout error: model={}, attempt={}/{}, latencyMs={}, causeChain={}",
                        modelId, attempt, maxAttempts, latencyMs, sanitizeCauseChain(ex, apiKey));
                if (attempt < maxAttempts && sleepBackoff(baseBackoffMs * attempt)) {
                    continue;
                }
                Throwable root = ex.getMostSpecificCause() != null ? ex.getMostSpecificCause() : ex;
                throw new AiProviderException(
                        "Timeout ou falha de rede na transcricao Whisper",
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
                log.warn("Groq Whisper client error: model={}, attempt={}/{}, latencyMs={}, causeChain={}",
                        modelId, attempt, maxAttempts, latencyMs, sanitizeCauseChain(ex, apiKey));
                throw new AiProviderException(
                        "Falha de comunicacao na transcricao Whisper",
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
                "Falha inesperada na transcricao Whisper",
                normalizedProvider,
                502,
                false,
                maxAttempts,
                0,
                elapsedMillis(startedAt),
                null
        );
    }

    private EndpointConfig resolveEndpoint(String providerName) {
        String trimmed = providerName == null ? "" : providerName.trim();
        if (trimmed.startsWith(OPENAI_PREFIX)) {
            String modelId = extractModelId(trimmed.substring(OPENAI_PREFIX.length()));
            return new EndpointConfig(
                    OPENAI_PREFIX + modelId,
                    modelId,
                    normalizeBaseUrl(properties.getOpenaiBaseUrl(), "https://api.openai.com/v1"),
                    properties.getOpenaiApiKey()
            );
        }
        String candidate = trimmed.startsWith(GROQ_PREFIX)
                ? trimmed.substring(GROQ_PREFIX.length())
                : (trimmed.isBlank() ? properties.getGroqDefaultModel() : trimmed);
        String modelId = extractModelId(candidate);
        return new EndpointConfig(
                GROQ_PREFIX + modelId,
                modelId,
                normalizeBaseUrl(properties.getGroqBaseUrl(), "https://api.groq.com/openai/v1"),
                properties.getGroqApiKey()
        );
    }

    public String extractModelId(String rawModel) {
        String candidate = rawModel == null ? "" : rawModel.trim();
        if (candidate.startsWith(GROQ_PREFIX)) {
            candidate = candidate.substring(GROQ_PREFIX.length()).trim();
        } else if (candidate.startsWith(OPENAI_PREFIX)) {
            candidate = candidate.substring(OPENAI_PREFIX.length()).trim();
        }
        if (candidate.isBlank()
                || candidate.contains("..")
                || candidate.startsWith("/")
                || candidate.endsWith("/")
                || !SAFE_MODEL_ID.matcher(candidate).matches()) {
            throw new IllegalArgumentException("Identificador de modelo OpenAI-compatible invalido");
        }
        return candidate;
    }

    private static String normalizeBaseUrl(String rawUrl, String fallback) {
        String base = (rawUrl == null || rawUrl.isBlank()) ? fallback : rawUrl.trim();
        while (base.endsWith("/")) {
            base = base.substring(0, base.length() - 1);
        }
        return base;
    }

    private static String extractChoiceText(JsonNode response) {
        if (response == null) {
            return "";
        }
        JsonNode choices = response.path("choices");
        if (!choices.isArray() || choices.isEmpty()) {
            return "";
        }
        JsonNode content = choices.get(0).path("message").path("content");
        if (content.isTextual()) {
            return content.asText().trim();
        }
        if (content.isArray()) {
            StringBuilder sb = new StringBuilder();
            for (JsonNode part : content) {
                JsonNode textNode = part.get("text");
                if (textNode != null && textNode.isTextual()) {
                    sb.append(textNode.asText());
                }
            }
            return sb.toString().trim();
        }
        return "";
    }

    private static String sanitizeAudioFilename(String filename) {
        String candidate = filename == null ? "" : filename.trim().toLowerCase(Locale.ROOT);
        int dot = candidate.lastIndexOf('.');
        String ext = dot >= 0 ? candidate.substring(dot + 1) : "webm";
        return switch (ext) {
            case "webm", "ogg", "wav", "mp3", "m4a", "mp4", "mpeg", "flac" -> "audio." + ext;
            default -> "audio.webm";
        };
    }

    private static String normalizeLanguage(String language) {
        if (language == null || language.isBlank()) {
            return "pt";
        }
        String trimmed = language.trim();
        if (!SAFE_LANG.matcher(trimmed).matches()) {
            throw new IllegalArgumentException("Codigo de idioma invalido");
        }
        return trimmed;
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

    private int elapsedMillis(Instant startedAt) {
        long ms = Duration.between(startedAt, clock.instant()).toMillis();
        return (int) Math.max(0L, Math.min(Integer.MAX_VALUE, ms));
    }

    static String sanitizeCauseChain(Throwable ex, String apiKey) {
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
                sb.append(": ").append(sanitizeSecrets(msg, apiKey));
            }
            current = current.getCause();
            depth++;
        }
        return sb.toString();
    }

    static String sanitizeSecrets(String raw, String apiKey) {
        if (raw == null || raw.isBlank()) {
            return "none";
        }
        String sanitized = raw.replace('\r', ' ').replace('\n', ' ');
        if (apiKey != null && !apiKey.isBlank()) {
            sanitized = sanitized.replace(apiKey.trim(), "[REDACTED]");
        }
        sanitized = sanitized
                .replaceAll("gsk_[A-Za-z0-9_-]{10,}", "[REDACTED]")
                .replaceAll("sk-[A-Za-z0-9_-]{10,}", "[REDACTED]")
                .replaceAll("AIza[0-9A-Za-z_-]{10,}", "[REDACTED]")
                .replaceAll("(?i)(authorization|bearer|x-api-key|x-goog-api-key)\\s*[:=]?\\s*\\S+", "$1=[REDACTED]")
                .trim();
        if (sanitized.length() > 140) {
            sanitized = sanitized.substring(0, 140) + "...";
        }
        return sanitized;
    }
}
