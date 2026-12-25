package com.krikbuzz.live.dto;

public record UpdateMatchRequest(
        String status,
        Boolean simulatorPaused,
        String tossInfo,
        String venue,
        String mode,
        String battingFirst,
        String leagueId,
        String resultType
) {}
