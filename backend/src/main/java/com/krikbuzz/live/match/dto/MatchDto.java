package com.krikbuzz.live.match.dto;

import java.util.List;

public record MatchDto(
        String id,
        String teamA,
        String teamB,
        String status,
        int currentInnings,
        int currentOver,
        int lastSeq,
        ScorecardDto scorecard,
        List<Object> inningsSummaries
) {}
