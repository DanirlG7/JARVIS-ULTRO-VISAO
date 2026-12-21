package com.danirlg7.core.rag;

import com.danirlg7.core.ai.AiEmbeddingResult;
import com.danirlg7.core.ai.AiProviderException;
import com.danirlg7.core.ai.LocalWorkerOllamaClient;
import com.danirlg7.core.finops.SensitiveDataLocalRequiredException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import javax.sql.DataSource;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Connection;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.stream.Stream;

/**
 * Servico RAG para V.I.S.A.O. e chat: indexa 04-knowledge-base/ usando embeddings nomic-embed-text
 * e executa busca por similaridade de cosseno (pgvector HNSW em PostgreSQL, fallback JSON+cosseno em H2/test).
 */
@Service
public class KnowledgeRagService {

    private static final Logger log = LoggerFactory.getLogger(KnowledgeRagService.class);
    private static final Set<String> INDEXABLE_EXTENSIONS = Set.of(
            ".md", ".markdown", ".txt", ".yml", ".yaml", ".json", ".csv", ".py", ".java"
    );
    private static final Set<String> IGNORED_DIR_NAMES = Set.of(
            ".obsidian", ".trash", ".smart-env", ".copilot", ".claudian", ".opencode",
            ".git", "node_modules", ".venv", "target", "__pycache__", "99-anexos"
    );
    private static final long MAX_FILE_BYTES = 512 * 1024;
    private static final int EXPECTED_VECTOR_DIM = 768;

    public record RagStatusSnapshot(
            String baseDir,
            boolean dirExists,
            boolean postgresVectorEnabled,
            long totalChunks,
            long distinctFiles,
            List<String> pillars
    ) {
    }

    public record RagChunkMatch(
            Long id,
            String pillar,
            String filePath,
            int chunkIndex,
            String contentChunk,
            double similarity
    ) {
    }

    public record RagSearchResponse(
            String query,
            boolean vectorUsed,
            List<RagChunkMatch> matches
    ) {
    }

    public record RagIndexResult(
            int scannedFiles,
            int indexedChunks,
            int skippedUnchangedChunks,
            int failedChunks,
            String mode
    ) {
    }

    public record UpsertChunkInput(
            String pillar,
            String filePath,
            int chunkIndex,
            String contentChunk,
            String contentHash,
            List<Double> embedding
    ) {
    }

    public record ActiveFileChunkCount(
            String filePath,
            int chunkCount
    ) {
    }

    public record SyncResult(
            int deletedCount
    ) {
    }

    private final JdbcTemplate jdbcTemplate;
    private final RagProperties ragProperties;
    private final LocalWorkerOllamaClient ollamaClient;
    private final ObjectMapper objectMapper;
    private final boolean postgresBackend;
    private final AtomicBoolean schemaInitialized = new AtomicBoolean(false);

    @Autowired
    public KnowledgeRagService(
            JdbcTemplate jdbcTemplate,
            RagProperties ragProperties,
            LocalWorkerOllamaClient ollamaClient,
            ObjectMapper objectMapper
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.ragProperties = ragProperties;
        this.ollamaClient = ollamaClient;
        this.objectMapper = objectMapper;
        this.postgresBackend = detectPostgres(jdbcTemplate);
        ensureSchemaIfH2();
    }

    public RagStatusSnapshot status() {
        ensureSchemaIfH2();
        Long totalChunks = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM knowledge_embeddings", Long.class);
        Long distinctFiles = jdbcTemplate.queryForObject(
                "SELECT COUNT(DISTINCT file_path) FROM knowledge_embeddings",
                Long.class
        );
        List<String> pillars = jdbcTemplate.queryForList(
                "SELECT DISTINCT pillar FROM knowledge_embeddings ORDER BY pillar ASC",
                String.class
        );
        Path dir = resolveBaseDir();
        boolean exists = Files.isDirectory(dir);
        return new RagStatusSnapshot(
                dir.toString(),
                exists,
                postgresBackend,
                totalChunks == null ? 0L : totalChunks,
                distinctFiles == null ? 0L : distinctFiles,
                pillars == null ? List.of() : List.copyOf(pillars)
        );
    }

    public RagIndexResult reindexKnowledgeBase(boolean failIfWorkerOffline) {
        ensureSchemaIfH2();
        Path baseDir = resolveBaseDir();
        if (!Files.isDirectory(baseDir)) {
            return new RagIndexResult(0, 0, 0, 0, "DIRECTORY_MISSING");
        }
        List<Path> files = collectIndexableFiles(baseDir);
        int indexed = 0;
        int skipped = 0;
        int failed = 0;
        List<ActiveFileChunkCount> activeFiles = new ArrayList<>();

        for (Path file : files) {
            Path relPath = baseDir.relativize(file);
            String normalizedRel = relPath.toString().replace('\\', '/');
            String pillar = derivePillar(relPath);
            String rawText;
            try {
                rawText = Files.readString(file, StandardCharsets.UTF_8);
            } catch (IOException ex) {
                log.warn("Falha ao ler arquivo da knowledge-base {}: {}", normalizedRel, ex.getMessage());
                failed++;
                continue;
            }
            List<String> chunks = chunkText(rawText, ragProperties.getChunkSize(), ragProperties.getChunkOverlap());
            if (chunks.isEmpty()) {
                deleteChunksFromIndex(normalizedRel, 0);
                continue;
            }
            activeFiles.add(new ActiveFileChunkCount(normalizedRel, chunks.size()));
            int fileFailed = 0;
            for (int idx = 0; idx < chunks.size(); idx++) {
                String chunk = chunks.get(idx);
                String hash = sha256Hex(chunk);
                Optional<String> existingHash = findExistingHash(normalizedRel, idx);
                if (existingHash.isPresent() && existingHash.get().equals(hash)) {
                    skipped++;
                    continue;
                }
                List<Double> vector = null;
                if (ollamaClient != null) {
                    try {
                        AiEmbeddingResult embed = ollamaClient.embed(chunk);
                        if (embed != null && embed.embedding() != null && embed.embedding().size() == EXPECTED_VECTOR_DIM) {
                            vector = embed.embedding();
                        }
                    } catch (AiProviderException ex) {
                        if (failIfWorkerOffline) {
                            throw new SensitiveDataLocalRequiredException(
                                    "Worker Ollama indisponivel para gerar embeddings nomic-embed-text: " + ex.getMessage()
                            );
                        }
                    }
                } else if (failIfWorkerOffline) {
                    throw new SensitiveDataLocalRequiredException("Cliente Ollama local nao configurado");
                }
                if (vector == null) {
                    failed++;
                    fileFailed++;
                    continue;
                }
                upsertChunk(new UpsertChunkInput(pillar, normalizedRel, idx, chunk, hash, vector));
                indexed++;
            }
            if (fileFailed == 0) {
                deleteChunksFromIndex(normalizedRel, chunks.size());
            }
        }
        if (failed == 0) {
            syncPrefixAndPruneOrphans("", activeFiles);
        }
        return new RagIndexResult(files.size(), indexed, skipped, failed, postgresBackend ? "PGVECTOR" : "H2_FALLBACK");
    }

    public Map<String, Map<Integer, String>> getExistingHashesForPrefix(String prefix) {
        ensureSchemaIfH2();
        String cleanPrefix = prefix == null ? "" : prefix.replace('\\', '/').trim();
        List<Map<String, Object>> rows;
        if (cleanPrefix.isEmpty()) {
            rows = jdbcTemplate.queryForList(
                    "SELECT file_path, chunk_index, content_hash FROM knowledge_embeddings WHERE pillar NOT LIKE 'obsidian:%' AND content_hash IS NOT NULL"
            );
        } else {
            rows = jdbcTemplate.queryForList(
                    "SELECT file_path, chunk_index, content_hash FROM knowledge_embeddings WHERE file_path LIKE ? AND content_hash IS NOT NULL",
                    cleanPrefix + "%"
            );
        }
        Map<String, Map<Integer, String>> result = new java.util.LinkedHashMap<>();
        for (Map<String, Object> row : rows) {
            String fp = String.valueOf(row.get("file_path"));
            Object idxObj = row.get("chunk_index");
            Object hashObj = row.get("content_hash");
            if (fp.isBlank() || idxObj == null || hashObj == null) {
                continue;
            }
            int idx = ((Number) idxObj).intValue();
            result.computeIfAbsent(fp, k -> new java.util.LinkedHashMap<>()).put(idx, String.valueOf(hashObj));
        }
        return result;
    }

    public SyncResult syncPrefixAndPruneOrphans(String prefix, List<ActiveFileChunkCount> activeFiles) {
        ensureSchemaIfH2();
        String cleanPrefix = prefix == null ? "" : prefix.replace('\\', '/').trim();
        Map<String, Integer> activeMap = new java.util.LinkedHashMap<>();
        if (activeFiles != null) {
            for (ActiveFileChunkCount item : activeFiles) {
                if (item != null && item.filePath() != null && !item.filePath().isBlank()) {
                    activeMap.put(item.filePath().replace('\\', '/').trim(), Math.max(0, item.chunkCount()));
                }
            }
        }

        List<String> existingFiles;
        if (cleanPrefix.isEmpty()) {
            existingFiles = jdbcTemplate.queryForList(
                    "SELECT DISTINCT file_path FROM knowledge_embeddings WHERE pillar NOT LIKE 'obsidian:%'",
                    String.class
            );
        } else {
            existingFiles = jdbcTemplate.queryForList(
                    "SELECT DISTINCT file_path FROM knowledge_embeddings WHERE file_path LIKE ?",
                    String.class,
                    cleanPrefix + "%"
            );
        }

        int deleted = 0;
        for (String existingPath : existingFiles) {
            Integer activeChunks = activeMap.get(existingPath);
            if (activeChunks == null) {
                deleted += jdbcTemplate.update("DELETE FROM knowledge_embeddings WHERE file_path = ?", existingPath);
            } else {
                deleted += jdbcTemplate.update(
                        "DELETE FROM knowledge_embeddings WHERE file_path = ? AND chunk_index >= ?",
                        existingPath,
                        activeChunks
                );
            }
        }
        return new SyncResult(deleted);
    }

    private void deleteChunksFromIndex(String filePath, int minChunkIndexExclusive) {
        if (filePath == null || filePath.isBlank()) {
            return;
        }
        jdbcTemplate.update(
                "DELETE FROM knowledge_embeddings WHERE file_path = ? AND chunk_index >= ?",
                filePath,
                Math.max(0, minChunkIndexExclusive)
        );
    }

    public int upsertBatch(List<UpsertChunkInput> items) {
        ensureSchemaIfH2();
        if (items == null || items.isEmpty()) {
            return 0;
        }
        int count = 0;
        for (UpsertChunkInput item : items) {
            if (item == null || item.filePath() == null || item.filePath().isBlank()
                    || item.contentChunk() == null || item.contentChunk().isBlank()) {
                continue;
            }
            upsertChunk(item);
            count++;
        }
        return count;
    }

    public void upsertChunk(UpsertChunkInput input) {
        ensureSchemaIfH2();
        String pillar = sanitizePillar(input.pillar());
        String filePath = input.filePath().replace('\\', '/').trim();
        int chunkIndex = Math.max(0, input.chunkIndex());
        String contentChunk = input.contentChunk().trim();
        String contentHash = (input.contentHash() != null && !input.contentHash().isBlank())
                ? input.contentHash().trim()
                : sha256Hex(contentChunk);
        String vectorLiteral = formatVector(input.embedding());

        if (postgresBackend) {
            String sql = """
                    INSERT INTO knowledge_embeddings (
                        pillar, file_path, content_chunk, embedding, chunk_index, content_hash, created_at
                    ) VALUES (?, ?, ?, ?::vector, ?, ?, now())
                    ON CONFLICT (file_path, chunk_index) DO UPDATE
                    SET pillar = EXCLUDED.pillar,
                        content_chunk = EXCLUDED.content_chunk,
                        embedding = COALESCE(EXCLUDED.embedding, knowledge_embeddings.embedding),
                        content_hash = EXCLUDED.content_hash
                    """;
            jdbcTemplate.update(sql, pillar, filePath, contentChunk, vectorLiteral, chunkIndex, contentHash);
        } else {
            String existingSql = "SELECT id FROM knowledge_embeddings WHERE file_path = ? AND chunk_index = ?";
            List<Long> ids = jdbcTemplate.query(
                    existingSql,
                    (rs, rowNum) -> rs.getLong(1),
                    filePath,
                    chunkIndex
            );
            String jsonVec = vectorToJson(input.embedding());
            if (ids.isEmpty()) {
                jdbcTemplate.update(
                        """
                        INSERT INTO knowledge_embeddings (
                            pillar, file_path, content_chunk, embedding, chunk_index, content_hash, created_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?)
                        """,
                        pillar,
                        filePath,
                        contentChunk,
                        jsonVec,
                        chunkIndex,
                        contentHash,
                        java.sql.Timestamp.from(Instant.now())
                );
            } else {
                jdbcTemplate.update(
                        """
                        UPDATE knowledge_embeddings
                           SET pillar = ?,
                               content_chunk = ?,
                               embedding = COALESCE(?, embedding),
                               content_hash = ?
                         WHERE id = ?
                        """,
                        pillar,
                        contentChunk,
                        jsonVec,
                        contentHash,
                        ids.getFirst()
                );
            }
        }
    }

    public RagSearchResponse search(String query, Integer requestedTopK, boolean strictVector) {
        ensureSchemaIfH2();
        if (query == null || query.isBlank()) {
            return new RagSearchResponse("", false, List.of());
        }
        String trimmedQuery = query.trim();
        int topK = requestedTopK == null
                ? Math.max(1, ragProperties.getTopK())
                : Math.max(1, Math.min(12, requestedTopK));

        List<Double> queryVector = null;
        if (ollamaClient != null) {
            try {
                AiEmbeddingResult embed = ollamaClient.embed(trimmedQuery);
                if (embed.embedding() != null && embed.embedding().size() == EXPECTED_VECTOR_DIM) {
                    queryVector = embed.embedding();
                }
            } catch (AiProviderException ex) {
                if (strictVector) {
                    throw new SensitiveDataLocalRequiredException(
                            "Worker Ollama indisponivel para busca vetorial RAG: " + ex.getMessage()
                    );
                }
                log.debug("Embedding RAG indisponivel; usando fallback lexical: {}", ex.getMessage());
            }
        } else if (strictVector) {
            throw new SensitiveDataLocalRequiredException("Cliente Ollama local nao configurado");
        }

        if (queryVector != null) {
            List<RagChunkMatch> vectorMatches = postgresBackend
                    ? searchPostgresVector(queryVector, topK)
                    : searchH2Vector(queryVector, topK);
            if (!vectorMatches.isEmpty()) {
                return new RagSearchResponse(trimmedQuery, true, vectorMatches);
            }
        }

        List<RagChunkMatch> lexical = searchLexicalFallback(trimmedQuery, topK);
        return new RagSearchResponse(trimmedQuery, false, lexical);
    }

    private List<RagChunkMatch> searchPostgresVector(List<Double> queryVector, int topK) {
        String vectorLiteral = formatVector(queryVector);
        String sql = """
                SELECT id, pillar, file_path, chunk_index, content_chunk,
                       1 - (embedding <=> ?::vector) AS similarity
                  FROM knowledge_embeddings
                 WHERE embedding IS NOT NULL
                 ORDER BY embedding <=> ?::vector ASC
                 LIMIT ?
                """;
        List<RagChunkMatch> raw = jdbcTemplate.query(
                sql,
                (rs, rowNum) -> new RagChunkMatch(
                        rs.getLong("id"),
                        rs.getString("pillar"),
                        rs.getString("file_path"),
                        rs.getInt("chunk_index"),
                        rs.getString("content_chunk"),
                        rs.getDouble("similarity")
                ),
                vectorLiteral,
                vectorLiteral,
                topK
        );
        return raw.stream()
                .filter(m -> m.similarity() >= ragProperties.getMinSimilarity())
                .toList();
    }

    private List<RagChunkMatch> searchH2Vector(List<Double> queryVector, int topK) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT id, pillar, file_path, chunk_index, content_chunk, embedding FROM knowledge_embeddings WHERE embedding IS NOT NULL"
        );
        List<RagChunkMatch> scored = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            List<Double> vec = parseJsonVector(row.get("embedding"));
            if (vec == null || vec.size() != queryVector.size()) {
                continue;
            }
            double sim = cosineSimilarity(queryVector, vec);
            if (sim >= ragProperties.getMinSimilarity()) {
                scored.add(new RagChunkMatch(
                        ((Number) row.get("id")).longValue(),
                        String.valueOf(row.get("pillar")),
                        String.valueOf(row.get("file_path")),
                        ((Number) row.get("chunk_index")).intValue(),
                        String.valueOf(row.get("content_chunk")),
                        sim
                ));
            }
        }
        return scored.stream()
                .sorted(Comparator.comparingDouble(RagChunkMatch::similarity).reversed())
                .limit(topK)
                .toList();
    }

    private List<RagChunkMatch> searchLexicalFallback(String query, int topK) {
        List<String> terms = Stream.of(query.toLowerCase(Locale.ROOT).split("[^a-z0-9\\u00c0-\\u024f]+"))
                .filter(t -> t.length() >= 3)
                .distinct()
                .limit(8)
                .toList();
        if (terms.isEmpty()) {
            return List.of();
        }
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT id, pillar, file_path, chunk_index, content_chunk FROM knowledge_embeddings"
        );
        List<RagChunkMatch> scored = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            String chunk = String.valueOf(row.get("content_chunk"));
            String lowerChunk = (chunk + " " + row.get("file_path")).toLowerCase(Locale.ROOT);
            long hits = terms.stream().filter(lowerChunk::contains).count();
            if (hits == 0) {
                continue;
            }
            double pseudoSim = Math.min(0.95, 0.35 + ((double) hits / terms.size()) * 0.60);
            scored.add(new RagChunkMatch(
                    ((Number) row.get("id")).longValue(),
                    String.valueOf(row.get("pillar")),
                    String.valueOf(row.get("file_path")),
                    ((Number) row.get("chunk_index")).intValue(),
                    chunk,
                    pseudoSim
            ));
        }
        return scored.stream()
                .sorted(Comparator.comparingDouble(RagChunkMatch::similarity).reversed())
                .limit(topK)
                .toList();
    }

    private Optional<String> findExistingHash(String filePath, int chunkIndex) {
        List<String> hashes = jdbcTemplate.query(
                "SELECT content_hash FROM knowledge_embeddings WHERE file_path = ? AND chunk_index = ?",
                (rs, rowNum) -> rs.getString(1),
                filePath,
                chunkIndex
        );
        if (hashes.isEmpty() || hashes.getFirst() == null || hashes.getFirst().isBlank()) {
            return Optional.empty();
        }
        return Optional.of(hashes.getFirst());
    }

    private Path resolveBaseDir() {
        String configured = ragProperties.getDir();
        Path candidate = (configured == null || configured.isBlank())
                ? Path.of("/app/knowledge-base")
                : Path.of(configured.trim());
        if (!Files.isDirectory(candidate)) {
            Path localFallback = Path.of("04-knowledge-base");
            if (Files.isDirectory(localFallback)) {
                return localFallback.toAbsolutePath().normalize();
            }
            Path parentFallback = Path.of("..", "04-knowledge-base");
            if (Files.isDirectory(parentFallback)) {
                return parentFallback.toAbsolutePath().normalize();
            }
        }
        return candidate.toAbsolutePath().normalize();
    }

    private static List<Path> collectIndexableFiles(Path baseDir) {
        try (Stream<Path> walk = Files.walk(baseDir)) {
            Path normalizedRoot = baseDir.toRealPath();
            return walk.filter(Files::isRegularFile)
                    .filter(p -> {
                        try {
                            Path real = p.toRealPath();
                            if (!real.startsWith(normalizedRoot)) {
                                return false;
                            }
                            Path rel = normalizedRoot.relativize(real);
                            for (Path part : rel) {
                                if (IGNORED_DIR_NAMES.contains(part.toString().toLowerCase(Locale.ROOT))) {
                                    return false;
                                }
                            }
                            if (Files.size(real) > MAX_FILE_BYTES) {
                                return false;
                            }
                            String name = real.getFileName().toString().toLowerCase(Locale.ROOT);
                            if (name.startsWith(".env") || name.endsWith(".key") || name.endsWith(".pem")) {
                                return false;
                            }
                            int dot = name.lastIndexOf('.');
                            String ext = dot >= 0 ? name.substring(dot) : "";
                            return INDEXABLE_EXTENSIONS.contains(ext);
                        } catch (IOException ex) {
                            return false;
                        }
                    })
                    .sorted()
                    .toList();
        } catch (IOException ex) {
            return List.of();
        }
    }

    public static List<String> chunkText(String rawText, int chunkSize, int chunkOverlap) {
        if (rawText == null || rawText.isBlank()) {
            return List.of();
        }
        String normalized = rawText.replace("\r\n", "\n").trim();
        int size = Math.max(200, chunkSize);
        int overlap = Math.max(0, Math.min(size / 2, chunkOverlap));
        if (normalized.length() <= size) {
            return List.of(normalized);
        }
        List<String> chunks = new ArrayList<>();
        int start = 0;
        while (start < normalized.length()) {
            int end = Math.min(normalized.length(), start + size);
            String chunk = normalized.substring(start, end).trim();
            if (!chunk.isEmpty()) {
                chunks.add(chunk);
            }
            if (end >= normalized.length()) {
                break;
            }
            start = Math.max(start + 1, end - overlap);
        }
        return chunks;
    }

    private static String derivePillar(Path relPath) {
        if (relPath.getNameCount() > 1) {
            return sanitizePillar(relPath.getName(0).toString());
        }
        return "GERAL";
    }

    private static String sanitizePillar(String raw) {
        if (raw == null || raw.isBlank()) {
            return "GERAL";
        }
        String upper = raw.trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9_-]+", "_");
        if (upper.isBlank()) {
            return "GERAL";
        }
        return upper.length() > 60 ? upper.substring(0, 60) : upper;
    }

    private static String formatVector(List<Double> vector) {
        if (vector == null || vector.isEmpty()) {
            return null;
        }
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < vector.size(); i++) {
            if (i > 0) {
                sb.append(',');
            }
            double val = vector.get(i) == null ? 0.0 : vector.get(i);
            sb.append(val);
        }
        sb.append(']');
        return sb.toString();
    }

    private String vectorToJson(List<Double> vector) {
        if (vector == null || vector.isEmpty()) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(vector);
        } catch (Exception ex) {
            return null;
        }
    }

    private List<Double> parseJsonVector(Object raw) {
        if (raw == null) {
            return null;
        }
        try {
            return objectMapper.readValue(raw.toString(), new TypeReference<List<Double>>() {
            });
        } catch (Exception ex) {
            return null;
        }
    }

    private static double cosineSimilarity(List<Double> a, List<Double> b) {
        double dot = 0.0;
        double normA = 0.0;
        double normB = 0.0;
        for (int i = 0; i < a.size(); i++) {
            double va = a.get(i);
            double vb = b.get(i);
            dot += va * vb;
            normA += va * va;
            normB += vb * vb;
        }
        double denom = Math.sqrt(normA) * Math.sqrt(normB);
        return denom == 0.0 ? 0.0 : dot / denom;
    }

    private static String sha256Hex(String text) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(text.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 indisponivel", ex);
        }
    }

    private void ensureSchemaIfH2() {
        if (postgresBackend || !schemaInitialized.compareAndSet(false, true)) {
            return;
        }
        jdbcTemplate.execute("""
                CREATE TABLE IF NOT EXISTS knowledge_embeddings (
                    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                    pillar VARCHAR(60) NOT NULL,
                    file_path TEXT NOT NULL,
                    content_chunk TEXT NOT NULL,
                    embedding TEXT,
                    chunk_index INT NOT NULL DEFAULT 0,
                    content_hash VARCHAR(64),
                    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                )
                """);
        jdbcTemplate.execute(
                "CREATE UNIQUE INDEX IF NOT EXISTS idx_knowledge_path_chunk ON knowledge_embeddings (file_path, chunk_index)"
        );
    }

    private static boolean detectPostgres(JdbcTemplate jdbc) {
        DataSource ds = jdbc.getDataSource();
        if (ds == null) {
            return false;
        }
        try (Connection conn = ds.getConnection()) {
            String product = conn.getMetaData().getDatabaseProductName();
            return product != null && product.toLowerCase(Locale.ROOT).contains("postgres");
        } catch (SQLException ex) {
            return false;
        }
    }
}
