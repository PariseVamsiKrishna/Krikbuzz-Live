package com.krikbuzz.live.admin;

import java.util.List;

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
        List<String> teamBSquad
) {}
