package com.krikbuzz.live.common.events;

public record OverCompletedEvent(
        String matchId,
        int matchCycle,
        int innings,
        int overNumber,
        int totalRunsInOver
) {}
