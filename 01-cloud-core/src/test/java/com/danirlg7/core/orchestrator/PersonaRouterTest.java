package com.danirlg7.core.orchestrator;

import com.danirlg7.core.finops.Persona;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PersonaRouterTest {

    private final PersonaRouter router = new PersonaRouter(Path.of("..", "prompts"));

    @Test
    void loadsRealPersonaPromptsCaseInsensitively() throws IOException {
        assertThat(router.parsePersona(" jarvis ")).isEqualTo(Persona.JARVIS);

        String jarvis = router.systemPrompt("jarvis");
        String ultron = router.systemPrompt("ULTRON");
        String visao = router.systemPrompt("Visao");

        assertThat(jarvis).contains("J.A.R.V.I.S.").contains("OPCAO A");
        assertThat(ultron).contains("U.L.T.R.O.N.").contains("OPCAO B");
        assertThat(visao).contains("V.I.S.A.O.").contains("2 caminhos");
    }

    @Test
    void rejectsInvalidPersonaAndPathTraversalAttempts() {
        String[] invalidInputs = {"", "  ", null, "THOR", "../../.env", "../CONTEXTO_PROJETO", "jarvis.md"};
        for (String invalid : invalidInputs) {
            assertThatThrownBy(() -> router.systemPrompt(invalid))
                    .isInstanceOf(IllegalArgumentException.class);
        }
    }
}
