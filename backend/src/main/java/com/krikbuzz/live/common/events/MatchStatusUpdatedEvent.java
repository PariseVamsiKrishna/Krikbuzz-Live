package com.krikbuzz.live.common.events;

public record MatchStatusUpdatedEvent(
        String matchId,
        String status,
        String tossInfo,
        String venue,
        boolean simulatorPaused
) {}
