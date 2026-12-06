package com.danirlg7.core.scheduler;

import com.danirlg7.core.ai.AiGenerationResult;
import com.danirlg7.core.ai.GeminiClient;
import com.danirlg7.core.finops.AiProviderPool;
import com.danirlg7.core.finops.AiProviderPoolRepository;
import com.danirlg7.core.finops.Persona;
import com.danirlg7.core.finops.ProviderStatus;
import com.danirlg7.core.finops.ProviderTier;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@SpringBootTest
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class BriefingCatchUpIntegrationTest {

    private static final String TEST_PASSWORD_HASH = new BCryptPasswordEncoder().encode("CatchUpTest#2026!");

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("app.security.admin-user", () -> "daniel");
        registry.add("app.security.admin-password-hash", () -> TEST_PASSWORD_HASH);
        registry.add("app.security.worker-api-key", () -> "test-worker-api-key-0123456789abcdef");
        registry.add("app.scheduler.enabled", () -> "true");
        registry.add("app.scheduler.catchup-interval-ms", () -> "600000");
        registry.add("app.scheduler.catchup-initial-delay-ms", () -> "600000");
    }

    @TestConfiguration
    static class CatchUpSeedConfig {
        @Bean
        @Primary
        Clock fixedAfternoonCuiabaClock() {
            // 13:00 America/Cuiaba == 17:00 UTC
            return Clock.fixed(Instant.parse("2026-12-06T17:00:00Z"), ZoneOffset.UTC);
        }

        @Bean
        @Primary
        GeminiClient mockGeminiClient(AiProviderPoolRepository providerRepo) {
            providerRepo.save(new AiProviderPool(
                    "google:gemini-3.5-flash-lite",
                    ProviderTier.FREE_POOL,
                    null,
                    500,
                    15,
                    250_000,
                    ProviderStatus.ACTIVE,
                    Instant.parse("2026-12-07T00:00:00Z").plus(1, ChronoUnit.DAYS)
            ));
            GeminiClient client = mock(GeminiClient.class);
            when(client.generateWithMetadata(eq("google:gemini-3.5-flash-lite"), eq(Persona.JARVIS), anyString(), anyString(), any()))
                    .thenReturn(new AiGenerationResult(
                            "google:gemini-3.5-flash-lite",
                            "gemini-3.5-flash-lite",
                            "Catch-up gerado no startup.",
                            12,
                            8,
                            25,
                            1,
                            200,
                            0
                    ));
            return client;
        }
    }

    @Autowired
    private DailyEventInboxRepository inboxRepo;

    @Test
    void applicationReadyTriggersMorningCatchUpWhenSchedulerEnabled() {
        assertThat(inboxRepo.existsBySourceAndCategory(BriefingService.MORNING_SOURCE, "MORNING:2026-12-06"))
                .isTrue();
    }
}
