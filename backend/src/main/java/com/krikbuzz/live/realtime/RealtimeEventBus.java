package com.krikbuzz.live.realtime;

public interface RealtimeEventBus {
    void publish(String matchId, String eventType, Integer seqOrNull, String jsonPayload);
}
