package com.krikbuzz.live.dto;

import java.time.Instant;

public record MatchHighlightDto(
        Long id,
        int innings,
        int seq,
        int over,
        int ballInOver,
        String type,
        String batterName,
        String bowlerName,
        String wicketType,
        int runs,
        String description,
        Instant createdAt
) {}
