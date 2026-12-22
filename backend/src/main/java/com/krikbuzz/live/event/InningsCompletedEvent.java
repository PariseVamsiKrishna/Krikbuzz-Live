package com.krikbuzz.live.event;

public record InningsCompletedEvent(
        String matchId,
        int matchCycle,
        int innings
) {}
