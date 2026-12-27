package com.krikbuzz.live;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.krikbuzz.live.service.AskMatchService;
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
        "spring.datasource.url=jdbc:h2:mem:ai_summary_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1",
        "app.simulator.enabled=false",
        "app.redis.enabled=false",
        "app.llm.api-key="
})
class AiAndInningsSummaryContractTest {

    @LocalServerPort
    private int port;

    @Autowired
    private ObjectMapper objectMapper;

    private final HttpClient httpClient = HttpClient.newHttpClient();

    private HttpResponse<String> post(String path, String token, Object body) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body)));
        if (token != null) b.header("Authorization", "Bearer " + token);
        return httpClient.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> get(String path) throws Exception {
        return httpClient.send(
                HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).GET().build(),
                HttpResponse.BodyHandlers.ofString());
    }

    @Test
    void askAnswersGroundedFromDbRefusesOutOfScopeAndCreatesInningsSummary() throws Exception {
        String adminToken = objectMapper.readTree(post("/api/auth/login", null,
                Map.of("email", "admin@krikbuzz.live", "password", "AdminPassword123!")).body()).get("token").asText();
        String fanToken = objectMapper.readTree(post("/api/auth/signup", null,
                Map.of("email", "ai-" + UUID.randomUUID() + "@test.com", "password", "Password123!", "name", "AI Fan")).body()).get("token").asText();
        String matchId = "ai-" + UUID.randomUUID().toString().substring(0, 8);

        assertEquals(201, post("/api/admin/matches", adminToken, Map.of(
                "id", matchId, "teamA", "India", "teamB", "Australia",
                "battingFirst", "India", "oversPerInnings", 1, "mode", "MANUAL", "status", "LIVE"
        )).statusCode());

        // Complete 1-over innings: Kohli scores 10 (6 + 4), Sharma scores 1, Starc takes 1 wicket
        Object[][] balls = {
                {"V. Kohli", "M. Starc", 6, false},
                {"V. Kohli", "M. Starc", 4, false},
                {"V. Kohli", "M. Starc", 0, true},
                {"R. Sharma", "M. Starc", 1, false},
                {"S. Gill", "M. Starc", 0, false},
                {"S. Gill", "M. Starc", 0, false}
        };
        for (Object[] row : balls) {
            assertEquals(201, post("/api/matches/" + matchId + "/simulate", adminToken, Map.of(
                    "batterName", row[0], "bowlerName", row[1], "runsBatter", row[2],
                    "extraType", "NONE", "isWicket", row[3], "generateAiCommentary", false
            )).statusCode());
        }

        // Auth & validation
        assertEquals(401, post("/api/matches/" + matchId + "/ask", null, Map.of("question", "Who is top scorer?")).statusCode());
        assertEquals(400, post("/api/matches/" + matchId + "/ask", fanToken, Map.of("question", "   ")).statusCode());

        // Top scorer grounded in DB (ignores spoofed client matchContext)
        String topAns = objectMapper.readTree(post("/api/matches/" + matchId + "/ask", fanToken, Map.of(
                "question", "Who is the top scorer?",
                "matchContext", Map.of("fake", "999 runs by Ghost")
        )).body()).get("answer").asText();
        assertTrue(topAns.contains("V. Kohli"), topAns);
        assertTrue(topAns.contains("10"), topAns);
        assertFalse(topAns.contains("Ghost"), topAns);

        // Best bowling figures
        String bowlAns = objectMapper.readTree(post("/api/matches/" + matchId + "/ask", fanToken,
                Map.of("question", "Who has the best bowling figures?")).body()).get("answer").asText();
        assertTrue(bowlAns.contains("M. Starc"), bowlAns);
        assertTrue(bowlAns.contains("1/11"), bowlAns);

        // Sixes & recent catch-up
        String sixAns = objectMapper.readTree(post("/api/matches/" + matchId + "/ask", fanToken,
                Map.of("question", "How many sixes in this innings?")).body()).get("answer").asText();
        assertTrue(sixAns.contains("1 six"), sixAns);

        String recentAns = objectMapper.readTree(post("/api/matches/" + matchId + "/ask", fanToken,
                Map.of("question", "What happened in the last few balls?")).body()).get("answer").asText();
        assertTrue(recentAns.contains("11/1"), recentAns);

        // Out-of-scope refusal
        String weatherAns = objectMapper.readTree(post("/api/matches/" + matchId + "/ask", fanToken,
                Map.of("question", "What is the weather at the stadium?")).body()).get("answer").asText();
        assertEquals(AskMatchService.REFUSAL, weatherAns);

        // Winner question before match completion must refuse (never guess a winner)
        String preWinnerAns = objectMapper.readTree(post("/api/matches/" + matchId + "/ask", fanToken,
                Map.of("question", "Who won the match?")).body()).get("answer").asText();
        assertEquals(AskMatchService.REFUSAL, preWinnerAns);

        // G2: Async innings summary persists 3 highlights and surfaces via GET /api/matches
        long deadline = System.currentTimeMillis() + 5000;
        JsonNode summaries = null;
        while (System.currentTimeMillis() < deadline) {
            JsonNode matches = objectMapper.readTree(get("/api/matches").body()).get("matches");
            for (JsonNode m : matches) {
                if (matchId.equals(m.get("id").asText()) && m.get("inningsSummaries").size() > 0) {
                    summaries = m.get("inningsSummaries");
                    break;
                }
            }
            if (summaries != null) break;
            Thread.sleep(100);
        }
        assertNotNull(summaries, "Expected persisted innings summary after innings end");
        assertEquals(1, summaries.get(0).get("innings").asInt());
        assertEquals(3, summaries.get(0).get("highlights").size());
        assertTrue(summaries.get(0).get("highlights").get(0).asText().contains("11/1"));
    }
}
