package com.krikbuzz.live.realtime;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.krikbuzz.live.common.events.BallRecordedEvent;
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

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onBallRecorded(BallRecordedEvent event) {
        try {
            Map<String, Object> msg = new LinkedHashMap<>();
            msg.put("type", "ball");
            msg.put("seq", event.seq());
            msg.put("matchId", event.matchId());
            msg.put("ball", event.ball());
            msg.put("scorecard", event.scorecard());
            String json = objectMapper.writeValueAsString(msg);
            realtimeEventBus.publish(event.matchId(), "ball", event.seq(), json);
        } catch (Exception e) {
            log.error("Failed broadcasting ball seq={} for match {}: {}", event.seq(), event.matchId(), e.getMessage());
        }
    }
}
