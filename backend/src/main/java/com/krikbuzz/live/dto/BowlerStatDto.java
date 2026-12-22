package com.krikbuzz.live.dto;

public record BowlerStatDto(
        String name,
        int legalBalls,
        String overs,
        int runs,
        int wickets,
        double economy
) {}
