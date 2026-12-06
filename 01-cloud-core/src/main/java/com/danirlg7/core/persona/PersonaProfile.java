package com.danirlg7.core.persona;

import com.danirlg7.core.finops.Persona;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "persona_profiles")
public class PersonaProfile {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "slug", length = 32, nullable = false, unique = true)
    private String slug;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "persona_code", length = 20, nullable = false, unique = true)
    private Persona personaCode;

    @Column(name = "display_name", length = 80, nullable = false)
    private String displayName;

    @Column(name = "subtitle", length = 160, nullable = false)
    private String subtitle;

    @Column(name = "accent_theme", length = 32, nullable = false)
    private String accentTheme;

    @Column(name = "system_prompt", columnDefinition = "text", nullable = false)
    private String systemPrompt;

    @Column(name = "temperature", precision = 3, scale = 2, nullable = false)
    private BigDecimal temperature;

    @Column(name = "max_output_tokens", nullable = false)
    private Integer maxOutputTokens;

    @Column(name = "default_complexity", length = 20, nullable = false)
    private String defaultComplexity;

    @Column(name = "sensitive_by_default", nullable = false)
    private boolean sensitiveByDefault;

    @Column(name = "tone", length = 120, nullable = false)
    private String tone;

    @Column(name = "verbosity", length = 20, nullable = false)
    private String verbosity;

    @Column(name = "sarcasm_level", length = 20, nullable = false)
    private String sarcasmLevel;

    @Column(name = "addressing", length = 80, nullable = false)
    private String addressing;

    @Column(name = "user_context", columnDefinition = "text", nullable = false)
    private String userContext;

    @Column(name = "active", nullable = false)
    private boolean active = true;

    @JdbcTypeCode(SqlTypes.TIMESTAMP)
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected PersonaProfile() {
    }

    public PersonaProfile(
            String slug,
            Persona personaCode,
            String displayName,
            String subtitle,
            String accentTheme,
            String systemPrompt,
            BigDecimal temperature,
            Integer maxOutputTokens,
            String defaultComplexity,
            boolean sensitiveByDefault,
            String tone,
            String verbosity,
            String sarcasmLevel,
            String addressing,
            String userContext,
            boolean active,
            Instant updatedAt
    ) {
        this.slug = slug;
        this.personaCode = personaCode;
        this.displayName = displayName;
        this.subtitle = subtitle;
        this.accentTheme = accentTheme;
        this.systemPrompt = systemPrompt;
        this.temperature = temperature;
        this.maxOutputTokens = maxOutputTokens;
        this.defaultComplexity = defaultComplexity;
        this.sensitiveByDefault = sensitiveByDefault;
        this.tone = tone;
        this.verbosity = verbosity;
        this.sarcasmLevel = sarcasmLevel;
        this.addressing = addressing;
        this.userContext = userContext;
        this.active = active;
        this.updatedAt = updatedAt;
    }

    public Long getId() {
        return id;
    }

    public String getSlug() {
        return slug;
    }

    public Persona getPersonaCode() {
        return personaCode;
    }

    public String getDisplayName() {
        return displayName;
    }

    public void setDisplayName(String displayName) {
        this.displayName = displayName;
    }

    public String getSubtitle() {
        return subtitle;
    }

    public void setSubtitle(String subtitle) {
        this.subtitle = subtitle;
    }

    public String getAccentTheme() {
        return accentTheme;
    }

    public void setAccentTheme(String accentTheme) {
        this.accentTheme = accentTheme;
    }

    public String getSystemPrompt() {
        return systemPrompt;
    }

    public void setSystemPrompt(String systemPrompt) {
        this.systemPrompt = systemPrompt;
    }

    public BigDecimal getTemperature() {
        return temperature;
    }

    public void setTemperature(BigDecimal temperature) {
        this.temperature = temperature;
    }

    public Integer getMaxOutputTokens() {
        return maxOutputTokens;
    }

    public void setMaxOutputTokens(Integer maxOutputTokens) {
        this.maxOutputTokens = maxOutputTokens;
    }

    public String getDefaultComplexity() {
        return defaultComplexity;
    }

    public void setDefaultComplexity(String defaultComplexity) {
        this.defaultComplexity = defaultComplexity;
    }

    public boolean isSensitiveByDefault() {
        return sensitiveByDefault;
    }

    public void setSensitiveByDefault(boolean sensitiveByDefault) {
        this.sensitiveByDefault = sensitiveByDefault;
    }

    public String getTone() {
        return tone;
    }

    public void setTone(String tone) {
        this.tone = tone;
    }

    public String getVerbosity() {
        return verbosity;
    }

    public void setVerbosity(String verbosity) {
        this.verbosity = verbosity;
    }

    public String getSarcasmLevel() {
        return sarcasmLevel;
    }

    public void setSarcasmLevel(String sarcasmLevel) {
        this.sarcasmLevel = sarcasmLevel;
    }

    public String getAddressing() {
        return addressing;
    }

    public void setAddressing(String addressing) {
        this.addressing = addressing;
    }

    public String getUserContext() {
        return userContext;
    }

    public void setUserContext(String userContext) {
        this.userContext = userContext;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }
}
