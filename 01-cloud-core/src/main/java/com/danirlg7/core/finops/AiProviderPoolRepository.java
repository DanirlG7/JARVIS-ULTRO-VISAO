package com.danirlg7.core.finops;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;

public interface AiProviderPoolRepository extends JpaRepository<AiProviderPool, Integer> {
    Optional<AiProviderPool> findByProviderName(String providerName);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE AiProviderPool p
               SET p.tokensUsedToday = p.tokensUsedToday + :deltaTokens,
                   p.requestsUsedToday = p.requestsUsedToday + :deltaRequests
             WHERE p.providerName = :providerName
            """)
    int incrementUsageAtomic(
            @Param("providerName") String providerName,
            @Param("deltaTokens") long deltaTokens,
            @Param("deltaRequests") int deltaRequests
    );

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE AiProviderPool p
               SET p.status = com.danirlg7.core.finops.ProviderStatus.COOLDOWN
             WHERE p.providerName = :providerName
               AND p.status = com.danirlg7.core.finops.ProviderStatus.ACTIVE
            """)
    int markCooldownIfActive(@Param("providerName") String providerName);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE AiProviderPool p
               SET p.tokensUsedToday = 0L,
                   p.requestsUsedToday = 0,
                   p.resetAt = :nextResetAt,
                   p.status = CASE
                       WHEN p.status = com.danirlg7.core.finops.ProviderStatus.COOLDOWN
                       THEN com.danirlg7.core.finops.ProviderStatus.ACTIVE
                       ELSE p.status
                   END
             WHERE p.providerName = :providerName
               AND p.resetAt = :expectedResetAt
               AND p.resetAt <= :now
            """)
    int resetDailyCountersAtomic(
            @Param("providerName") String providerName,
            @Param("expectedResetAt") Instant expectedResetAt,
            @Param("nextResetAt") Instant nextResetAt,
            @Param("now") Instant now
    );
}
