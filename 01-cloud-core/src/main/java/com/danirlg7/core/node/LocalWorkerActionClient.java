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

    public record ObsidianVaultInfo(
            String name,
            String path,
            int noteCount,
            boolean isWriteRoot
    ) {
    }

    public record ObsidianStatusResult(
            boolean ok,
            String state,
            String writeRoot,
            List<ObsidianVaultInfo> vaults
    ) {
    }

    public record ObsidianNoteMatch(
            String vault,
            String title,
            String relativePath,
            String fullPath,
            List<String> tags,
            List<String> wikilinks,
            String snippet,
            String modifiedAt,
            int score
    ) {
    }

    public record ObsidianSearchResult(
            String query,
            String state,
            int totalScanned,
            List<ObsidianNoteMatch> matches
    ) {
    }

    public record ObsidianWriteResult(
            boolean ok,
            String action,
            String relativePath,
            String fullPath,
            int bytesWritten,
            boolean created,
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

    public ObsidianStatusResult getObsidianStatus() {
        JsonNode json = getWorker("/obsidian/status");
        List<ObsidianVaultInfo> vaults = new ArrayList<>();
        JsonNode vaultsNode = json.path("vaults");
        if (vaultsNode.isArray()) {
            for (JsonNode item : vaultsNode) {
                vaults.add(new ObsidianVaultInfo(
                        item.path("name").asText(""),
                        item.path("path").asText(""),
                        item.path("note_count").asInt(0),
                        item.path("is_write_root").asBoolean(false)
                ));
            }
        }
        return new ObsidianStatusResult(
                json.path("ok").asBoolean(false),
                json.path("state").asText("IDLE"),
                json.path("write_root").asText(""),
                List.copyOf(vaults)
        );
    }

    public ObsidianSearchResult searchObsidian(String query, Integer maxResults, String vaultName) {
        if (query == null || query.isBlank()) {
            throw new IllegalArgumentException("query obrigatoria");
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("query", query.trim());
        body.put("max_results", maxResults == null ? 10 : Math.max(1, Math.min(30, maxResults)));
        if (vaultName != null && !vaultName.isBlank()) {
            body.put("vault_name", vaultName.trim());
        }
        JsonNode json = postWorker("/obsidian/search", body);
        List<ObsidianNoteMatch> matches = new ArrayList<>();
        JsonNode matchesNode = json.path("matches");
        if (matchesNode.isArray()) {
            for (JsonNode item : matchesNode) {
                List<String> tags = readStringList(item.path("tags"));
                List<String> links = readStringList(item.path("wikilinks"));
                matches.add(new ObsidianNoteMatch(
                        item.path("vault").asText(""),
                        item.path("title").asText(""),
                        item.path("relative_path").asText(""),
                        item.path("full_path").asText(""),
                        tags,
                        links,
                        item.path("snippet").asText(""),
                        item.path("modified_at").asText(""),
                        item.path("score").asInt(0)
                ));
            }
        }
        return new ObsidianSearchResult(
                json.path("query").asText(query.trim()),
                json.path("state").asText("IDLE"),
                json.path("total_scanned").asInt(0),
                List.copyOf(matches)
        );
    }

    public ObsidianWriteResult writeObsidianNote(
            String folder,
            String filename,
            String title,
            String content,
            List<String> tags,
            List<String> wikilinks,
            String mode,
            String sectionHeading,
            String source
    ) {
        if (filename == null || filename.isBlank() || content == null || content.isBlank()) {
            throw new IllegalArgumentException("filename e content sao obrigatorios");
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("folder", folder == null || folder.isBlank() ? "06-Projetos" : folder.trim());
        body.put("filename", filename.trim());
        if (title != null && !title.isBlank()) {
            body.put("title", title.trim());
        }
        body.put("content", content);
        body.put("tags", tags == null ? List.of() : tags);
        body.put("wikilinks", wikilinks == null ? List.of() : wikilinks);
        body.put("mode", mode == null || mode.isBlank() ? "append" : mode.trim());
        if (sectionHeading != null && !sectionHeading.isBlank()) {
            body.put("section_heading", sectionHeading.trim());
        }
        body.put("source", source == null || source.isBlank() ? "jarvis" : source.trim());

        JsonNode json = postWorker("/obsidian/note", body);
        return parseWriteResult(json);
    }

    public ObsidianWriteResult appendObsidianDaily(
            String heading,
            String content,
            String date,
            List<String> tags,
            String source
    ) {
        if (content == null || content.isBlank()) {
            throw new IllegalArgumentException("content obrigatorio");
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("heading", heading == null || heading.isBlank() ? "Registro J.A.R.V.I.S." : heading.trim());
        body.put("content", content);
        if (date != null && !date.isBlank()) {
            body.put("date", date.trim());
        }
        body.put("tags", tags == null ? List.of() : tags);
        body.put("source", source == null || source.isBlank() ? "jarvis" : source.trim());

        JsonNode json = postWorker("/obsidian/daily/append", body);
        return parseWriteResult(json);
    }

    private ObsidianWriteResult parseWriteResult(JsonNode json) {
        return new ObsidianWriteResult(
                json.path("ok").asBoolean(false),
                json.path("action").asText(""),
                json.path("relative_path").asText(""),
                json.path("full_path").asText(""),
                json.path("bytes_written").asInt(0),
                json.path("created").asBoolean(false),
                json.path("state").asText("IDLE")
        );
    }

    private static List<String> readStringList(JsonNode arrayNode) {
        if (!arrayNode.isArray()) {
            return List.of();
        }
        List<String> items = new ArrayList<>();
        for (JsonNode n : arrayNode) {
            String text = n.asText("").trim();
            if (!text.isEmpty()) {
                items.add(text);
            }
        }
        return List.copyOf(items);
    }

    private JsonNode getWorker(String uriPath) {
        String apiKey = securityProperties.getWorkerApiKey();
        if (apiKey == null || apiKey.isBlank()) {
            throw new WorkerOperationException(503, "WORKER_API_KEY nao configurada");
        }
        try {
            String raw = restClient.get()
                    .uri(uriPath)
                    .header("X-API-Key", apiKey)
                    .retrieve()
                    .body(String.class);
            if (raw == null || raw.isBlank()) {
                throw new WorkerOperationException(502, "Resposta vazia do worker local");
            }
            return objectMapper.readTree(raw);
        } catch (RestClientResponseException ex) {
            int status = ex.getStatusCode().value();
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

    private JsonNode postWorker(String uriPath, Map<String, Object> payload) {
        String apiKey = securityProperties.getWorkerApiKey();
        if (apiKey == null || apiKey.isBlank()) {
            throw new WorkerOperationException(503, "WORKER_API_KEY nao configurada");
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
            case 409 -> "Nota ja existe no vault Obsidian (mode=create_only)";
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
