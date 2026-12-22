package com.krikbuzz.live.event;

import com.krikbuzz.live.dto.BallDto;
import com.krikbuzz.live.dto.ScorecardDto;

public record BallRecordedEvent(
        String matchId,
        int matchCycle,
        int seq,
        BallDto ball,
        ScorecardDto scorecard,
        boolean generateAiCommentary
) {}
