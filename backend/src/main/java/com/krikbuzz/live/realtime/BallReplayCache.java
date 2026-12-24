package com.krikbuzz.live.realtime;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.TextMessage;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentSkipListMap;

@Component
public class BallReplayCache {
    private static final Logger log = LoggerFactory.getLogger(BallReplayCache.class);
    public static final int MAX_BALLS_PER_MATCH = 300;

    private final Map<String, ConcurrentSkipListMap<Integer, TextMessage>> cache = new ConcurrentHashMap<>();
    private final ObjectMapper objectMapper;

    public BallReplayCache(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public void put(String matchId, int seq, TextMessage message) {
        if (matchId == null || message == null || seq <= 0) return;
        ConcurrentSkipListMap<Integer, TextMessage> bySeq =
                cache.computeIfAbsent(matchId, k -> new ConcurrentSkipListMap<>());
        bySeq.put(seq, message);
        while (bySeq.size() > MAX_BALLS_PER_MATCH) {
            bySeq.pollFirstEntry();
        }
    }

    public boolean hasMatch(String matchId) {
        ConcurrentSkipListMap<Integer, TextMessage> bySeq = cache.get(matchId);
        return bySeq != null && !bySeq.isEmpty();
    }

    /**
     * Returns pre-serialized ball frames strictly with seq > since in ascending order,
     * or null when the cache cannot guarantee a gap-free replay (caller falls back to DB).
     */
    public List<TextMessage> getSince(String matchId, int since) {
        ConcurrentSkipListMap<Integer, TextMessage> bySeq = cache.get(matchId);
        if (bySeq == null || bySeq.isEmpty()) {
            return null;
        }
        int firstSeq = bySeq.firstKey();
        if (since == 0 && firstSeq != 1) {
            return null;
        }
        if (since > 0 && since < firstSeq - 1) {
            return null;
        }
        return new ArrayList<>(bySeq.tailMap(since, false).values());
    }

    public void updateCommentary(String matchId, int seq, String commentary) {
        ConcurrentSkipListMap<Integer, TextMessage> bySeq = cache.get(matchId);
        if (bySeq == null) return;
        bySeq.computeIfPresent(seq, (k, existing) -> {
            try {
                if (objectMapper.readTree(existing.getPayload()) instanceof ObjectNode root) {
                    root.put("commentary", commentary);
                    if (root.get("ball") instanceof ObjectNode ballNode) {
                        ballNode.put("commentary", commentary);
                        ballNode.put("aiCommentary", commentary);
                    }
                    return new TextMessage(objectMapper.writeValueAsString(root));
                }
            } catch (Exception e) {
                log.debug("Failed patching cached commentary for {} seq={}: {}", matchId, seq, e.getMessage());
            }
            return existing;
        });
    }

    public void evict(String matchId) {
        cache.remove(matchId);
    }

    public int cachedCount(String matchId) {
        ConcurrentSkipListMap<Integer, TextMessage> bySeq = cache.get(matchId);
        return bySeq == null ? 0 : bySeq.size();
    }
}
