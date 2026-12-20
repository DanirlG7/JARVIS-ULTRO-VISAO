package com.danirlg7.core.node;

import com.danirlg7.core.ai.AiProperties;
import com.danirlg7.core.security.SecurityProperties;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.net.SocketTimeoutException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Cliente HTTP autenticado via X-API-Key para autonomia segura no 03-local-worker
 * (/files/list, /files/read, /shortcuts/run).
 */
@Service
public class LocalWorkerActionClient {

    public record WorkerFileEntry(
            String name,
            String path,
            boolean isDir,
            long sizeBytes,
            String modifiedAt,
            String ext
    ) {
    }

    public record WorkerFileListResult(
            String path,
            List<WorkerFileEntry> entries,
            boolean truncated,
            String state
    ) {
    }

    public record WorkerFileReadResult(
            String path,
            String name,
            String ext,
            long sizeBytes,
            boolean truncated,
            String content,
            String state
    ) {
    }

    public record WorkerShortcutResult(
            boolean ok,
            String action,
            String target,
            String detail,
            String state
    ) {
    }

    private final AiProperties aiProperties;
    private final SecurityProperties securityProperties;
    private final RestClient restClient;
    private final ObjectMapper objectMapper;

    @Autowired
    public LocalWorkerActionClient(
            AiProperties aiProperties,
            SecurityProperties securityProperties,
            ObjectMapper objectMapper
    ) {
        this.aiProperties = aiProperties;
        this.securityProperties = securityProperties;
        this.objectMapper = objectMapper;
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout((int) Duration.ofSeconds(4).toMillis());
        factory.setReadTimeout((int) Duration.ofSeconds(15).toMillis());
        this.restClient = RestClient.builder()
                .baseUrl(aiProperties.getLocalWorkerUrl())
                .requestFactory(factory)
                .build();
    }

    public LocalWorkerActionClient(
            AiProperties aiProperties,
            SecurityProperties securityProperties,
            RestClient restClient,
            ObjectMapper objectMapper
    ) {
        this.aiProperties = aiProperties;
        this.securityProperties = securityProperties;
        this.restClient = restClient;
        this.objectMapper = objectMapper;
    }

    public WorkerFileListResult listFiles(String path, Integer maxEntries) {
        if (path == null || path.isBlank()) {
            throw new IllegalArgumentException("Caminho obrigatorio");
        }
        int bounded = maxEntries == null ? 50 : Math.max(1, Math.min(200, maxEntries));
        Map<String, Object> body = Map.of("path", path.trim(), "max_entries", bounded);
        JsonNode json = postWorker("/files/list", body);
        List<WorkerFileEntry> entries = new ArrayList<>();
        JsonNode entriesNode = json.path("entries");
        if (entriesNode.isArray()) {
            for (JsonNode item : entriesNode) {
                entries.add(new WorkerFileEntry(
                        item.path("name").asText(""),
                        item.path("path").asText(""),
                        item.path("is_dir").asBoolean(false),
                        item.path("size_bytes").asLong(0L),
                        item.path("modified_at").asText(""),
                        item.path("ext").asText("")
                ));
            }
        }
        return new WorkerFileListResult(
                json.path("path").asText(path.trim()),
                List.copyOf(entries),
                json.path("truncated").asBoolean(false),
                json.path("state").asText("IDLE")
        );
    }

    public WorkerFileReadResult readFile(String path, Integer maxBytes) {
        if (path == null || path.isBlank()) {
            throw new IllegalArgumentException("Caminho obrigatorio");
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("path", path.trim());
        if (maxBytes != null) {
            body.put("max_bytes", Math.max(256, Math.min(131072, maxBytes)));
        }
        JsonNode json = postWorker("/files/read", body);
        return new WorkerFileReadResult(
                json.path("path").asText(path.trim()),
                json.path("name").asText(""),
                json.path("ext").asText(""),
                json.path("size_bytes").asLong(0L),
                json.path("truncated").asBoolean(false),
                json.path("content").asText(""),
                json.path("state").asText("IDLE")
        );
    }

    public WorkerShortcutResult runShortcut(String action, String target) {
        if (action == null || action.isBlank() || target == null || target.isBlank()) {
            throw new IllegalArgumentException("action e target sao obrigatorios");
        }
        Map<String, Object> body = Map.of(
                "action", action.trim().toUpperCase(),
                "target", target.trim()
        );
        JsonNode json = postWorker("/shortcuts/run", body);
        return new WorkerShortcutResult(
                json.path("ok").asBoolean(false),
                json.path("action").asText(action.trim()),
                json.path("target").asText(target.trim()),
                json.path("detail").asText(""),
                json.path("state").asText("IDLE")
        );
    }

    private JsonNode postWorker(String uriPath, Map<String, Object> payload) {
        String inbound = aiProperties != null ? aiProperties.getLocalWorkerInboundToken() : null;
        String apiKey = (inbound != null && !inbound.isBlank())
                ? inbound.trim()
                : (securityProperties != null ? securityProperties.getWorkerApiKey() : null);
        if (apiKey == null || apiKey.isBlank()) {
            throw new WorkerOperationException(503, "WORKER_INBOUND_TOKEN/WORKER_API_KEY nao configurada");
        }
        try {
            String raw = restClient.post()
                    .uri(uriPath)
                    .header("X-API-Key", apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(String.class);
            if (raw == null || raw.isBlank()) {
                throw new WorkerOperationException(502, "Resposta vazia do worker local");
            }
            return objectMapper.readTree(raw);
        } catch (RestClientResponseException ex) {
            int status = ex.getStatusCode().value();
            if (status == 530) {
                throw new WorkerOperationException(503, "Worker local offline (tunel Cloudflare indisponivel)", ex);
            }
            String safeMessage = mapWorkerError(status, extractDetail(ex.getResponseBodyAsString()));
            throw new WorkerOperationException(status, safeMessage, ex);
        } catch (ResourceAccessException ex) {
            if (hasTimeoutCause(ex)) {
                throw new WorkerOperationException(504, "Timeout ao aguardar resposta do worker local", ex);
            }
            throw new WorkerOperationException(503, "Worker local offline ou inacessivel", ex);
        } catch (RestClientException ex) {
            throw new WorkerOperationException(502, "Falha de comunicacao com o worker local", ex);
        } catch (Exception ex) {
            if (ex instanceof WorkerOperationException woe) {
                throw woe;
            }
            throw new WorkerOperationException(502, "Resposta invalida do worker local", ex);
        }
    }

    private String extractDetail(String body) {
        if (body == null || body.isBlank()) {
            return "";
        }
        try {
            JsonNode node = objectMapper.readTree(body);
            String detail = node.path("detail").asText("");
            if (!detail.isBlank()) {
                return detail;
            }
        } catch (Exception ignored) {
            // Ignora JSON invalido na resposta de erro
        }
        return "";
    }

    private static String mapWorkerError(int status, String detail) {
        String lower = detail == null ? "" : detail.toLowerCase();
        return switch (status) {
            case 400, 422 -> "Requisicao invalida para o worker local";
            case 401 -> "Falha de autenticacao interna no worker local";
            case 403 -> lower.contains("shortcut") || lower.contains("action")
                    ? "Atalho nao autorizado na allowlist local"
                    : "Acesso negado: caminho fora de WORKER_ALLOWED_ROOTS";
            case 404 -> "Arquivo ou diretorio nao encontrado no worker local";
            case 413 -> "Arquivo excede o limite de leitura permitido no worker local";
            case 415 -> "Extensao ou tipo de arquivo nao suportado para leitura";
            case 503 -> "Worker local indisponivel (GAMING/ECO/offline)";
            default -> "Erro no worker local (HTTP " + status + ")";
        };
    }

    private static boolean hasTimeoutCause(Throwable ex) {
        Throwable cur = ex;
        while (cur != null) {
            if (cur instanceof SocketTimeoutException) {
                return true;
            }
            cur = cur.getCause();
        }
        return false;
    }
}
