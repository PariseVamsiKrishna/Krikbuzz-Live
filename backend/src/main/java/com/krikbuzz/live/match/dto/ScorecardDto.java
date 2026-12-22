package com.krikbuzz.live.match.dto;

import java.util.List;

public record ScorecardDto(
        int innings,
        String battingTeam,
        String bowlingTeam,
        int runs,
        int wickets,
        int legalBalls,
        String overs,
        double runRate,
        int currentOver,
        Integer target,
        List<BatterStatDto> batters,
        List<BowlerStatDto> bowlers
) {}
