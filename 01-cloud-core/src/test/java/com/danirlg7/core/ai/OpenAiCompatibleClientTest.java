package com.danirlg7.core.ai;

import com.danirlg7.core.finops.MutableClock;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.orchestrator.PersonaRouter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.ClientHttpRequestFactory;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class OpenAiCompatibleClientTest {

    private static final String TEST_GROQ_KEY = "gsk_test_0123456789abcdef0123456789";

    private AiProperties properties;
    private PersonaRouter personaRouter;
    private MutableClock clock;
    private MockRestServiceServer server;
    private OpenAiCompatibleClient client;

    @BeforeEach
    void setUp() {
        properties = new AiProperties();
        properties.setGroqApiKey(TEST_GROQ_KEY);
        properties.setGroqBaseUrl("https://api.groq.com/openai/v1");
        properties.setGroqDefaultModel("qwen/qwen3.8-27b");
        properties.setGroqWhisperModel("whisper-large-v3-turbo");
        properties.setGroqMaxAttempts(2);
        properties.setGroqRetryBackoffMs(0L);

        personaRouter = new PersonaRouter(Path.of("..", "prompts"));
        clock = new MutableClock(Instant.parse("2026-12-10T18:00:00Z"));
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        client = new OpenAiCompatibleClient(properties, personaRouter, builder.build(), clock);
    }

    @Test
    void callsChatCompletionsWithBearerAndOptionsAndParsesUsage() {
        String responseJson = """
                {
                  "id": "chatcmpl-123",
                  "choices": [
                    {
                      "index": 0,
                      "message": {
                        "role": "assistant",
                        "content": "Opcao B: enxugar fluxo na Groq."
                      }
                    }
                  ],
                  "usage": {
                    "prompt_tokens": 52,
                    "completion_tokens": 18,
                    "total_tokens": 70
                  }
                }
                """;

        server.expect(requestTo("https://api.groq.com/openai/v1/chat/completions"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("Authorization", "Bearer " + TEST_GROQ_KEY))
                .andExpect(jsonPath("$.model").value("qwen/qwen3.8-27b"))
                .andExpect(jsonPath("$.messages[0].role").value("system"))
                .andExpect(jsonPath("$.messages[0].content").value("SYS_ULTRON"))
                .andExpect(jsonPath("$.messages[1].role").value("user"))
                .andExpect(jsonPath("$.messages[1].content").value("Audite cotas"))
                .andExpect(jsonPath("$.temperature").value(0.45))
                .andExpect(jsonPath("$.max_tokens").value(512))
                .andRespond(withSuccess(responseJson, MediaType.APPLICATION_JSON));

        AiGenerationResult result = client.generateWithMetadata(
                "groq:qwen/qwen3.8-27b",
                Persona.ULTRON,
                "SYS_ULTRON",
                "Audite cotas",
                new AiCallOptions(0.45, 512)
        );

        server.verify();
        assertThat(result.providerName()).isEqualTo("groq:qwen/qwen3.8-27b");
        assertThat(result.modelId()).isEqualTo("qwen/qwen3.8-27b");
        assertThat(result.content()).isEqualTo("Opcao B: enxugar fluxo na Groq.");
        assertThat(result.tokensIn()).isEqualTo(52);
        assertThat(result.tokensOut()).isEqualTo(18);
        assertThat(result.attemptCount()).isEqualTo(1);
        assertThat(result.httpStatus()).isEqualTo(200);
    }

    @Test
    void transcribesAudioWithWhisperLargeV3TurboMultipart() {
        String responseJson = """
                {
                  "text": "Registrar fatura de energia para amanha"
                }
                """;

        server.expect(requestTo("https://api.groq.com/openai/v1/audio/transcriptions"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("Authorization", "Bearer " + TEST_GROQ_KEY))
                .andExpect(content().string(containsString("whisper-large-v3-turbo")))
                .andExpect(content().string(containsString("audio.webm")))
                .andRespond(withSuccess(responseJson, MediaType.APPLICATION_JSON));

        AudioTranscriptionResult result = client.transcribeAudio(
                "fake-webm-bytes".getBytes(StandardCharsets.UTF_8),
                "comando.webm",
                "pt",
                "J.A.R.V.I.S."
        );

        server.verify();
        assertThat(result.providerName()).isEqualTo("groq:whisper-large-v3-turbo");
        assertThat(result.modelId()).isEqualTo("whisper-large-v3-turbo");
        assertThat(result.text()).isEqualTo("Registrar fatura de energia para amanha");
        assertThat(result.httpStatus()).isEqualTo(200);
    }

    @Test
    void doesNotRetryOn429RetriesTransient500AndRedactsSecrets() {
        server.expect(requestTo("https://api.groq.com/openai/v1/chat/completions"))
                .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":{\"message\":\"rate limit\"}}"));

        assertThatThrownBy(() -> client.generate("JARVIS", "Oi"))
                .isInstanceOf(AiProviderException.class)
                .satisfies(ex -> {
                    AiProviderException ape = (AiProviderException) ex;
                    assertThat(ape.getHttpStatus()).isEqualTo(429);
                    assertThat(ape.getRateLimited429Count()).isEqualTo(1);
                    assertThat(ape.getAttemptCount()).isEqualTo(1);
                });
        server.verify();

        server.reset();
        server.expect(requestTo("https://api.groq.com/openai/v1/chat/completions"))
                .andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR));
        server.expect(requestTo("https://api.groq.com/openai/v1/chat/completions"))
                .andRespond(withSuccess("""
                        {"choices":[{"message":{"content":"Recuperado"}}],"usage":{"prompt_tokens":5,"completion_tokens":3}}
                        """, MediaType.APPLICATION_JSON));

        AiGenerationResult recovered = client.generateWithMetadata(
                "groq:openai/gpt-oss-20b",
                Persona.JARVIS,
                "SYS",
                "Teste retry"
        );
        server.verify();
        assertThat(recovered.attemptCount()).isEqualTo(2);
        assertThat(recovered.content()).isEqualTo("Recuperado");

        String sanitized = OpenAiCompatibleClient.sanitizeSecrets(
                "Authorization: Bearer " + TEST_GROQ_KEY + " rejected",
                TEST_GROQ_KEY
        );
        assertThat(sanitized).doesNotContain(TEST_GROQ_KEY).doesNotContain("gsk_test_");
    }

    @Test
    void failsClosedWhenKeyMissingRejectsUnsafeModelAndMapsTimeouts() {
        properties.setGroqApiKey("");
        assertThatThrownBy(() -> client.generate("JARVIS", "Oi"))
                .isInstanceOf(AiProviderException.class)
                .satisfies(ex -> assertThat(((AiProviderException) ex).getHttpStatus()).isEqualTo(503));

        properties.setGroqApiKey(TEST_GROQ_KEY);
        assertThatThrownBy(() -> client.extractModelId("../evil"))
                .isInstanceOf(IllegalArgumentException.class);

        ClientHttpRequestFactory timeoutFactory = (uri, httpMethod) -> {
            throw new SocketTimeoutException("Read timed out with " + TEST_GROQ_KEY);
        };
        OpenAiCompatibleClient timeoutClient = new OpenAiCompatibleClient(
                properties,
                personaRouter,
                RestClient.builder().requestFactory(timeoutFactory).build(),
                clock
        );
        assertThatThrownBy(() -> timeoutClient.generate("VISAO", "Sintese"))
                .isInstanceOf(AiProviderException.class)
                .satisfies(ex -> {
                    AiProviderException ape = (AiProviderException) ex;
                    assertThat(ape.isTimeout()).isTrue();
                    assertThat(ape.getHttpStatus()).isNull();
                    assertThat(ape.getMessage()).doesNotContain(TEST_GROQ_KEY);
                });
    }
}
