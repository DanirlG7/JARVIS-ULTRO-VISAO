package com.danirlg7.core.api;

import com.danirlg7.core.ai.AiProviderException;
import com.danirlg7.core.ai.AudioTranscriptionResult;
import com.danirlg7.core.ai.OpenAiCompatibleClient;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.finops.QuotaSummary;
import com.danirlg7.core.finops.ResourceQuotaGovernor;
import com.danirlg7.core.finops.RoutingDecision;
import com.danirlg7.core.finops.SensitiveDataLocalRequiredException;
import com.danirlg7.core.integrations.telegram.TelegramNotificationService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Locale;
import java.util.Set;

/**
 * Endpoint de Speech-to-Text (STT) via Groq Whisper (whisper-large-v3-turbo).
 * Fail-closed (503) quando sensitive=true pela ADR-011 ponto 5.
 */
@RestController
public class AudioController {

    private static final long MAX_AUDIO_BYTES = 10L * 1024L * 1024L;
    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            "webm", "ogg", "wav", "mp3", "m4a", "mp4", "mpeg", "flac"
    );

    public record TranscribeResponse(
            String provider,
            String model,
            String text,
            int latencyMs,
            boolean burnRateAlert,
            String warning
    ) {
    }

    private final OpenAiCompatibleClient openAiClient;
    private final ResourceQuotaGovernor governor;
    private final TelegramNotificationService telegramNotifier;

    public AudioController(
            OpenAiCompatibleClient openAiClient,
            ResourceQuotaGovernor governor
    ) {
        this(openAiClient, governor, null);
    }

    @Autowired
    public AudioController(
            OpenAiCompatibleClient openAiClient,
            ResourceQuotaGovernor governor,
            TelegramNotificationService telegramNotifier
    ) {
        this.openAiClient = openAiClient;
        this.governor = governor;
        this.telegramNotifier = telegramNotifier;
    }

    @PostMapping(value = "/api/audio/transcribe", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public TranscribeResponse transcribe(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "language", required = false) String language,
            @RequestParam(value = "prompt", required = false) String prompt,
            @RequestParam(value = "sensitive", defaultValue = "false") boolean sensitive
    ) {
        if (sensitive) {
            throw new SensitiveDataLocalRequiredException(
                    "Transcricao de audio via Whisper Groq (FREE_POOL) bloqueada no modo Dado Sensivel (ADR-011)"
            );
        }
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Arquivo de audio obrigatorio");
        }
        if (file.getSize() > MAX_AUDIO_BYTES) {
            throw new IllegalArgumentException("Arquivo de audio excede o limite de 10 MB");
        }
        validateAudioFormat(file.getOriginalFilename(), file.getContentType());

        byte[] audioBytes;
        try {
            audioBytes = file.getBytes();
        } catch (IOException ex) {
            throw new IllegalArgumentException("Falha ao ler bytes do arquivo de audio");
        }
        if (audioBytes.length == 0) {
            throw new IllegalArgumentException("Arquivo de audio vazio");
        }

        RoutingDecision decision = governor.authorizeDirectModelCall(OpenAiCompatibleClient.WHISPER_PROVIDER);
        String providerName = decision.providerName();

        try {
            AudioTranscriptionResult result = openAiClient.transcribeAudio(
                    audioBytes,
                    file.getOriginalFilename(),
                    language,
                    prompt
            );
            governor.recordExecution(
                    providerName,
                    Persona.JARVIS,
                    0,
                    0,
                    result.latencyMs(),
                    result.attemptCount(),
                    result.httpStatus(),
                    result.rateLimited429Count()
            );

            boolean burnAlert = decision.burnRateAlert();
            String warningMessage = decision.warningMessage();
            if (!burnAlert) {
                QuotaSummary postAlert = governor.findBurnRateAlert(providerName).orElse(null);
                if (postAlert != null) {
                    burnAlert = true;
                    warningMessage = "Alerta FinOps: cota >= 80% em " + providerName
                            + " (" + Math.round(postAlert.utilizationRatio() * 100.0) + "%)";
                }
            }
            if (burnAlert && telegramNotifier != null) {
                telegramNotifier.notifyBurnRateAlert(providerName, warningMessage);
            }

            return new TranscribeResponse(
                    result.providerName(),
                    result.modelId(),
                    result.text(),
                    result.latencyMs(),
                    burnAlert,
                    warningMessage
            );
        } catch (AiProviderException ex) {
            governor.recordExecution(
                    providerName,
                    Persona.JARVIS,
                    0,
                    0,
                    ex.getLatencyMs(),
                    ex.getAttemptCount(),
                    ex.getHttpStatus(),
                    ex.getRateLimited429Count()
            );
            throw ex;
        }
    }

    private static void validateAudioFormat(String filename, String contentType) {
        String ext = "";
        if (filename != null) {
            int dot = filename.lastIndexOf('.');
            if (dot >= 0 && dot + 1 < filename.length()) {
                ext = filename.substring(dot + 1).trim().toLowerCase(Locale.ROOT);
            }
        }
        String ct = contentType == null ? "" : contentType.trim().toLowerCase(Locale.ROOT);
        boolean validExt = !ext.isEmpty() && ALLOWED_EXTENSIONS.contains(ext);
        boolean validCt = ct.startsWith("audio/") || ct.equals("video/webm") || ct.equals("application/octet-stream") || ct.isEmpty();
        if (!validExt && (ct.isEmpty() || !ct.startsWith("audio/"))) {
            throw new IllegalArgumentException("Formato de audio nao suportado (use webm, ogg, wav, mp3, m4a ou flac)");
        }
        if (!validCt && !validExt) {
            throw new IllegalArgumentException("Content-Type de audio invalido");
        }
    }
}
