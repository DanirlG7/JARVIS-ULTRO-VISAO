package com.danirlg7.core.persona;

import com.danirlg7.core.api.ResourceNotFoundException;
import com.danirlg7.core.orchestrator.UserOverride;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.Normalizer;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class UserPreferenceService {

    public static final Set<String> ALLOWED_SOURCES = Set.of("MANUAL", "LEARNED", "OVERRIDE", "INFERRED");
    private static final BigDecimal ZERO = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
    private static final BigDecimal ONE = BigDecimal.ONE.setScale(2, RoundingMode.HALF_UP);
    private static final BigDecimal REINFORCEMENT_STEP = new BigDecimal("0.05");

    private static final Pattern EXPLICIT_MEMORY_PATTERN = Pattern.compile(
            "(?i)(?:lembre(?:-se)?\\s+que|anote\\s+(?:minha\\s+)?preferencia|anote\\s+(?:minha\\s+)?preferência|minha\\s+preferencia\\s+[eé]|minha\\s+preferência\\s+[eé]|prefiro\\s+sempre|sempre\\s+que\\s+eu\\s+pedir)\\s+([^\\n.!?]{8,180})"
    );
    private static final Pattern CORRECTION_MEMORY_PATTERN = Pattern.compile(
            "(?i)(?:^|[.!;\\n]\\s*)(?:errado|est[aá]\\s+errado|voc[eê]\\s+errou|n[aã]o\\s+fa[cç]a\\s+(?:assim|isso)|da\\s+pr[oó]xima\\s+vez|na\\s+pr[oó]xima\\s+vez|a\\s+partir\\s+de\\s+agora|nunca\\s+mais\\s+(?:fa[cç]a|mande|use|responda)|pare\\s+de|evite\\s+sempre)[,:\\s]+([^\\n.!?]{10,200})"
    );
    private static final Pattern SECRET_LIKE_PATTERN = Pattern.compile(
            "(?i)(gsk_[A-Za-z0-9_\\-]+|sk-[A-Za-z0-9_\\-]+|ya29\\.[A-Za-z0-9_\\-.]+|AIza[A-Za-z0-9_\\-]+|bearer\\s+[A-Za-z0-9_\\-.]{12,}|(password|senha|secret|token|api[_-]?key)\\s*[:=]\\s*\\S+)"
    );

    public record SavePreferenceCommand(
            String prefKey,
            String category,
            String prefValue,
            String source,
            BigDecimal confidence,
            Boolean sensitive,
            Boolean active
    ) {
    }

    private final UserPreferenceRepository prefRepo;
    private final Clock clock;

    public UserPreferenceService(UserPreferenceRepository prefRepo, Clock clock) {
        this.prefRepo = prefRepo;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<UserPreference> listAll() {
        return prefRepo.findAllByOrderByActiveDescConfidenceDescUpdatedAtDesc();
    }

    @Transactional(readOnly = true)
    public List<UserPreference> listActive(boolean includeSensitive) {
        return prefRepo.findByActiveTrueOrderByConfidenceDescReinforcementCountDescUpdatedAtDesc()
                .stream()
                .filter(pref -> includeSensitive || !pref.isSensitive())
                .toList();
    }

    @Transactional
    public UserPreference upsert(SavePreferenceCommand cmd) {
        if (cmd == null) {
            throw new IllegalArgumentException("Comando de preferencia obrigatorio");
        }
        String key = normalizeKey(cmd.prefKey());
        String category = normalizeCategory(cmd.category());
        String value = normalizeValue(cmd.prefValue());
        String source = normalizeSource(cmd.source(), "MANUAL");
        BigDecimal requestedConfidence = normalizeConfidence(cmd.confidence(), defaultConfidenceFor(source));
        boolean sensitive = Boolean.TRUE.equals(cmd.sensitive());
        Instant now = clock.instant();

        Optional<UserPreference> existingOpt = prefRepo.findByPrefKey(key);
        if (existingOpt.isPresent()) {
            UserPreference existing = existingOpt.get();
            boolean sameValue = existing.getPrefValue().trim().equalsIgnoreCase(value);
            existing.setCategory(category);
            existing.setSource(source);
            existing.setSensitive(sensitive || (existing.isSensitive() && !"MANUAL".equals(source)));
            existing.setActive(cmd.active() != null ? cmd.active() : true);
            existing.setLastUsedAt(now);
            existing.setUpdatedAt(now);
            existing.setReinforcementCount(existing.getReinforcementCount() + 1);
            if (sameValue) {
                BigDecimal boosted = existing.getConfidence().add(REINFORCEMENT_STEP);
                existing.setConfidence(clampConfidence(boosted.max(requestedConfidence)));
            } else {
                existing.setPrefValue(value);
                existing.setConfidence(requestedConfidence);
            }
            return prefRepo.save(existing);
        }

        boolean active = cmd.active() == null || cmd.active();
        UserPreference created = new UserPreference(
                key,
                category,
                value,
                source,
                requestedConfidence,
                1,
                sensitive,
                active,
                now,
                now,
                now
        );
        return prefRepo.save(created);
    }

    @Transactional
    public UserPreference setActive(Long id, boolean active) {
        UserPreference existing = prefRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Preferencia nao encontrada"));
        existing.setActive(active);
        existing.setUpdatedAt(clock.instant());
        return prefRepo.save(existing);
    }

    @Transactional
    public void delete(Long id) {
        UserPreference existing = prefRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Preferencia nao encontrada"));
        prefRepo.delete(existing);
    }

    @Transactional
    public void recordFromOverride(UserOverride override) {
        if (override == null || override.getTopic() == null || override.getTopic().isBlank()
                || override.getUserChoice() == null || override.getUserChoice().isBlank()) {
            return;
        }
        String key = normalizeKey("override_" + override.getTopic());
        String choice = override.getUserChoice().trim();
        String value = override.isFailedLater()
                ? override.getTopic().trim() + ": escolha anterior '" + truncate(choice, 120) + "' falhou depois"
                : override.getTopic().trim() + ": prefere '" + truncate(choice, 160) + "'";
        BigDecimal confidence = override.isFailedLater()
                ? new BigDecimal("0.30")
                : new BigDecimal("0.90");
        upsert(new SavePreferenceCommand(
                key,
                "DECISAO",
                value,
                "OVERRIDE",
                confidence,
                false,
                !override.isFailedLater()
        ));
    }

    @Transactional
    public Optional<UserPreference> learnFromUserMessage(String userMessage, boolean sensitive) {
        if (userMessage == null || userMessage.isBlank()) {
            return Optional.empty();
        }
        String normalized = PersonaContextBuilder.stripPassiveBlocksAndControlTags(userMessage);
        if (normalized.isBlank() || SECRET_LIKE_PATTERN.matcher(normalized).find()) {
            return Optional.empty();
        }
        String lower = normalized.toLowerCase(Locale.ROOT);
        if (lower.contains("responda sempre curto")
                || lower.contains("seja direto")
                || lower.contains("respostas curtas")
                || lower.contains("sem enrolacao")
                || lower.contains("sem enrolação")) {
            return Optional.of(upsert(new SavePreferenceCommand(
                    "estilo_comunicacao",
                    "ESTILO",
                    "Prefere respostas diretas, curtas e praticas, sem enrolacao",
                    "LEARNED",
                    new BigDecimal("0.85"),
                    sensitive,
                    true
            )));
        }
        if (lower.contains("passo a passo completo")
                || lower.contains("explicacao detalhada")
                || lower.contains("explicação detalhada")) {
            return Optional.of(upsert(new SavePreferenceCommand(
                    "estilo_comunicacao",
                    "ESTILO",
                    "Prefere explicacoes detalhadas com passo a passo",
                    "LEARNED",
                    new BigDecimal("0.85"),
                    sensitive,
                    true
            )));
        }
        Matcher matcher = EXPLICIT_MEMORY_PATTERN.matcher(normalized);
        if (matcher.find()) {
            String snippet = matcher.group(1).trim();
            if (!snippet.isEmpty() && !snippet.contains("?") && !SECRET_LIKE_PATTERN.matcher(snippet).find()) {
                String key = normalizeKey("pref_" + truncate(snippet, 42));
                return Optional.of(upsert(new SavePreferenceCommand(
                        key,
                        "OPERACIONAL",
                        truncate(snippet, 300),
                        "INFERRED",
                        new BigDecimal("0.75"),
                        sensitive,
                        true
                )));
            }
        }
        if (!normalized.endsWith("?")) {
            Matcher correctionMatcher = CORRECTION_MEMORY_PATTERN.matcher(normalized);
            if (correctionMatcher.find()) {
                String snippet = correctionMatcher.group(1).trim();
                if (snippet.length() >= 10 && !snippet.contains("?") && !SECRET_LIKE_PATTERN.matcher(snippet).find()) {
                    String key = normalizeKey("licao_" + truncate(snippet, 42));
                    return Optional.of(upsert(new SavePreferenceCommand(
                            key,
                            "OPERACIONAL",
                            "Licao aprendida: " + truncate(snippet, 280),
                            "INFERRED",
                            new BigDecimal("0.60"),
                            sensitive,
                            true
                    )));
                }
            }
        }
        return Optional.empty();
    }

    public static String normalizeKey(String rawKey) {
        if (rawKey == null || rawKey.isBlank()) {
            throw new IllegalArgumentException("prefKey obrigatoria");
        }
        String ascii = Normalizer.normalize(rawKey.trim(), Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9_.-]+", "_")
                .replaceAll("^_+|_+$", "");
        if (ascii.length() < 2) {
            throw new IllegalArgumentException("prefKey invalida");
        }
        return ascii.length() > 80 ? ascii.substring(0, 80) : ascii;
    }

    private static String normalizeCategory(String rawCategory) {
        if (rawCategory == null || rawCategory.isBlank()) {
            return "GERAL";
        }
        String ascii = Normalizer.normalize(rawCategory.trim(), Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .toUpperCase(Locale.ROOT)
                .replaceAll("[^A-Z0-9_-]+", "_");
        if (ascii.isBlank()) {
            return "GERAL";
        }
        return ascii.length() > 40 ? ascii.substring(0, 40) : ascii;
    }

    private static String normalizeValue(String rawValue) {
        if (rawValue == null || rawValue.isBlank()) {
            throw new IllegalArgumentException("prefValue obrigatorio");
        }
        String cleaned = rawValue.replaceAll("[\\r\\n\\t]+", " ").trim();
        if (SECRET_LIKE_PATTERN.matcher(cleaned).find()) {
            throw new IllegalArgumentException("Preferencia nao pode armazenar segredos ou tokens");
        }
        return truncate(cleaned, 1200);
    }

    private static String normalizeSource(String rawSource, String fallback) {
        if (rawSource == null || rawSource.isBlank()) {
            return fallback;
        }
        String upper = rawSource.trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_SOURCES.contains(upper)) {
            throw new IllegalArgumentException("source invalida; use MANUAL, LEARNED, OVERRIDE ou INFERRED");
        }
        return upper;
    }

    private static BigDecimal defaultConfidenceFor(String source) {
        return switch (source) {
            case "MANUAL" -> new BigDecimal("0.90");
            case "OVERRIDE" -> new BigDecimal("0.90");
            case "INFERRED" -> new BigDecimal("0.75");
            default -> new BigDecimal("0.80");
        };
    }

    private static BigDecimal normalizeConfidence(BigDecimal requested, BigDecimal fallback) {
        BigDecimal value = requested != null ? requested : fallback;
        return clampConfidence(value);
    }

    private static BigDecimal clampConfidence(BigDecimal value) {
        BigDecimal scaled = value.setScale(2, RoundingMode.HALF_UP);
        if (scaled.compareTo(ZERO) < 0) {
            return ZERO;
        }
        if (scaled.compareTo(ONE) > 0) {
            return ONE;
        }
        return scaled;
    }

    private static String truncate(String value, int maxLen) {
        return value.length() <= maxLen ? value : value.substring(0, maxLen).trim();
    }
}
