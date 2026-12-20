package com.danirlg7.core.watcher;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Contrato deterministico de deduplicacao (trava 11).
 * Implementacao espelho de 03-local-worker/app/watcher/deterministic_parser.py,
 * validada contra contracts/dedup_vectors.json.
 */
public final class ContentFingerprint {

    public record DedupKey(String basis, String key) {
    }

    private static final Pattern WHITESPACE = Pattern.compile("[\\p{Z}\\s]+");

    private static final Set<String> TRACKING_PARAMS = Set.of(
            "fbclid", "gclid", "dclid", "msclkid", "yclid",
            "mc_cid", "mc_eid", "igshid", "si",
            "ref", "ref_src", "trk", "trackingid", "refid",
            "_hsenc", "_hsmi"
    );

    private ContentFingerprint() {
    }

    public static String normalizeText(String raw) {
        if (raw == null || raw.isEmpty()) {
            return "";
        }
        String nfkc = Normalizer.normalize(raw, Normalizer.Form.NFKC);
        String collapsed = WHITESPACE.matcher(nfkc).replaceAll(" ").trim();
        return collapsed.toLowerCase(Locale.ROOT);
    }

    public static String canonicalUrl(String rawUrl) {
        if (rawUrl == null) {
            return "";
        }
        String trimmed = rawUrl.trim();
        if (trimmed.isEmpty()) {
            return "";
        }
        URI uri;
        try {
            uri = URI.create(trimmed);
        } catch (IllegalArgumentException ex) {
            return trimmed;
        }
        String scheme = uri.getScheme();
        String host = uri.getHost();
        if (scheme == null || host == null || host.isBlank()) {
            return trimmed;
        }
        String lowerScheme = scheme.toLowerCase(Locale.ROOT);
        if (!"http".equals(lowerScheme) && !"https".equals(lowerScheme)) {
            return trimmed;
        }
        String lowerHost = host.toLowerCase(Locale.ROOT);
        int port = uri.getPort();
        boolean omitPort = port < 0
                || ("http".equals(lowerScheme) && port == 80)
                || ("https".equals(lowerScheme) && port == 443);

        String path = uri.getRawPath();
        if (path == null || path.isEmpty()) {
            path = "/";
        } else if (path.length() > 1 && path.endsWith("/")) {
            path = path.substring(0, path.length() - 1);
        }

        String filteredQuery = canonicalizeQuery(uri.getRawQuery());

        StringBuilder sb = new StringBuilder();
        sb.append(lowerScheme).append("://").append(lowerHost);
        if (!omitPort) {
            sb.append(':').append(port);
        }
        sb.append(path);
        if (!filteredQuery.isEmpty()) {
            sb.append('?').append(filteredQuery);
        }
        return sb.toString();
    }

    public static String sha256Hex(String input) {
        String safe = input != null ? input : "";
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(safe.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 indisponivel", ex);
        }
    }

    public static DedupKey dedupKey(String text, String url) {
        String cu = canonicalUrl(url);
        if (isHttpUrl(cu)) {
            String basis = "url:" + cu;
            return new DedupKey(basis, sha256Hex(basis));
        }
        String nt = normalizeText(text);
        if (!nt.isEmpty()) {
            String basis = "text:" + nt;
            return new DedupKey(basis, sha256Hex(basis));
        }
        return new DedupKey("", "");
    }

    private static boolean isHttpUrl(String value) {
        return value != null && (value.startsWith("http://") || value.startsWith("https://"));
    }

    private static String canonicalizeQuery(String rawQuery) {
        if (rawQuery == null || rawQuery.isEmpty()) {
            return "";
        }
        String[] parts = rawQuery.split("&");
        List<QueryParam> kept = new ArrayList<>();
        for (String part : parts) {
            if (part.isEmpty()) {
                continue;
            }
            int eq = part.indexOf('=');
            String rawKey = eq >= 0 ? part.substring(0, eq) : part;
            String rawValue = eq >= 0 ? part.substring(eq + 1) : null;
            String lowerKey = rawKey.toLowerCase(Locale.ROOT);
            if (lowerKey.startsWith("utm_") || TRACKING_PARAMS.contains(lowerKey)) {
                continue;
            }
            kept.add(new QueryParam(rawKey, rawValue));
        }
        if (kept.isEmpty()) {
            return "";
        }
        kept.sort(Comparator.comparing(QueryParam::key)
                .thenComparing(p -> p.value() != null ? p.value() : ""));
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < kept.size(); i++) {
            if (i > 0) {
                sb.append('&');
            }
            QueryParam p = kept.get(i);
            sb.append(p.key());
            if (p.value() != null) {
                sb.append('=').append(p.value());
            }
        }
        return sb.toString();
    }

    private record QueryParam(String key, String value) {
    }
}
