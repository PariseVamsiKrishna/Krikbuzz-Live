package com.krikbuzz.live.dto;

import java.util.UUID;

public record LeaderboardEntryDto(
        int rank,
        UUID userId,
        String name,
        int points,
        int correctPredictions,
        int totalPredictions
) {}
