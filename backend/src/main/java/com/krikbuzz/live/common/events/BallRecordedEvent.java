package com.krikbuzz.live.common.events;

import com.krikbuzz.live.match.dto.BallDto;
import com.krikbuzz.live.match.dto.ScorecardDto;

public record BallRecordedEvent(
        String matchId,
        int matchCycle,
        int seq,
        BallDto ball,
        ScorecardDto scorecard,
        boolean generateAiCommentary
) {}
