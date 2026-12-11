package com.danirlg7.core.ai;

import com.danirlg7.core.finops.MutableClock;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.orchestrator.PersonaRouter;
import com.danirlg7.core.security.ApiKeyFilter;
import com.danirlg7.core.security.SecurityProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.ClientHttpRequestFactory;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.net.ConnectException;
import java.net.SocketTimeoutException;
import java.nio.file.Path;
import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class LocalWorkerOllamaClientTest {

    private static final String WORKER_URL = "http://host.docker.internal:8000";
    private static final String WORKER_API_KEY = "real-worker-secret-key-0123456789abcdef";

    private AiProperties aiProperties;
    private SecurityProperties securityProperties;
    private PersonaRouter personaRouter;
    private MutableClock clock;
    private MockRestServiceServer generateServer;
    private MockRestServiceServer embedServer;
    private LocalWorkerOllamaClient client;

    @BeforeEach
    void setUp() {
        aiProperties = new AiProperties();
        aiProperties.setLocalWorkerUrl(WORKER_URL);
        aiProperties.setLocalWorkerDefaultModel("qwen2.5-coder:7b");
        aiProperties.setLocalWorkerEmbedModel("nomic-embed-text:latest");

        securityProperties = new SecurityProperties();
        securityProperties.setWorkerApiKey(WORKER_API_KEY);

        personaRouter = new PersonaRouter(Path.of("..", "prompts"));
        clock = new MutableClock(Instant.parse("2026-12-06T21:00:00Z"));

        RestClient.Builder generateBuilder = RestClient.builder();
        RestClient.Builder embedBuilder = RestClient.builder();
        generateServer = MockRestServiceServer.bindTo(generateBuilder).build();
        embedServer = MockRestServiceServer.bindTo(embedBuilder).build();

        client = new LocalWorkerOllamaClient(
                aiProperties,
                securityProperties,
                personaRouter,
                generateBuilder.build(),
                embedBuilder.build(),
                clock
        );
    }

    @Test
    void generateSendsXApiKeyAndOfficialWorkerPayloadAndParsesResult() {
        String responseJson = """
                {
                  "model": "qwen2.5-coder:7b",
                  "response": "Fatura analisada localmente com sigilo.",
                  "tokens_in": 48,
                  "tokens_out": 24,
                  "latency_ms": 410,
                  "state": "IDLE"
                }
                """;

        generateServer.expect(requestTo(WORKER_URL + "/ollama/generate"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header(ApiKeyFilter.API_KEY_HEADER, WORKER_API_KEY))
                .andExpect(jsonPath("$.model").value("qwen2.5-coder:7b"))
                .andExpect(jsonPath("$.prompt").value("Analise fatura sigilosa"))
                .andExpect(jsonPath("$.system").value("SYS_JARVIS"))
                .andRespond(withSuccess(responseJson, MediaType.APPLICATION_JSON));

        AiGenerationResult result = client.generateWithMetadata(
                LocalWorkerOllamaClient.LOCAL_CHAT_PROVIDER,
                Persona.JARVIS,
                "SYS_JARVIS",
                "Analise fatura sigilosa"
        );

        generateServer.verify();
        assertThat(result.providerName()).isEqualTo("ollama-qwen-7b");
        assertThat(result.modelId()).isEqualTo("qwen2.5-coder:7b");
        assertThat(result.content()).isEqualTo("Fatura analisada localmente com sigilo.");
        assertThat(result.tokensIn()).isEqualTo(48);
        assertThat(result.tokensOut()).isEqualTo(24);
        assertThat(result.latencyMs()).isEqualTo(410);
        assertThat(result.httpStatus()).isEqualTo(200);
        assertThat(result.attemptCount()).isEqualTo(1);
    }

    @Test
    void embedSendsXApiKeyAndParsesVectorResult() {
        String responseJson = """
                {
                  "model": "nomic-embed-text:latest",
                  "embedding": [0.125, -0.5, 0.875],
                  "dimensions": 3,
                  "latency_ms": 62,
                  "state": "ACTIVE"
                }
                """;

        embedServer.expect(requestTo(WORKER_URL + "/ollama/embed"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header(ApiKeyFilter.API_KEY_HEADER, WORKER_API_KEY))
                .andExpect(jsonPath("$.model").value("nomic-embed-text:latest"))
                .andExpect(jsonPath("$.input").value("Documento financeiro privado"))
                .andRespond(withSuccess(responseJson, MediaType.APPLICATION_JSON));

        AiEmbeddingResult result = client.embed("Documento financeiro privado");

        embedServer.verify();
        assertThat(result.providerName()).isEqualTo("ollama-nomic-embed-text");
        assertThat(result.modelId()).isEqualTo("nomic-embed-text:latest");
        assertThat(result.embedding()).isEqualTo(List.of(0.125, -0.5, 0.875));
        assertThat(result.dimensions()).isEqualTo(3);
        assertThat(result.latencyMs()).isEqualTo(62);
        assertThat(result.httpStatus()).isEqualTo(200);
    }

    @Test
    void failsClosedWhenApiKeyOrUrlIsMissingOrPlaceholderWithoutLeakingSecrets() {
        securityProperties.setWorkerApiKey("gerar-com-openssl-rand-hex-32");
        assertThatThrownBy(() -> client.generate("JARVIS", "Dados privados"))
                .isInstanceOf(AiProviderException.class)
                .satisfies(ex -> {
                    AiProviderException ape = (AiProviderException) ex;
                    assertThat(ape.getHttpStatus()).isEqualTo(503);
                    assertThat(ape.getMessage()).doesNotContain("gerar-com-openssl");
                });

        securityProperties.setWorkerApiKey(WORKER_API_KEY);
        aiProperties.setLocalWorkerUrl("ftp://invalid-worker-host");
        assertThatThrownBy(() -> client.embed("Texto"))
                .isInstanceOf(AiProviderException.class)
                .satisfies(ex -> {
                    AiProviderException ape = (AiProviderException) ex;
                    assertThat(ape.getHttpStatus()).isEqualTo(503);
                    assertThat(ape.getMessage()).doesNotContain(WORKER_API_KEY);
                });
    }

    @Test
    void rejectsModelsOutsideStrictAllowlist() {
        assertThatThrownBy(() -> client.generateWithMetadata("qwen3:8b", Persona.ULTRON, "SYS", "Oi"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> client.generateWithMetadata("ollama-nomic-embed-text", Persona.ULTRON, "SYS", "Oi"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> client.embed("qwen2.5-coder:7b", "Oi"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void mapsWorker503GamingEcoAnd401And504CleanlyWithoutLeakingKey() {
        generateServer.expect(requestTo(WORKER_URL + "/ollama/generate"))
                .andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"detail\":\"worker unavailable for inference in state GAMING\"}"));

        assertThatThrownBy(() -> client.generate("JARVIS", "Fatura privada"))
                .isInstanceOf(AiProviderException.class)
                .satisfies(ex -> {
                    AiProviderException ape = (AiProviderException) ex;
                    assertThat(ape.getHttpStatus()).isEqualTo(503);
                    assertThat(ape.isTimeout()).isFalse();
                    assertThat(ape.getMessage()).doesNotContain(WORKER_API_KEY);
                });
        generateServer.verify();

        generateServer.reset();
        generateServer.expect(requestTo(WORKER_URL + "/ollama/generate"))
                .andRespond(withStatus(HttpStatus.UNAUTHORIZED)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"detail\":\"unauthorized\"}"));

        assertThatThrownBy(() -> client.generate("JARVIS", "Fatura privada"))
                .isInstanceOf(AiProviderException.class)
                .satisfies(ex -> {
                    AiProviderException ape = (AiProviderException) ex;
                    assertThat(ape.getHttpStatus()).isEqualTo(401);
                    assertThat(ape.isTimeout()).isFalse();
                    assertThat(ape.getMessage()).doesNotContain(WORKER_API_KEY);
                });
        generateServer.verify();
    }

    @Test
    void mapsTimeoutToTimeoutExceptionAndConnectionRefusedTo503() {
        ClientHttpRequestFactory timeoutFactory = (uri, httpMethod) -> {
            throw new SocketTimeoutException("Read timed out with x-api-key: " + WORKER_API_KEY);
        };
        LocalWorkerOllamaClient timeoutClient = new LocalWorkerOllamaClient(
                aiProperties,
                securityProperties,
                personaRouter,
                RestClient.builder().requestFactory(timeoutFactory).build(),
                RestClient.builder().requestFactory(timeoutFactory).build(),
                clock
        );

        assertThatThrownBy(() -> timeoutClient.generate("VISAO", "Resumo privado"))
                .isInstanceOf(AiProviderException.class)
                .satisfies(ex -> {
                    AiProviderException ape = (AiProviderException) ex;
                    assertThat(ape.getHttpStatus()).isNull();
                    assertThat(ape.isTimeout()).isTrue();
                    assertThat(ape.getMessage()).doesNotContain(WORKER_API_KEY);
                });

        ClientHttpRequestFactory refusedFactory = (uri, httpMethod) -> {
            throw new ConnectException("Connection refused to " + WORKER_URL);
        };
        LocalWorkerOllamaClient offlineClient = new LocalWorkerOllamaClient(
                aiProperties,
                securityProperties,
                personaRouter,
                RestClient.builder().requestFactory(refusedFactory).build(),
                RestClient.builder().requestFactory(refusedFactory).build(),
                clock
        );

        assertThatThrownBy(() -> offlineClient.generate("JARVIS", "Resumo privado"))
                .isInstanceOf(AiProviderException.class)
                .satisfies(ex -> {
                    AiProviderException ape = (AiProviderException) ex;
                    assertThat(ape.getHttpStatus()).isEqualTo(503);
                    assertThat(ape.isTimeout()).isFalse();
                    assertThat(ape.getMessage()).doesNotContain(WORKER_API_KEY);
                });

        String sanitized = LocalWorkerOllamaClient.sanitizeSecrets(
                "Header X-API-Key=" + WORKER_API_KEY + " rejected",
                WORKER_API_KEY
        );
        assertThat(sanitized).doesNotContain(WORKER_API_KEY).contains("[REDACTED]");
    }

    @Test
    void generateSendsTemperatureAndNumPredictOptionsWhenProvided() {
        String responseJson = """
                {
                  "model": "qwen2.5-coder:7b",
                  "response": "Resposta local parametrizada.",
                  "tokens_in": 20,
                  "tokens_out": 10,
                  "latency_ms": 150,
                  "state": "IDLE"
                }
                """;

        generateServer.expect(requestTo(WORKER_URL + "/ollama/generate"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header(ApiKeyFilter.API_KEY_HEADER, WORKER_API_KEY))
                .andExpect(jsonPath("$.options.temperature").value(0.3))
                .andExpect(jsonPath("$.options.num_predict").value(768))
                .andRespond(withSuccess(responseJson, MediaType.APPLICATION_JSON));

        AiGenerationResult result = client.generateWithMetadata(
                LocalWorkerOllamaClient.LOCAL_CHAT_PROVIDER,
                Persona.JARVIS,
                "SYS_JARVIS",
                "Resumo seguro",
                new AiCallOptions(0.30, 768)
        );

        generateServer.verify();
        assertThat(result.content()).isEqualTo("Resposta local parametrizada.");
    }
}
