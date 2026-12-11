package com.danirlg7.core.integrations.gmail;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface GmailTriageLogRepository extends JpaRepository<GmailTriageLog, Long> {
    boolean existsByGmailMessageId(String gmailMessageId);

    List<GmailTriageLog> findTop20ByOrderByTriagedAtDescIdDesc();
}
