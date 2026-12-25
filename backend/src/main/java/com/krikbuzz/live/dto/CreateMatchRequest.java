package com.krikbuzz.live.dto;

import java.time.Instant;
import java.util.List;
import java.util.Map;

public record CreateMatchRequest(
        String id,
        String teamA,
        String teamB,
        String battingFirst,
        Integer oversPerInnings,
        String venue,
        String tossInfo,
        String mode,
        String status,
        List<String> teamASquad,
        List<String> teamBSquad,
        Map<String, String> teamARoles,
        Map<String, String> teamBRoles,
        Instant scheduledAt,
        String leagueId
) {}
