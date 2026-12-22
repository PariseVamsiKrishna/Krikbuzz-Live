package com.krikbuzz.live.admin;

public record UpdateMatchRequest(
        String status,
        Boolean simulatorPaused,
        String tossInfo,
        String venue,
        String mode
) {}
