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
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentSkipListMap;

@Component
public class BallReplayCache {
    private static final Logger log = LoggerFactory.getLogger(BallReplayCache.class);
    public static final int MAX_BALLS_PER_MATCH = 300;

    private final Map<String, ConcurrentSkipListMap<Integer, TextMessage>> cache = new ConcurrentHashMap<>();
    private final Map<String, Map<Integer, String>> pendingCommentary = new ConcurrentHashMap<>();
    private final Set<String> knownEmptyMatches = ConcurrentHashMap.newKeySet();
    private final ObjectMapper objectMapper;

    public BallReplayCache(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public synchronized void markKnownEmpty(String matchId) {
        if (matchId == null || matchId.isBlank()) return;
        if (!hasMatch(matchId)) {
            knownEmptyMatches.add(matchId);
        }
    }

    public boolean isKnownEmpty(String matchId) {
        return matchId != null && knownEmptyMatches.contains(matchId);
    }

    public synchronized void put(String matchId, int seq, TextMessage message) {
        if (matchId == null || message == null || seq <= 0) return;
        knownEmptyMatches.remove(matchId);
        Map<Integer, String> pending = pendingCommentary.get(matchId);
        String earlyCommentary = pending != null ? pending.remove(seq) : null;
        if (pending != null && pending.isEmpty()) {
            pendingCommentary.remove(matchId);
        }
        TextMessage finalMsg = earlyCommentary != null ? patchCommentary(message, matchId, seq, earlyCommentary) : message;

        ConcurrentSkipListMap<Integer, TextMessage> bySeq =
                cache.computeIfAbsent(matchId, k -> new ConcurrentSkipListMap<>());
        bySeq.put(seq, finalMsg);
        while (bySeq.size() > MAX_BALLS_PER_MATCH) {
            var evicted = bySeq.pollFirstEntry();
            if (evicted != null && pending != null) {
                pending.remove(evicted.getKey());
            }
        }
    }

    public boolean hasMatch(String matchId) {
        ConcurrentSkipListMap<Integer, TextMessage> bySeq = cache.get(matchId);
        return bySeq != null && !bySeq.isEmpty();
    }

    public record CachedBall(int seq, TextMessage message) {}

    public List<TextMessage> getSince(String matchId, int since) {
        List<CachedBall> entries = getEntriesSince(matchId, since);
        return entries == null ? null : entries.stream().map(CachedBall::message).toList();
    }

    /**
     * Returns cached (seq, message) entries strictly with seq > since in ascending order,
     * or null when the cache cannot guarantee a gap-free replay (caller falls back to DB).
     */
    public List<CachedBall> getEntriesSince(String matchId, int since) {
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
        List<CachedBall> result = new ArrayList<>();
        int expectedSeq = since + 1;
        for (Map.Entry<Integer, TextMessage> entry : bySeq.tailMap(since, false).entrySet()) {
            int seq = entry.getKey();
            if (seq != expectedSeq) {
                return null; // gap detected; caller falls back to DB
            }
            result.add(new CachedBall(seq, entry.getValue()));
            expectedSeq++;
        }
        return result;
    }

    public synchronized void updateCommentary(String matchId, int seq, String commentary) {
        if (matchId == null || seq <= 0 || commentary == null) return;
        ConcurrentSkipListMap<Integer, TextMessage> bySeq = cache.get(matchId);
        if (bySeq != null && bySeq.containsKey(seq)) {
            bySeq.computeIfPresent(seq, (k, existing) -> patchCommentary(existing, matchId, seq, commentary));
            return;
        }
        // Commentary arrived before BallEventBroadcastListener.put; stash only for not-yet-cached seqs
        if (bySeq != null && !bySeq.isEmpty() && seq <= bySeq.lastKey()) {
            return;
        }
        Map<Integer, String> pending = pendingCommentary.computeIfAbsent(matchId, k -> new ConcurrentHashMap<>());
        if (pending.size() < MAX_BALLS_PER_MATCH) {
            pending.put(seq, commentary);
        }
    }

    private TextMessage patchCommentary(TextMessage existing, String matchId, int seq, String commentary) {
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
    }

    public synchronized void evict(String matchId) {
        cache.remove(matchId);
        pendingCommentary.remove(matchId);
        knownEmptyMatches.remove(matchId);
    }

    public int cachedCount(String matchId) {
        ConcurrentSkipListMap<Integer, TextMessage> bySeq = cache.get(matchId);
        return bySeq == null ? 0 : bySeq.size();
    }
}
