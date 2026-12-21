package com.krikbuzz.live.match.dto;

public record BatterStatDto(
        String name,
        int runs,
        int balls,
        int fours,
        int sixes,
        double strikeRate,
        boolean out,
        String wicketType
) {}
