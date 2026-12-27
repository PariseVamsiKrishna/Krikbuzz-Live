package com.krikbuzz.live;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:pred_chat_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1",
        "app.simulator.enabled=false",
        "app.redis.enabled=false",
        "app.llm.api-key="
})
class PredictionsAndChatContractTest {

    @LocalServerPort
    private int port;

    @Autowired
    private ObjectMapper objectMapper;

    private final HttpClient httpClient = HttpClient.newHttpClient();

    private HttpResponse<String> get(String path, String token) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).GET();
        if (token != null) b.header("Authorization", "Bearer " + token);
        return httpClient.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> post(String path, String token, Object body) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body)));
        if (token != null) b.header("Authorization", "Bearer " + token);
        return httpClient.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private String signup(String email, String name) throws Exception {
        HttpResponse<String> res = post("/api/auth/signup", null,
                Map.of("email", email, "password", "Password123!", "name", name));
        assertEquals(201, res.statusCode(), res.body());
        return objectMapper.readTree(res.body()).get("token").asText();
    }

    private String loginAdmin() throws Exception {
        HttpResponse<String> res = post("/api/auth/login", null,
                Map.of("email", "admin@krikbuzz.live", "password", "AdminPassword123!"));
        assertEquals(200, res.statusCode(), res.body());
        return objectMapper.readTree(res.body()).get("token").asText();
    }

    private String createLiveMatch(String adminToken) throws Exception {
        String matchId = "pc-" + UUID.randomUUID().toString().substring(0, 8);
        HttpResponse<String> res = post("/api/admin/matches", adminToken, Map.of(
                "id", matchId,
                "teamA", "India",
                "teamB", "Australia",
                "battingFirst", "India",
                "oversPerInnings", 5,
                "mode", "MANUAL",
                "status", "LIVE"
        ));
        assertEquals(201, res.statusCode(), res.body());
        return matchId;
    }

    @Test
    void predictionsEnforceValidationLockingDuplicatesAndScoreLeaderboardAfterOver() throws Exception {
        String adminToken = loginAdmin();
        String fan1Token = signup("pred1-" + UUID.randomUUID() + "@test.com", "Ravi");
        String fan2Token = signup("pred2-" + UUID.randomUUID() + "@test.com", "Priya");
        String matchId = createLiveMatch(adminToken);

        // Unauthenticated -> 401
        assertEquals(401, post("/api/matches/" + matchId + "/predictions", null,
                Map.of("innings", 1, "over", 2, "bucket", "6-10")).statusCode());

        // Invalid bucket -> 400
        assertEquals(400, post("/api/matches/" + matchId + "/predictions", fan1Token,
                Map.of("innings", 1, "over", 2, "bucket", "1-3")).statusCode());

        // Locked current over (1) -> 409
        assertEquals(409, post("/api/matches/" + matchId + "/predictions", fan1Token,
                Map.of("innings", 1, "over", 1, "bucket", "6-10")).statusCode());

        // Valid predictions for Over 2 (fan1 exact "6-10", fan2 adjacent "11+")
        assertEquals(201, post("/api/matches/" + matchId + "/predictions", fan1Token,
                Map.of("innings", 1, "over", 2, "bucket", "6-10")).statusCode());

        // Duplicate prediction -> 409
        assertEquals(409, post("/api/matches/" + matchId + "/predictions", fan1Token,
                Map.of("innings", 1, "over", 2, "bucket", "0-5")).statusCode());

        assertEquals(201, post("/api/matches/" + matchId + "/predictions", fan2Token,
                Map.of("innings", 1, "over", 2, "bucket", "11+")).statusCode());

        // Complete Over 1 (6 dots -> currentOver advances to 2)
        for (int i = 0; i < 6; i++) {
            assertEquals(201, post("/api/matches/" + matchId + "/simulate", adminToken,
                    Map.of("runsBatter", 0, "extraType", "NONE", "isWicket", false, "generateAiCommentary", false)).statusCode());
        }

        // Complete Over 2 with 8 runs (4 + 4 + 0 + 0 + 0 + 0 -> bucket "6-10")
        for (int r : new int[]{4, 4, 0, 0, 0, 0}) {
            assertEquals(201, post("/api/matches/" + matchId + "/simulate", adminToken,
                    Map.of("runsBatter", r, "extraType", "NONE", "isWicket", false, "generateAiCommentary", false)).statusCode());
        }

        // Public leaderboard should rank Ravi (#1, 10 pts) ahead of Priya (#2, 3 pts)
        HttpResponse<String> lbRes = get("/api/matches/" + matchId + "/leaderboard", null);
        assertEquals(200, lbRes.statusCode(), lbRes.body());
        JsonNode lb = objectMapper.readTree(lbRes.body()).get("leaderboard");
        assertEquals(2, lb.size());
        assertEquals("Ravi", lb.get(0).get("name").asText());
        assertEquals(10, lb.get(0).get("points").asInt());
        assertEquals(1, lb.get(0).get("rank").asInt());
        assertEquals("Priya", lb.get(1).get("name").asText());
        assertEquals(3, lb.get(1).get("points").asInt());
        assertEquals(2, lb.get(1).get("rank").asInt());

        // My predictions reflects scored status
        HttpResponse<String> mineRes = get("/api/matches/" + matchId + "/predictions/me", fan1Token);
        assertEquals(200, mineRes.statusCode(), mineRes.body());
        JsonNode mine = objectMapper.readTree(mineRes.body()).get("predictions");
        assertEquals(1, mine.size());
        assertTrue(mine.get(0).get("scored").asBoolean());
        assertEquals(10, mine.get(0).get("pointsAwarded").asInt());
    }

    @Test
    void chatEnforcesAuthValidationModerationAndRateLimit() throws Exception {
        String adminToken = loginAdmin();
        String fanToken = signup("chat-" + UUID.randomUUID() + "@test.com", "Kiran");
        String matchId = createLiveMatch(adminToken);

        // Unauthenticated POST -> 401
        assertEquals(401, post("/api/matches/" + matchId + "/chat", null,
                Map.of("text", "Hello!")).statusCode());

        // Empty -> 400
        assertEquals(400, post("/api/matches/" + matchId + "/chat", fanToken,
                Map.of("text", "   ")).statusCode());

        // Over 300 chars -> 400
        assertEquals(400, post("/api/matches/" + matchId + "/chat", fanToken,
                Map.of("text", "a".repeat(301))).statusCode());

        // Moderation block -> 422, not saved
        HttpResponse<String> blocked = post("/api/matches/" + matchId + "/chat", fanToken,
                Map.of("text", "you are a total asshole"));
        assertEquals(422, blocked.statusCode(), blocked.body());
        JsonNode blockedJson = objectMapper.readTree(blocked.body());
        assertEquals("Message blocked by moderation", blockedJson.get("error").asText());
        assertFalse(blockedJson.get("reason").asText().isBlank());

        // Blocked message already consumed 1 slot in the 5/10s sliding window (rate limit runs before moderation)
        for (int i = 1; i <= 4; i++) {
            HttpResponse<String> ok = post("/api/matches/" + matchId + "/chat", fanToken,
                    Map.of("text", "Shot #" + i));
            assertEquals(201, ok.statusCode(), ok.body());
        }

        HttpResponse<String> limited = post("/api/matches/" + matchId + "/chat", fanToken,
                Map.of("text", "Too fast!"));
        assertEquals(429, limited.statusCode(), limited.body());
        assertTrue(limited.headers().firstValue("Retry-After").isPresent());
        assertTrue(objectMapper.readTree(limited.body()).get("retryAfterSeconds").asInt() >= 1);

        // Public GET /chat returns the 4 allowed messages chronologically (blocked one NOT stored)
        HttpResponse<String> histRes = get("/api/matches/" + matchId + "/chat", null);
        assertEquals(200, histRes.statusCode(), histRes.body());
        JsonNode msgs = objectMapper.readTree(histRes.body()).get("messages");
        assertEquals(4, msgs.size());
        assertEquals("Shot #1", msgs.get(0).get("text").asText());
        assertEquals("Shot #4", msgs.get(3).get("text").asText());
        assertEquals("Kiran", msgs.get(0).get("userName").asText());
    }

    @Test
    void chatRejectsCompletedMatchesWithConflict() throws Exception {
        String adminToken = loginAdmin();
        String fanToken = signup("chat-done-" + UUID.randomUUID() + "@test.com", "Meera");
        String matchId = createLiveMatch(adminToken);

        HttpRequest patchReq = HttpRequest.newBuilder(
                        URI.create("http://localhost:" + port + "/api/admin/matches/" + matchId))
                .header("Content-Type", "application/json")
                .header("Authorization", "Bearer " + adminToken)
                .method("PATCH", HttpRequest.BodyPublishers.ofString(
                        objectMapper.writeValueAsString(Map.of("status", "COMPLETED"))))
                .build();
        HttpResponse<String> patchRes = httpClient.send(patchReq, HttpResponse.BodyHandlers.ofString());
        assertEquals(200, patchRes.statusCode(), patchRes.body());

        HttpResponse<String> chatRes = post("/api/matches/" + matchId + "/chat", fanToken,
                Map.of("text", "GG!"));
        assertEquals(409, chatRes.statusCode(), chatRes.body());
    }
}
