package com.danirlg7.core.orchestrator;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ChatConversationRepository extends JpaRepository<ChatConversation, Long> {
    List<ChatConversation> findTop20ByOrderByCreatedAtDescIdDesc();
}
