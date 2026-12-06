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
import org.springframework.web.client.RestClientException;

import java.net.SocketTimeoutException;
import java.nio.file.Path;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class GeminiClientTest {

    private AiProperties properties;
    private PersonaRouter personaRouter;
    private MutableClock clock;
    private RestClient.Builder builder;
    private MockRestServiceServer server;
    private GeminiClient client;

    @BeforeEach
    void setUp() {
        properties = new AiProperties();
        properties.setGeminiApiKey("test-gemini-key-xyz");
        properties.setGeminiBaseUrl("https://generativelanguage.googleapis.com");
        properties.setGeminiDefaultModel("gemini-3.5-flash-lite");
        properties.setGeminiMaxAttempts(2);
        properties.setGeminiRetryBackoffMs(0L);

        personaRouter = new PersonaRouter(Path.of("..", "prompts"));
        clock = new MutableClock(Instant.parse("2026-12-03T18:00:00Z"));
        builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        client = new GeminiClient(properties, personaRouter, builder, clock);
    }

    @Test
    void callsOfficialV1BetaGenerateContentWithHeaderAuthAndParsesUsageMetadata() {
        String responseJson = """
                {
                  "candidates": [
                    {
                      "content": {
                        "role": "model",
                        "parts": [
                          { "text": "Opcao A: manter backup diario." }
                        ]
                      }
                    }
                  ],
                  "usageMetadata": {
                    "promptTokenCount": 42,
                    "candidatesTokenCount": 19,
                    "totalTokenCount": 61
                  }
                }
                """;

        server.expect(requestTo("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent"))
                .andExpect(requestTo(not(containsString("key="))))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("x-goog-api-key", "test-gemini-key-xyz"))
                .andExpect(jsonPath("$.system_instruction.parts[0].text").value("SYS_PROMPT"))
                .andExpect(jsonPath("$.contents[0].role").value("user"))
                .andExpect(jsonPath("$.contents[0].parts[0].text").value("Qual o plano?"))
                .andRespond(withSuccess(responseJson, MediaType.APPLICATION_JSON));

        AiGenerationResult result = client.generateWithMetadata(
                "google:gemini-3.1-flash-lite",
                Persona.JARVIS,
                "SYS_PROMPT",
                "Qual o plano?"
        );

        server.verify();
        assertThat(result.providerName()).isEqualTo("google:gemini-3.1-flash-lite");
        assertThat(result.modelId()).isEqualTo("gemini-3.1-flash-lite");
        assertThat(result.content()).isEqualTo("Opcao A: manter backup diario.");
        assertThat(result.tokensIn()).isEqualTo(42);
        assertThat(result.tokensOut()).isEqualTo(19);
        assertThat(result.httpStatus()).isEqualTo(200);
        assertThat(result.attemptCount()).isEqualTo(1);
        assertThat(result.rateLimited429Count()).isZero();
    }

    @Test
    void mapsHttp429ToAiProviderExceptionWithRateLimitCounter() {
        server.expect(requestTo("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent"))
                .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":{\"code\":429}}"));

        assertThatThrownBy(() -> client.generate("JARVIS", "Oi"))
                .isInstanceOf(AiProviderException.class)
                .satisfies(ex -> {
                    AiProviderException ape = (AiProviderException) ex;
                    assertThat(ape.getHttpStatus()).isEqualTo(429);
                    assertThat(ape.getRateLimited429Count()).isEqualTo(1);
                    assertThat(ape.getAttemptCount()).isEqualTo(1);
                    assertThat(ape.getProviderName()).isEqualTo("google:gemini-3.5-flash-lite");
                });
    }

    @Test
    void failsSafelyWhenGeminiApiKeyIsMissingWithoutLeakingSecrets() {
        properties.setGeminiApiKey("");
        GeminiClient unconfigured = new GeminiClient(properties, personaRouter, RestClient.builder(), clock);

        assertThatThrownBy(() -> unconfigured.generate("ULTRON", "Analise"))
                .isInstanceOf(AiProviderException.class)
                .satisfies(ex -> {
                    AiProviderException ape = (AiProviderException) ex;
                    assertThat(ape.getHttpStatus()).isEqualTo(503);
                    assertThat(ape.getMessage()).doesNotContain("test-gemini-key");
                });
    }

    @Test
    void mapsUpstream500AndUnexpectedRestClientExceptionToAiProviderException() {
        server.expect(requestTo("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent"))
                .andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":{\"code\":500}}"));
        server.expect(requestTo("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent"))
                .andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":{\"code\":500}}"));

        assertThatThrownBy(() -> client.generate("JARVIS", "Oi"))
                .isInstanceOf(AiProviderException.class)
                .satisfies(ex -> {
                    AiProviderException ape = (AiProviderException) ex;
                    assertThat(ape.getHttpStatus()).isEqualTo(500);
                    assertThat(ape.isTimeout()).isFalse();
                    assertThat(ape.getAttemptCount()).isEqualTo(2);
                    assertThat(ape.getRateLimited429Count()).isZero();
                    assertThat(ape.getMessage()).doesNotContain("test-gemini-key");
                });
        server.verify();

        server.reset();
        server.expect(requestTo("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent"))
                .andRespond(withSuccess("<html>502 Bad Gateway</html>", MediaType.TEXT_HTML));

        assertThatThrownBy(() -> client.generate("JARVIS", "Oi"))
                .isInstanceOf(AiProviderException.class)
                .satisfies(ex -> {
                    AiProviderException ape = (AiProviderException) ex;
                    assertThat(ape.getHttpStatus()).isEqualTo(502);
                    assertThat(ape.isTimeout()).isFalse();
                    assertThat(ape.getAttemptCount()).isEqualTo(1);
                    assertThat(ape.getRateLimited429Count()).isZero();
                    assertThat(ape.getMessage()).doesNotContain("test-gemini-key");
                });
        server.verify();
    }

    @Test
    void retriesTransient500OnceAndSucceedsWithAttemptCountTwo() {
        String okJson = """
                {
                  "candidates": [
                    { "content": { "role": "model", "parts": [ { "text": "Recuperado no retry." } ] } }
                  ],
                  "usageMetadata": { "promptTokenCount": 10, "candidatesTokenCount": 5 }
                }
                """;

        server.expect(requestTo("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent"))
                .andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":{\"code\":500}}"));
        server.expect(requestTo("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent"))
                .andRespond(withSuccess(okJson, MediaType.APPLICATION_JSON));

        AiGenerationResult result = client.generateWithMetadata(
                "google:gemini-3.5-flash-lite",
                Persona.JARVIS,
                "SYS",
                "Teste retry"
        );

        server.verify();
        assertThat(result.content()).isEqualTo("Recuperado no retry.");
        assertThat(result.attemptCount()).isEqualTo(2);
        assertThat(result.httpStatus()).isEqualTo(200);
    }

    @Test
    void mapsTimeoutResourceAccessExceptionToNullHttpStatusAndTimeoutFlag() {
        ClientHttpRequestFactory timeoutFactory = (uri, httpMethod) -> {
            throw new SocketTimeoutException("Read timed out");
        };
        GeminiClient timeoutClient = new GeminiClient(
                properties,
                personaRouter,
                RestClient.builder().requestFactory(timeoutFactory),
                clock
        );

        assertThatThrownBy(() -> timeoutClient.generate("JARVIS", "Oi"))
                .isInstanceOf(AiProviderException.class)
                .satisfies(ex -> {
                    AiProviderException ape = (AiProviderException) ex;
                    assertThat(ape.getHttpStatus()).isNull();
                    assertThat(ape.isTimeout()).isTrue();
                    assertThat(ape.getAttemptCount()).isEqualTo(2);
                    assertThat(ape.getRateLimited429Count()).isZero();
                    assertThat(ape.getMessage()).doesNotContain("test-gemini-key");
                });
    }

    @Test
    void sendsGenerationConfigWhenAiCallOptionsProvided() {
        String okJson = """
                {
                  "candidates": [
                    { "content": { "role": "model", "parts": [ { "text": "Parametrizado." } ] } }
                  ],
                  "usageMetadata": { "promptTokenCount": 8, "candidatesTokenCount": 4 }
                }
                """;

        server.expect(requestTo("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(jsonPath("$.generationConfig.temperature").value(0.25))
                .andExpect(jsonPath("$.generationConfig.maxOutputTokens").value(512))
                .andRespond(withSuccess(okJson, MediaType.APPLICATION_JSON));

        AiGenerationResult result = client.generateWithMetadata(
                "google:gemini-3.5-flash-lite",
                Persona.JARVIS,
                "SYS",
                "Teste opcoes",
                new AiCallOptions(0.25, 512)
        );

        server.verify();
        assertThat(result.content()).isEqualTo("Parametrizado.");
    }
}
