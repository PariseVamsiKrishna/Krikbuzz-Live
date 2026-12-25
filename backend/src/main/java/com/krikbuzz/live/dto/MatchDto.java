package com.krikbuzz.live.dto;

import java.time.Instant;
import java.util.List;
import java.util.Map;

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
        Map<String, String> teamARoles,
        Map<String, String> teamBRoles,
        Instant scheduledAt,
        String tossInfo,
        String venue,
        ScorecardDto scorecard,
        List<Object> inningsSummaries,
        BallScorecardSnapshot score,
        String result,
        String leagueId,
        String resultType
) {}
