package com.danirlg7.core.watcher;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Valida ContentFingerprint contra o contrato compartilhado contracts/dedup_vectors.json (trava 11),
 * garantindo paridade exata com 03-local-worker/app/watcher/deterministic_parser.py.
 */
class ContentFingerprintContractTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private JsonNode loadVectors() throws Exception {
        Path parentRelative = Path.of("..", "contracts", "dedup_vectors.json").toAbsolutePath().normalize();
        Path localRelative = Path.of("contracts", "dedup_vectors.json").toAbsolutePath().normalize();
        Path path = Files.exists(parentRelative) ? parentRelative : localRelative;
        assertThat(Files.exists(path)).as("Arquivo de contrato deve existir: %s", path).isTrue();
        return MAPPER.readTree(Files.readString(path));
    }

    @Test
    void normalizeTextMatchesContract() throws Exception {
        JsonNode cases = loadVectors().get("normalize_text");
        assertThat(cases).isNotEmpty();
        for (JsonNode c : cases) {
            assertThat(ContentFingerprint.normalizeText(c.get("in").asText()))
                    .isEqualTo(c.get("out").asText());
        }
    }

    @Test
    void canonicalUrlMatchesContract() throws Exception {
        JsonNode cases = loadVectors().get("canonical_url");
        assertThat(cases).isNotEmpty();
        for (JsonNode c : cases) {
            assertThat(ContentFingerprint.canonicalUrl(c.get("in").asText()))
                    .isEqualTo(c.get("out").asText());
        }
    }

    @Test
    void sha256HexMatchesContract() throws Exception {
        JsonNode cases = loadVectors().get("sha256_hex");
        assertThat(cases).isNotEmpty();
        for (JsonNode c : cases) {
            assertThat(ContentFingerprint.sha256Hex(c.get("in").asText()))
                    .isEqualTo(c.get("out").asText());
        }
    }

    @Test
    void dedupKeyMatchesContract() throws Exception {
        JsonNode cases = loadVectors().get("dedup_key");
        assertThat(cases).isNotEmpty();
        for (JsonNode c : cases) {
            String text = c.get("text").isNull() ? null : c.get("text").asText();
            String url = c.get("url").isNull() ? null : c.get("url").asText();
            ContentFingerprint.DedupKey key = ContentFingerprint.dedupKey(text, url);
            assertThat(key.basis()).isEqualTo(c.get("basis").asText());
            assertThat(key.key()).isEqualTo(c.get("key").asText());
        }
    }
}
