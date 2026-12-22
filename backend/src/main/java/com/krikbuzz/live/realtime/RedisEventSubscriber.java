package com.krikbuzz.live.realtime;

import com.krikbuzz.live.config.RedisConfig;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.redis.connection.Message;
import org.springframework.data.redis.connection.MessageListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.TextMessage;

import java.nio.charset.StandardCharsets;

@Component
@ConditionalOnProperty(name = "app.redis.enabled", havingValue = "true")
public class RedisEventSubscriber implements MessageListener {
    private static final Logger log = LoggerFactory.getLogger(RedisEventSubscriber.class);

    private final SessionRegistry sessionRegistry;
    private final ObjectMapper objectMapper;

    public RedisEventSubscriber(SessionRegistry sessionRegistry, ObjectMapper objectMapper) {
        this.sessionRegistry = sessionRegistry;
        this.objectMapper = objectMapper;
    }

    @Override
    public void onMessage(Message message, byte[] pattern) {
        String channel = new String(message.getChannel(), StandardCharsets.UTF_8);
        String body = new String(message.getBody(), StandardCharsets.UTF_8);
        String fallbackMatchId = channel.startsWith(RedisConfig.CHANNEL_PREFIX)
                ? channel.substring(RedisConfig.CHANNEL_PREFIX.length())
                : "demo";

        try {
            JsonNode envelope = objectMapper.readTree(body);
            String matchId = envelope.path("matchId").asText(fallbackMatchId);
            Integer seq = envelope.hasNonNull("seq") ? envelope.get("seq").asInt() : null;
            String payload = envelope.hasNonNull("payload") ? envelope.get("payload").asText() : body;
            sessionRegistry.fanOut(matchId, seq, new TextMessage(payload));
        } catch (Exception e) {
            log.warn("Failed to parse Redis envelope on {}: {}", channel, e.getMessage());
        }
    }
}
