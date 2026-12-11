package com.danirlg7.core.finops;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface AiTokenLedgerRepository extends JpaRepository<AiTokenLedger, Long> {

    @Query("""
            SELECT l.providerName,
                   COUNT(l),
                   COALESCE(SUM(l.tokensIn), 0),
                   COALESCE(SUM(l.tokensOut), 0),
                   COALESCE(SUM(l.rateLimited429Count), 0),
                   COALESCE(AVG(l.latencyMs), 0)
              FROM AiTokenLedger l
             WHERE l.createdAt >= :since
             GROUP BY l.providerName
             ORDER BY COUNT(l) DESC, l.providerName ASC
            """)
    List<Object[]> summarizeUsageSince(@Param("since") Instant since);
}
