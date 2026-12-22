package com.krikbuzz.live.dto;

import java.util.List;

public record MatchDto(
        String id,
        String teamA,
        String teamB,
        String status,
        int currentInnings,
        int currentOver,
        int lastSeq,
        int oversPerInnings,
        String battingTeam,
        String bowlingTeam,
        String mode,
        boolean simulatorPaused,
        List<String> teamASquad,
        List<String> teamBSquad,
        String tossInfo,
        String venue,
        ScorecardDto scorecard,
        List<Object> inningsSummaries,
        BallScorecardSnapshot score
) {}
