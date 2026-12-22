package com.krikbuzz.live.realtime;

import com.krikbuzz.live.config.RedisConfig;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.socket.TextMessage;

import java.util.LinkedHashMap;
import java.util.Map;

@Service
@ConditionalOnProperty(name = "app.redis.enabled", havingValue = "true")
public class RedisRealtimeEventBus implements RealtimeEventBus {
    private static final Logger log = LoggerFactory.getLogger(RedisRealtimeEventBus.class);

    private final StringRedisTemplate redisTemplate;
    private final SessionRegistry sessionRegistry;
    private final ObjectMapper objectMapper;

    public RedisRealtimeEventBus(
            StringRedisTemplate redisTemplate,
            SessionRegistry sessionRegistry,
            ObjectMapper objectMapper
    ) {
        this.redisTemplate = redisTemplate;
        this.sessionRegistry = sessionRegistry;
        this.objectMapper = objectMapper;
    }

    @Override
    public void publish(String matchId, String eventType, Integer seqOrNull, String jsonPayload) {
        try {
            Map<String, Object> envelope = new LinkedHashMap<>();
            envelope.put("matchId", matchId);
            envelope.put("type", eventType);
            envelope.put("seq", seqOrNull);
            envelope.put("payload", jsonPayload);
            String message = objectMapper.writeValueAsString(envelope);
            redisTemplate.convertAndSend(RedisConfig.CHANNEL_PREFIX + matchId, message);
        } catch (Exception e) {
            log.warn("Redis publish failed for match {}, falling back to local fan-out: {}", matchId, e.getMessage());
            sessionRegistry.fanOut(matchId, seqOrNull, new TextMessage(jsonPayload));
        }
    }
}
