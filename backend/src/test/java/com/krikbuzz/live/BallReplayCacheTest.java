package com.krikbuzz.live;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.krikbuzz.live.realtime.BallReplayCache;
import org.junit.jupiter.api.Test;
import org.springframework.web.socket.TextMessage;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class BallReplayCacheTest {

    private final ObjectMapper mapper = new ObjectMapper();

    private TextMessage ballMsg(int seq, String commentary) {
        return new TextMessage("{\"type\":\"ball\",\"seq\":" + seq
                + ",\"commentary\":\"" + commentary
                + "\",\"ball\":{\"seq\":" + seq + ",\"commentary\":\"" + commentary + "\",\"aiCommentary\":\"" + commentary + "\"}}");
    }

    @Test
    void servesOrderedReplayPatchesCommentaryEnforcesCapAndEvictsOnEnd() throws Exception {
        BallReplayCache cache = new BallReplayCache(mapper);
        assertNull(cache.getSince("m1", 0));

        cache.put("m1", 1, ballMsg(1, "Four"));
        cache.put("m1", 2, ballMsg(2, "Single"));
        cache.put("m1", 3, ballMsg(3, "Six"));

        assertTrue(cache.hasMatch("m1"));
        List<TextMessage> from1 = cache.getSince("m1", 1);
        assertNotNull(from1);
        assertEquals(2, from1.size());
        assertEquals(2, mapper.readTree(from1.get(0).getPayload()).get("seq").asInt());
        assertEquals(3, mapper.readTree(from1.get(1).getPayload()).get("seq").asInt());
        assertEquals(List.of(), cache.getSince("m1", 3));

        // Commentary edit updates cached ball in place
        cache.updateCommentary("m1", 2, "Updated live line");
        JsonNode patched = mapper.readTree(cache.getSince("m1", 1).get(0).getPayload());
        assertEquals("Updated live line", patched.get("commentary").asText());
        assertEquals("Updated live line", patched.get("ball").get("aiCommentary").asText());

        // Cap at MAX_BALLS_PER_MATCH forces DB fallback for older seqs
        for (int seq = 4; seq <= BallReplayCache.MAX_BALLS_PER_MATCH + 5; seq++) {
            cache.put("m1", seq, ballMsg(seq, "Run"));
        }
        assertEquals(BallReplayCache.MAX_BALLS_PER_MATCH, cache.cachedCount("m1"));
        assertNull(cache.getSince("m1", 0));
        assertNull(cache.getSince("m1", 2));
        assertNotNull(cache.getSince("m1", 5));
        assertEquals(BallReplayCache.MAX_BALLS_PER_MATCH, cache.getSince("m1", 5).size());

        // Eviction removes match memory cleanly on COMPLETED
        cache.evict("m1");
        assertFalse(cache.hasMatch("m1"));
        assertNull(cache.getSince("m1", 5));

        // Bug #8: commentary arriving before put() is retained and applied immediately when put() runs
        cache.updateCommentary("m2", 1, "Early AI line");
        cache.put("m2", 1, ballMsg(1, ""));
        JsonNode early = mapper.readTree(cache.getSince("m2", 0).get(0).getPayload());
        assertEquals("Early AI line", early.get("commentary").asText());
        assertEquals("Early AI line", early.get("ball").get("aiCommentary").asText());
    }
}
