package com.krikbuzz.live.dto;

public record LeagueStandingDto(
        int rank,
        String team,
        int matches,
        int won,
        int lost,
        int tied,
        int drawn,
        int nr,
        int points,
        double pct
) {}
