package com.krikbuzz.live.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "chat_messages")
public class ChatMessage {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "match_id", nullable = false, length = 64)
    private String matchId;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "user_name", nullable = false, length = 120)
    private String userName;

    @Column(nullable = false, length = 300)
    private String text;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    public ChatMessage() {}

    public ChatMessage(String matchId, UUID userId, String userName, String text, Instant createdAt) {
        this.matchId = matchId;
        this.userId = userId;
        this.userName = userName;
        this.text = text;
        this.createdAt = createdAt;
    }

    public Long getId() { return id; }
    public String getMatchId() { return matchId; }
    public UUID getUserId() { return userId; }
    public String getUserName() { return userName; }
    public String getText() { return text; }
    public Instant getCreatedAt() { return createdAt; }
}
