package com.krikbuzz.live.service;

import com.krikbuzz.live.dto.ChatMessageDto;
import com.krikbuzz.live.entity.ChatMessage;
import com.krikbuzz.live.entity.Match;
import com.krikbuzz.live.event.ChatMessageSentEvent;
import com.krikbuzz.live.exception.AppException;
import com.krikbuzz.live.repository.ChatMessageRepository;
import com.krikbuzz.live.repository.MatchRepository;
import com.krikbuzz.live.security.AuthPrincipal;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

@Service
public class ChatService {
    public static final int MAX_LENGTH = 300;

    public static final class RateLimitExceededException extends RuntimeException {
        private final int retryAfterSeconds;

        public RateLimitExceededException(int retryAfterSeconds) {
            super("Rate limit exceeded: max 5 messages per 10 seconds");
            this.retryAfterSeconds = retryAfterSeconds;
        }

        public int getRetryAfterSeconds() { return retryAfterSeconds; }
    }

    public static final class ModerationBlockedException extends RuntimeException {
        private final String reason;

        public ModerationBlockedException(String reason) {
            super("Message blocked by moderation");
            this.reason = reason;
        }

        public String getReason() { return reason; }
    }

    private final ChatMessageRepository chatMessageRepository;
    private final MatchRepository matchRepository;
    private final RateLimitService rateLimitService;
    private final ModerationService moderationService;
    private final ApplicationEventPublisher eventPublisher;
    private final TransactionTemplate writeTx;

    public ChatService(
            ChatMessageRepository chatMessageRepository,
            MatchRepository matchRepository,
            RateLimitService rateLimitService,
            ModerationService moderationService,
            ApplicationEventPublisher eventPublisher,
            PlatformTransactionManager txManager
    ) {
        this.chatMessageRepository = chatMessageRepository;
        this.matchRepository = matchRepository;
        this.rateLimitService = rateLimitService;
        this.moderationService = moderationService;
        this.eventPublisher = eventPublisher;
        this.writeTx = new TransactionTemplate(txManager);
    }

    @Transactional(readOnly = true)
    public List<ChatMessageDto> getRecentMessages(String matchId) {
        if (!matchRepository.existsById(matchId)) {
            throw new AppException(HttpStatus.NOT_FOUND, "Match not found");
        }
        List<ChatMessage> desc = new ArrayList<>(
                chatMessageRepository.findTop50ByMatchIdOrderByCreatedAtDescIdDesc(matchId));
        Collections.reverse(desc);
        return desc.stream().map(this::toDto).toList();
    }

    public ChatMessageDto sendMessage(String matchId, AuthPrincipal principal, String rawText) {
        String text = rawText == null ? "" : rawText.trim();
        if (text.isEmpty() || text.length() > MAX_LENGTH) {
            throw new AppException(HttpStatus.BAD_REQUEST, "Message must be between 1 and 300 characters");
        }
        Match match = matchRepository.findById(matchId)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "Match not found"));
        if ("COMPLETED".equalsIgnoreCase(match.getStatus())) {
            throw new AppException(HttpStatus.CONFLICT, "Chat is closed for completed matches");
        }

        RateLimitService.RateLimitResult rate = rateLimitService.checkChatLimit(matchId, principal.userId());
        if (!rate.allowed()) {
            throw new RateLimitExceededException(rate.retryAfterSeconds());
        }

        // Run blocking LLM moderation outside any DB transaction so Hikari connections stay free
        ModerationService.Result moderation = moderationService.check(text);
        if (!moderation.allowed()) {
            throw new ModerationBlockedException(moderation.reason());
        }

        return writeTx.execute(status -> {
            ChatMessage saved = chatMessageRepository.save(
                    new ChatMessage(matchId, principal.userId(), principal.name(), text, Instant.now()));
            ChatMessageDto dto = toDto(saved);
            eventPublisher.publishEvent(new ChatMessageSentEvent(matchId, dto));
            return dto;
        });
    }

    private ChatMessageDto toDto(ChatMessage m) {
        return new ChatMessageDto(m.getId(), m.getMatchId(), m.getUserId(), m.getUserName(), m.getText(), m.getCreatedAt());
    }
}
