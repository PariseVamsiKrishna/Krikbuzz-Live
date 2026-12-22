package com.krikbuzz.live.dto;

import java.time.Instant;

public record BallDto(
        int seq,
        String matchId,
        int innings,
        int over,
        int ballInOver,
        boolean isLegal,
        int runsBatter,
        int runsExtras,
        int totalRuns,
        String extraType,
        boolean isWicket,
        String wicketType,
        String batterName,
        String bowlerName,
        String aiCommentary,
        BallScorecardSnapshot scorecard,
        Instant createdAt,
        String type,
        String batter,
        String nonStriker,
        String bowler,
        int runsExtra,
        String playerOut,
        BallScorecardSnapshot score,
        String commentary
) {}
