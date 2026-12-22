package com.krikbuzz.live.event;

public record OverCompletedEvent(
        String matchId,
        int matchCycle,
        int innings,
        int overNumber,
        int totalRunsInOver
) {}
