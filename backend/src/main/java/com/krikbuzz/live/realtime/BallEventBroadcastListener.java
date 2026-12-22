package com.krikbuzz.live.realtime;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.krikbuzz.live.dto.BallDto;
import com.krikbuzz.live.dto.ScorecardDto;
import com.krikbuzz.live.event.BallRecordedEvent;
import com.krikbuzz.live.event.CommentaryUpdatedEvent;
import com.krikbuzz.live.event.MatchStatusUpdatedEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.util.LinkedHashMap;
import java.util.Map;

@Component
public class BallEventBroadcastListener {
    private static final Logger log = LoggerFactory.getLogger(BallEventBroadcastListener.class);

    private final RealtimeEventBus realtimeEventBus;
    private final ObjectMapper objectMapper;

    public BallEventBroadcastListener(RealtimeEventBus realtimeEventBus, ObjectMapper objectMapper) {
        this.realtimeEventBus = realtimeEventBus;
        this.objectMapper = objectMapper;
    }

    public void publishBall(String matchId, BallDto ball) {
        publishBallWithScorecard(matchId, ball, null);
    }

    public Map<String, Object> buildBallPayload(BallDto ball, ScorecardDto scorecard) {
        Map<String, Object> msg = new LinkedHashMap<>();
        msg.put("type", "ball");
        msg.put("seq", ball.seq());
        msg.put("matchId", ball.matchId());
        msg.put("innings", ball.innings());
        msg.put("over", ball.over());
        msg.put("ballInOver", ball.ballInOver());
        msg.put("batter", ball.batter());
        msg.put("nonStriker", ball.nonStriker());
        msg.put("bowler", ball.bowler());
        msg.put("runsBatter", ball.runsBatter());
        msg.put("runsExtra", ball.runsExtra());
        msg.put("extraType", ball.extraType());
        msg.put("isWicket", ball.isWicket());
        msg.put("wicketType", ball.wicketType());
        msg.put("playerOut", ball.playerOut());
        msg.put("score", ball.score());
        msg.put("commentary", ball.commentary());
        // Kept alongside flat fields for existing frontend and contract tests
        msg.put("ball", ball);
        if (scorecard != null) {
            msg.put("scorecard", scorecard);
        }
        return msg;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onBallRecorded(BallRecordedEvent event) {
        publishBallWithScorecard(event.matchId(), event.ball(), event.scorecard());
    }

    private void publishBallWithScorecard(String matchId, BallDto ball, ScorecardDto scorecard) {
        try {
            Map<String, Object> msg = buildBallPayload(ball, scorecard);
            realtimeEventBus.publish(matchId, "ball", ball.seq(), objectMapper.writeValueAsString(msg));
        } catch (Exception e) {
            log.error("Failed broadcasting ball seq={} for match {}: {}", ball.seq(), matchId, e.getMessage());
        }
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onCommentaryUpdated(CommentaryUpdatedEvent event) {
        try {
            Map<String, Object> msg = new LinkedHashMap<>();
            msg.put("type", "commentary");
            msg.put("seq", event.seq());
            msg.put("matchId", event.matchId());
            msg.put("commentary", event.commentary());
            msg.put("author", event.author());
            realtimeEventBus.publish(event.matchId(), "commentary", null, objectMapper.writeValueAsString(msg));
        } catch (Exception e) {
            log.error("Failed broadcasting commentary seq={} for match {}: {}", event.seq(), event.matchId(), e.getMessage());
        }
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onMatchStatusUpdated(MatchStatusUpdatedEvent event) {
        try {
            Map<String, Object> msg = new LinkedHashMap<>();
            msg.put("type", "match_status");
            msg.put("matchId", event.matchId());
            msg.put("status", event.status());
            msg.put("tossInfo", event.tossInfo());
            msg.put("venue", event.venue());
            msg.put("simulatorPaused", event.simulatorPaused());
            realtimeEventBus.publish(event.matchId(), "match_status", null, objectMapper.writeValueAsString(msg));
        } catch (Exception e) {
            log.error("Failed broadcasting match_status for match {}: {}", event.matchId(), e.getMessage());
        }
    }
}
