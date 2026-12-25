package com.krikbuzz.live.controller;

import com.krikbuzz.live.dto.ChatMessageDto;
import com.krikbuzz.live.dto.SendChatRequest;
import com.krikbuzz.live.security.AuthPrincipal;
import com.krikbuzz.live.service.ChatService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/matches/{id}/chat")
public class ChatController {
    private final ChatService chatService;

    public ChatController(ChatService chatService) {
        this.chatService = chatService;
    }

    @GetMapping
    public Map<String, List<ChatMessageDto>> getMessages(@PathVariable("id") String matchId) {
        return Map.of("messages", chatService.getRecentMessages(matchId));
    }

    @PostMapping
    public ResponseEntity<?> sendMessage(
            @PathVariable("id") String matchId,
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestBody SendChatRequest request
    ) {
        try {
            ChatMessageDto msg = chatService.sendMessage(matchId, principal, request == null ? null : request.text());
            return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("message", msg));
        } catch (ChatService.RateLimitExceededException ex) {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("error", ex.getMessage());
            body.put("retryAfterSeconds", ex.getRetryAfterSeconds());
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .header("Retry-After", String.valueOf(ex.getRetryAfterSeconds()))
                    .body(body);
        } catch (ChatService.ModerationBlockedException ex) {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("error", "Message blocked by moderation");
            body.put("reason", ex.getReason());
            return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY).body(body);
        }
    }
}
