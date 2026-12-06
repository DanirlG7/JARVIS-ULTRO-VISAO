package com.danirlg7.core.api;

import com.danirlg7.core.orchestrator.ChatConversation;
import com.danirlg7.core.orchestrator.ChatConversationRepository;
import com.danirlg7.core.orchestrator.ChatMessage;
import com.danirlg7.core.orchestrator.ChatMessageRepository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;

@RestController
public class ConversationController {

    public record ConversationSummary(
            Long id,
            String title,
            String persona,
            Instant createdAt
    ) {
        static ConversationSummary from(ChatConversation entity) {
            return new ConversationSummary(
                    entity.getId(),
                    entity.getTitle(),
                    entity.getPersona().name(),
                    entity.getCreatedAt()
            );
        }
    }

    public record MessageSummary(
            Long id,
            String role,
            String persona,
            String content,
            Integer tokensIn,
            Integer tokensOut,
            Instant createdAt
    ) {
        static MessageSummary from(ChatMessage msg) {
            return new MessageSummary(
                    msg.getId(),
                    msg.getRole(),
                    msg.getPersona(),
                    msg.getContent(),
                    msg.getTokensIn(),
                    msg.getTokensOut(),
                    msg.getCreatedAt()
            );
        }
    }

    private final ChatConversationRepository conversationRepo;
    private final ChatMessageRepository messageRepo;

    public ConversationController(
            ChatConversationRepository conversationRepo,
            ChatMessageRepository messageRepo
    ) {
        this.conversationRepo = conversationRepo;
        this.messageRepo = messageRepo;
    }

    @GetMapping("/api/conversations")
    @Transactional(readOnly = true)
    public List<ConversationSummary> listConversations() {
        return conversationRepo.findTop20ByOrderByCreatedAtDescIdDesc().stream()
                .map(ConversationSummary::from)
                .toList();
    }

    @GetMapping("/api/conversations/{id}/messages")
    @Transactional(readOnly = true)
    public List<MessageSummary> listMessages(@PathVariable("id") Long id) {
        if (!conversationRepo.existsById(id)) {
            throw new ResourceNotFoundException("Conversa nao encontrada");
        }
        return messageRepo.findByConversationIdOrderByCreatedAtAscIdAsc(id).stream()
                .map(MessageSummary::from)
                .toList();
    }
}
