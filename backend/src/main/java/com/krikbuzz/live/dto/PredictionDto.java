package com.krikbuzz.live.dto;

public record PredictionDto(
        Long id,
        String matchId,
        int innings,
        int over,
        String bucket,
        int pointsAwarded,
        boolean scored
) {}
