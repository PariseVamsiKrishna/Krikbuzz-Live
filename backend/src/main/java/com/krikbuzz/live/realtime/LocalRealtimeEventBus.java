package com.krikbuzz.live.realtime;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;
import org.springframework.web.socket.TextMessage;

@Service
@ConditionalOnProperty(name = "app.redis.enabled", havingValue = "false", matchIfMissing = true)
public class LocalRealtimeEventBus implements RealtimeEventBus {
    private final SessionRegistry sessionRegistry;

    public LocalRealtimeEventBus(SessionRegistry sessionRegistry) {
        this.sessionRegistry = sessionRegistry;
    }

    @Override
    public void publish(String matchId, String eventType, Integer seqOrNull, String jsonPayload) {
        sessionRegistry.fanOut(matchId, seqOrNull, new TextMessage(jsonPayload));
    }
}
