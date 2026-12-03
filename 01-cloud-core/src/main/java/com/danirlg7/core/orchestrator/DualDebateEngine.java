package com.danirlg7.core.orchestrator;

import com.danirlg7.core.ai.AiClient;
import org.springframework.stereotype.Service;

@Service
public class DualDebateEngine {
    public record DebateResult(String optionA, String optionB, String synthesis) {}

    /** 1 chamada: uso diario. A persona escolhida responde sozinha. */
    public String runQuick(String persona, String question, AiClient ai) {
        return ai.generate(persona, question);
    }

    /** 3 chamadas: somente quando o usuario abre a Arena de Debate. */
    public DebateResult runFullDebate(String idea, String pastOverrides, AiClient ai) {
        String a = ai.generate("JARVIS", "Opcao A (segura e pratica) para: " + idea);
        String b = ai.generate("ULTRON",
                "Ideia: " + idea + "\nPlano do Jarvis: " + a
                        + "\nDecisoes ignoradas no passado: " + pastOverrides
                        + "\nCritique falhas ocultas e proponha a Opcao B (enxuta e evolucionaria).");
        String s = ai.generate("VISAO",
                "Resuma A e B em 2 caminhos objetivos de ate 3 linhas cada. A=" + a + " | B=" + b);
        return new DebateResult(a, b, s);
    }
}
