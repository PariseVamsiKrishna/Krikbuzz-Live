package com.krikbuzz.live.dto;

import java.time.Instant;
import java.util.UUID;

public record ChatMessageDto(
        Long id,
        String matchId,
        UUID userId,
        String userName,
        String text,
        Instant createdAt
) {}
