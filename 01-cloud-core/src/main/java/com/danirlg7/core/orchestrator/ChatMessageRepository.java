package com.danirlg7.core.orchestrator;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, Long> {
    List<ChatMessage> findByConversationIdOrderByCreatedAtAscIdAsc(Long conversationId);

    List<ChatMessage> findTop10ByConversationIdOrderByCreatedAtDescIdDesc(Long conversationId);
}
