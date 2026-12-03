package com.danirlg7.core.orchestrator;

import com.danirlg7.core.finops.Persona;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;

@Service
public class PersonaRouter {

    private final Path dir;

    @Autowired
    public PersonaRouter(@Value("${app.prompts.dir:/app/prompts}") String promptsDir) {
        this(Path.of(promptsDir));
    }

    public PersonaRouter(Path dir) {
        this.dir = dir.toAbsolutePath().normalize();
    }

    public Persona parsePersona(String persona) {
        if (persona == null || persona.isBlank()) {
            throw new IllegalArgumentException("Persona obrigatoria (JARVIS, ULTRON ou VISAO)");
        }
        String normalized = persona.trim().toUpperCase(Locale.ROOT);
        try {
            return Persona.valueOf(normalized);
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Persona invalida: apenas JARVIS, ULTRON ou VISAO");
        }
    }

    public String systemPrompt(String persona) throws IOException {
        Persona parsed = parsePersona(persona);
        String filename = switch (parsed) {
            case JARVIS -> "jarvis.md";
            case ULTRON -> "ultron.md";
            case VISAO -> "visao.md";
        };
        Path resolved = dir.resolve(filename).normalize();
        if (!resolved.startsWith(dir)) {
            throw new IllegalArgumentException("Caminho de prompt invalido");
        }
        return Files.readString(resolved, StandardCharsets.UTF_8);
    }
}
