package com.krikbuzz.live.common.events;

public record InningsCompletedEvent(
        String matchId,
        int matchCycle,
        int innings
) {}
