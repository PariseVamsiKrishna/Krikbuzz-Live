package com.krikbuzz.live.dto;

import java.time.Instant;

public record LeagueDto(
        String id,
        String name,
        String format,
        String status,
        int pointsWin,
        int pointsTie,
        int pointsDraw,
        int pointsNr,
        Instant completedAt,
        Instant createdAt,
        long matchCount
) {}
