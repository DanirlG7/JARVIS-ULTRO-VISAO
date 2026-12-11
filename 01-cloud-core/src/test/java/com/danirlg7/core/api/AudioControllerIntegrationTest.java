package com.danirlg7.core.api;

import com.danirlg7.core.ai.AiProviderException;
import com.danirlg7.core.ai.AudioTranscriptionResult;
import com.danirlg7.core.ai.OpenAiCompatibleClient;
import com.danirlg7.core.finops.AiProviderPool;
import com.danirlg7.core.finops.AiProviderPoolRepository;
import com.danirlg7.core.finops.AiTokenLedger;
import com.danirlg7.core.finops.AiTokenLedgerRepository;
import com.danirlg7.core.finops.ProviderStatus;
import com.danirlg7.core.finops.ProviderTier;
import com.danirlg7.core.finops.ResourceQuotaGovernor;
import com.danirlg7.core.finops.RoutingRequest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class AudioControllerIntegrationTest {

    private static final String TEST_PASSWORD = "AudioPassword#2026!";
    private static final String TEST_PASSWORD_HASH = new BCryptPasswordEncoder().encode(TEST_PASSWORD);

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("app.security.admin-user", () -> "daniel");
        registry.add("app.security.admin-password-hash", () -> TEST_PASSWORD_HASH);
        registry.add("app.security.worker-api-key", () -> "test-worker-api-key-0123456789abcdef");
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private AiProviderPoolRepository providerRepo;

    @Autowired
    private AiTokenLedgerRepository ledgerRepo;

    @Autowired
    private ResourceQuotaGovernor governor;

    @MockitoBean
    private OpenAiCompatibleClient openAiClient;

    @BeforeEach
    void setUp() {
        ledgerRepo.deleteAll();
        providerRepo.deleteAll();

        Instant reset = Instant.now().plus(1, ChronoUnit.DAYS);
        providerRepo.save(new AiProviderPool(
                OpenAiCompatibleClient.WHISPER_PROVIDER,
                ProviderTier.FREE_POOL,
                null,
                2_000,
                20,
                null,
                ProviderStatus.ACTIVE,
                reset
        ));
        providerRepo.save(new AiProviderPool(
                "groq:qwen/qwen3.8-27b",
                ProviderTier.FREE_POOL,
                200_000L,
                1_000,
                30,
                8_000,
                ProviderStatus.ACTIVE,
                reset
        ));
    }

    @Test
    void enforcesJwtFailClosedSensitiveBlockValidationLedgerAndCooldown() throws Exception {
        MockMultipartFile validFile = new MockMultipartFile(
                "file", "voz.webm", "audio/webm", "audio-bytes".getBytes(StandardCharsets.UTF_8)
        );

        // 1) Rejeita sem JWT
        mockMvc.perform(multipart("/api/audio/transcribe").file(validFile))
                .andExpect(status().isUnauthorized());

        String token = authenticateAndGetToken();

        // 2) Chat routing nunca seleciona o modelo whisper
        assertThat(governor.selectRouting(RoutingRequest.of("NORMAL", false, 100, 1, false)).providerName())
                .isEqualTo("groq:qwen/qwen3.8-27b");

        // 3) sensitive=true bloqueia fail-closed (503) pela ADR-011 ponto 5 sem tocar no Groq Whisper
        mockMvc.perform(multipart("/api/audio/transcribe")
                        .file(validFile)
                        .param("sensitive", "true")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.status").value(503));
        verify(openAiClient, never()).transcribeAudio(any(), anyString(), any(), any());

        // 4) Formato invalido retorna 400
        MockMultipartFile badExt = new MockMultipartFile(
                "file", "script.exe", "application/octet-stream", "mz".getBytes(StandardCharsets.UTF_8)
        );
        mockMvc.perform(multipart("/api/audio/transcribe")
                        .file(badExt)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());

        // 5) Transcricao bem-sucedida registra ai_token_ledger e incrementa ai_providers_pool
        when(openAiClient.transcribeAudio(any(), eq("voz.webm"), eq("pt"), isNull()))
                .thenReturn(new AudioTranscriptionResult(
                        OpenAiCompatibleClient.WHISPER_PROVIDER,
                        "whisper-large-v3-turbo",
                        "Qual o status das cotas hoje?",
                        180,
                        1,
                        200,
                        0
                ));

        mockMvc.perform(multipart("/api/audio/transcribe")
                        .file(validFile)
                        .param("language", "pt")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.provider").value("groq:whisper-large-v3-turbo"))
                .andExpect(jsonPath("$.model").value("whisper-large-v3-turbo"))
                .andExpect(jsonPath("$.text").value("Qual o status das cotas hoje?"))
                .andExpect(jsonPath("$.latencyMs").value(180));

        List<AiTokenLedger> ledgers = ledgerRepo.findAll();
        assertThat(ledgers).hasSize(1);
        assertThat(ledgers.getFirst().getProviderName()).isEqualTo("groq:whisper-large-v3-turbo");
        assertThat(ledgers.getFirst().getHttpStatus()).isEqualTo(200);

        AiProviderPool whisperPool = providerRepo.findByProviderName(OpenAiCompatibleClient.WHISPER_PROVIDER).orElseThrow();
        assertThat(whisperPool.getRequestsUsedToday()).isEqualTo(1);

        // 6) Erro 429 move whisper para COOLDOWN e grava rateLimited429Count=1
        when(openAiClient.transcribeAudio(any(), eq("voz.webm"), eq("pt"), isNull()))
                .thenThrow(new AiProviderException("Rate limit", OpenAiCompatibleClient.WHISPER_PROVIDER, 429, 1, 1, 90));

        mockMvc.perform(multipart("/api/audio/transcribe")
                        .file(validFile)
                        .param("language", "pt")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isServiceUnavailable());

        AiProviderPool cooled = providerRepo.findByProviderName(OpenAiCompatibleClient.WHISPER_PROVIDER).orElseThrow();
        assertThat(cooled.getStatus()).isEqualTo(ProviderStatus.COOLDOWN);
    }

    private String authenticateAndGetToken() throws Exception {
        String loginBody = objectMapper.writeValueAsString(
                Map.of("username", "daniel", "password", TEST_PASSWORD)
        );
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginBody))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode json = objectMapper.readTree(result.getResponse().getContentAsString());
        return json.get("token").asText();
    }
}
