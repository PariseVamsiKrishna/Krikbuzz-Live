package com.krikbuzz.live.dto;

public record CreateLeagueRequest(
        String id,
        String name,
        String format,
        Integer pointsWin,
        Integer pointsTie,
        Integer pointsDraw,
        Integer pointsNr
) {}
