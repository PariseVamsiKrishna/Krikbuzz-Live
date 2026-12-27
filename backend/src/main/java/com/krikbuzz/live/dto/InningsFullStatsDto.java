package com.krikbuzz.live.dto;

import java.util.List;

public record InningsFullStatsDto(
        ScorecardDto scorecard,
        int extras,
        int fours,
        int sixes,
        int dotBalls,
        List<OverSummaryDto> overSummaries,
        List<MatchHighlightDto> highlights
) {}
