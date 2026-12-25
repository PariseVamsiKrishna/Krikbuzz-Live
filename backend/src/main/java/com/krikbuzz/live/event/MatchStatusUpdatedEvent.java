package com.krikbuzz.live.event;

public record MatchStatusUpdatedEvent(
        String matchId,
        String status,
        String tossInfo,
        String venue,
        boolean simulatorPaused,
        String mode
) {}
