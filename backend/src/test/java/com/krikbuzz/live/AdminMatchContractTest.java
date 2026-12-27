package com.krikbuzz.live;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.*;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.URI;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:admin_match_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1",
        "app.simulator.enabled=false",
        "app.redis.enabled=false"
})
class AdminMatchContractTest {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private ObjectMapper objectMapper;

    private final HttpClient httpClient = HttpClient.newHttpClient();

    private HttpHeaders jsonAuthHeaders(String token) {
        HttpHeaders h = new HttpHeaders();
        h.setBearerAuth(token);
        h.setContentType(MediaType.APPLICATION_JSON);
        return h;
    }

    private HttpResponse<String> patchJson(String path, String token, Object body) throws Exception {
        HttpRequest req = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .header("Authorization", "Bearer " + token)
                .header("Content-Type", "application/json")
                .method("PATCH", HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body)))
                .build();
        return httpClient.send(req, HttpResponse.BodyHandlers.ofString());
    }

    @Test
    void enforcesAdminOnlyRoleAndBroadcastsManualMatchBallAndCommentary() throws Exception {
        // 1. Signup fan & login admin
        String fanEmail = "admin-test-fan-" + UUID.randomUUID() + "@test.com";
        ResponseEntity<String> fanSignup = restTemplate.postForEntity(
                "/api/auth/signup",
                Map.of("email", fanEmail, "password", "password123", "name", "Fan User"),
                String.class
        );
        assertEquals(HttpStatus.CREATED, fanSignup.getStatusCode());
        String fanToken = objectMapper.readTree(fanSignup.getBody()).get("token").asText();

        ResponseEntity<String> adminLogin = restTemplate.postForEntity(
                "/api/auth/login",
                Map.of("email", "admin@krikbuzz.live", "password", "AdminPassword123!"),
                String.class
        );
        assertEquals(HttpStatus.OK, adminLogin.getStatusCode());
        String adminToken = objectMapper.readTree(adminLogin.getBody()).get("token").asText();

        HttpHeaders fanHeaders = jsonAuthHeaders(fanToken);
        HttpHeaders adminHeaders = jsonAuthHeaders(adminToken);

        // 2. Fan gets 403 on all admin routes + /simulate
        assertEquals(HttpStatus.FORBIDDEN, restTemplate.exchange(
                "/api/admin/matches", HttpMethod.GET,
                new HttpEntity<>(fanHeaders),
                String.class).getStatusCode());
        assertEquals(HttpStatus.FORBIDDEN, restTemplate.exchange(
                "/api/admin/matches", HttpMethod.POST,
                new HttpEntity<>(Map.of("id", "blocked", "teamA", "India", "teamB", "England"), fanHeaders),
                String.class).getStatusCode());
        assertEquals(403, patchJson("/api/admin/matches/demo", fanToken,
                Map.of("status", "LIVE", "simulatorPaused", true)).statusCode());
        assertEquals(HttpStatus.FORBIDDEN, restTemplate.exchange(
                "/api/matches/demo/simulate", HttpMethod.POST,
                new HttpEntity<>("{}", fanHeaders),
                String.class).getStatusCode());
        assertEquals(403, patchJson("/api/admin/matches/demo/balls/1/commentary", fanToken,
                Map.of("commentary", "Blocked")).statusCode());

        // 3. Admin creates a new MANUAL match 'test-final'
        Map<String, Object> createPayload = Map.ofEntries(
                Map.entry("id", "test-final"),
                Map.entry("teamA", "India"),
                Map.entry("teamB", "Pakistan"),
                Map.entry("battingFirst", "India"),
                Map.entry("oversPerInnings", 20),
                Map.entry("venue", "Narendra Modi Stadium, Ahmedabad"),
                Map.entry("tossInfo", "India won the toss and opted to bat"),
                Map.entry("mode", "MANUAL"),
                Map.entry("scheduledAt", "2026-12-22T14:00:00Z"),
                Map.entry("teamASquad", List.of("R. Sharma", "V. Kohli", "S. Yadav")),
                Map.entry("teamBSquad", List.of("B. Azam", "M. Rizwan", "S. Afridi")),
                Map.entry("teamARoles", Map.of("R. Sharma", "BATTER", "V. Kohli", "BATTER", "S. Yadav", "ALL_ROUNDER")),
                Map.entry("teamBRoles", Map.of("B. Azam", "BATTER", "M. Rizwan", "WICKET_KEEPER", "S. Afridi", "BOWLER"))
        );
        ResponseEntity<String> createRes = restTemplate.exchange(
                "/api/admin/matches", HttpMethod.POST,
                new HttpEntity<>(createPayload, adminHeaders),
                String.class
        );
        assertEquals(HttpStatus.CREATED, createRes.getStatusCode());
        JsonNode createdMatch = objectMapper.readTree(createRes.getBody()).get("match");
        assertEquals("test-final", createdMatch.get("id").asText());
        assertEquals("MANUAL", createdMatch.get("mode").asText());
        assertTrue(createdMatch.get("simulatorPaused").asBoolean());
        assertEquals("2026-12-22T14:00:00Z", createdMatch.get("scheduledAt").asText());
        assertEquals("BOWLER", createdMatch.get("teamBRoles").get("S. Afridi").asText());
        assertEquals("WICKET_KEEPER", createdMatch.get("teamBRoles").get("M. Rizwan").asText());

        // Toss update before balls are bowled switches battingFirst cleanly
        HttpResponse<String> tossRes = patchJson("/api/admin/matches/test-final", adminToken,
                Map.of("battingFirst", "Pakistan", "tossInfo", "Pakistan won the toss and chose to bat"));
        assertEquals(200, tossRes.statusCode());
        assertEquals("Pakistan", objectMapper.readTree(tossRes.body()).get("match").get("battingTeam").asText());
        // Restore India batting first for the rest of the contract assertions
        assertEquals(200, patchJson("/api/admin/matches/test-final", adminToken,
                Map.of("battingFirst", "India")).statusCode());

        // Duplicate id -> 409 Conflict
        assertEquals(HttpStatus.CONFLICT, restTemplate.exchange(
                "/api/admin/matches", HttpMethod.POST,
                new HttpEntity<>(createPayload, adminHeaders),
                String.class).getStatusCode());

        // Visible in GET /api/matches
        ResponseEntity<String> listRes = restTemplate.getForEntity("/api/matches", String.class);
        assertEquals(HttpStatus.OK, listRes.getStatusCode());
        assertTrue(listRes.getBody().contains("test-final"));

        // 4. Connect WS client to /ws?matchId=test-final&since=0
        BlockingQueue<JsonNode> wsEvents = new LinkedBlockingQueue<>();
        WebSocketSession session = new StandardWebSocketClient().execute(new TextWebSocketHandler() {
            @Override
            protected void handleTextMessage(WebSocketSession s, TextMessage message) throws Exception {
                wsEvents.offer(objectMapper.readTree(message.getPayload()));
            }
        }, "ws://localhost:" + port + "/ws?matchId=test-final&since=0").get(5, TimeUnit.SECONDS);

        try {
            // 5. Post a manual ball with custom commentary via /api/matches/test-final/simulate
            Map<String, Object> ballPayload = Map.of(
                    "runsBatter", 4,
                    "runsExtras", 0,
                    "extraType", "NONE",
                    "isWicket", false,
                    "batterName", "V. Kohli",
                    "nonStriker", "R. Sharma",
                    "bowlerName", "S. Afridi",
                    "commentary", "Cracking cover drive through the gap for four!",
                    "generateAiCommentary", false
            );
            ResponseEntity<String> ballRes = restTemplate.exchange(
                    "/api/matches/test-final/simulate", HttpMethod.POST,
                    new HttpEntity<>(ballPayload, adminHeaders),
                    String.class
            );
            assertEquals(HttpStatus.CREATED, ballRes.getStatusCode());
            JsonNode ballJson = objectMapper.readTree(ballRes.getBody());
            assertEquals(1, ballJson.get("ball").get("seq").asInt());
            assertEquals(4, ballJson.get("scorecard").get("runs").asInt());
            assertEquals("0.1", ballJson.get("scorecard").get("overs").asText());
            assertEquals("Cracking cover drive through the gap for four!", ballJson.get("ball").get("aiCommentary").asText());
            assertEquals("R. Sharma", ballJson.get("ball").get("nonStriker").asText());

            JsonNode wsBall = wsEvents.poll(5, TimeUnit.SECONDS);
            assertNotNull(wsBall);
            assertEquals("ball", wsBall.get("type").asText());
            assertEquals(1, wsBall.get("seq").asInt());
            assertEquals("Cracking cover drive through the gap for four!", wsBall.get("ball").get("aiCommentary").asText());

            // 6. Update commentary via PATCH /api/admin/matches/test-final/balls/1/commentary
            HttpResponse<String> commRes = patchJson("/api/admin/matches/test-final/balls/1/commentary", adminToken,
                    Map.of("commentary", "Edited live: sublime timing from Kohli!"));
            assertEquals(200, commRes.statusCode());
            assertEquals("Edited live: sublime timing from Kohli!", objectMapper.readTree(commRes.body()).get("commentary").asText());

            JsonNode wsComm = wsEvents.poll(5, TimeUnit.SECONDS);
            assertNotNull(wsComm);
            assertEquals("commentary", wsComm.get("type").asText());
            assertEquals(1, wsComm.get("seq").asInt());
            assertEquals("Edited live: sublime timing from Kohli!", wsComm.get("commentary").asText());
            assertEquals("admin", wsComm.get("author").asText());
        } finally {
            session.close();
        }
    }

    @Test
    void firstInningsCompletesOnlyAfterDesignatedLegalOversAndSwitchesToSecondInnings() throws Exception {
        ResponseEntity<String> adminLogin = restTemplate.postForEntity(
                "/api/auth/login",
                Map.of("email", "admin@krikbuzz.live", "password", "AdminPassword123!"),
                String.class
        );
        assertEquals(HttpStatus.OK, adminLogin.getStatusCode());
        String adminToken = objectMapper.readTree(adminLogin.getBody()).get("token").asText();
        HttpHeaders adminHeaders = jsonAuthHeaders(adminToken);

        ResponseEntity<String> createRes = restTemplate.exchange(
                "/api/admin/matches", HttpMethod.POST,
                new HttpEntity<>(Map.of(
                        "id", "one-over-test",
                        "teamA", "India",
                        "teamB", "Pakistan",
                        "battingFirst", "India",
                        "oversPerInnings", 1,
                        "mode", "MANUAL"
                ), adminHeaders),
                String.class
        );
        assertEquals(HttpStatus.CREATED, createRes.getStatusCode());

        // 5 legal balls (2 runs each = 10) + 1 WIDE (1 extra) => still Innings 1 at 0.5 overs
        for (int i = 0; i < 5; i++) {
            ResponseEntity<String> r = restTemplate.exchange(
                    "/api/matches/one-over-test/simulate", HttpMethod.POST,
                    new HttpEntity<>(Map.of("runsBatter", 2, "extraType", "NONE", "isWicket", false), adminHeaders),
                    String.class
            );
            assertEquals(HttpStatus.CREATED, r.getStatusCode());
            assertEquals(1, objectMapper.readTree(r.getBody()).get("scorecard").get("innings").asInt());
        }
        ResponseEntity<String> wideRes = restTemplate.exchange(
                "/api/matches/one-over-test/simulate", HttpMethod.POST,
                new HttpEntity<>(Map.of("runsBatter", 0, "runsExtras", 1, "extraType", "WIDE", "isWicket", false), adminHeaders),
                String.class
        );
        assertEquals(HttpStatus.CREATED, wideRes.getStatusCode());
        JsonNode afterWide = objectMapper.readTree(wideRes.getBody()).get("scorecard");
        assertEquals(1, afterWide.get("innings").asInt());
        assertEquals("0.5", afterWide.get("overs").asText());
        assertEquals(11, afterWide.get("runs").asInt());

        // 6th legal ball (4 runs => total 15) completes Innings 1 and emits fresh Innings 2 scorecard
        ResponseEntity<String> lastBall = restTemplate.exchange(
                "/api/matches/one-over-test/simulate", HttpMethod.POST,
                new HttpEntity<>(Map.of("runsBatter", 4, "extraType", "NONE", "isWicket", false), adminHeaders),
                String.class
        );
        assertEquals(HttpStatus.CREATED, lastBall.getStatusCode());
        JsonNode doneJson = objectMapper.readTree(lastBall.getBody());
        assertEquals(15, doneJson.get("ball").get("score").get("runs").asInt());
        assertEquals("1.0", doneJson.get("ball").get("score").get("overs").asText());
        assertEquals(2, doneJson.get("scorecard").get("innings").asInt());
        assertEquals("Pakistan", doneJson.get("scorecard").get("battingTeam").asText());
        assertEquals(0, doneJson.get("scorecard").get("runs").asInt());
        assertEquals("0.0", doneJson.get("scorecard").get("overs").asText());
        assertEquals(16, doneJson.get("scorecard").get("target").asInt());

        // Pakistan chases 16 with three sixes (18/0) => COMPLETED with winner result
        for (int i = 0; i < 3; i++) {
            ResponseEntity<String> r = restTemplate.exchange(
                    "/api/matches/one-over-test/simulate", HttpMethod.POST,
                    new HttpEntity<>(Map.of("runsBatter", 6, "extraType", "NONE", "isWicket", false), adminHeaders),
                    String.class
            );
            assertEquals(HttpStatus.CREATED, r.getStatusCode());
        }

        ResponseEntity<String> publicList = restTemplate.getForEntity("/api/matches", String.class);
        assertEquals(HttpStatus.OK, publicList.getStatusCode());
        JsonNode publicMatches = objectMapper.readTree(publicList.getBody()).get("matches");
        JsonNode finished = null;
        for (JsonNode m : publicMatches) {
            if ("one-over-test".equals(m.get("id").asText())) finished = m;
        }
        assertNotNull(finished);
        assertEquals("COMPLETED", finished.get("status").asText());
        assertEquals("Pakistan won by 10 wickets", finished.get("result").asText());

        // GET /api/admin/matches returns only UPCOMING/LIVE and excludes completed 'one-over-test'
        ResponseEntity<String> adminList = restTemplate.exchange(
                "/api/admin/matches", HttpMethod.GET,
                new HttpEntity<>(adminHeaders),
                String.class
        );
        assertEquals(HttpStatus.OK, adminList.getStatusCode());
        JsonNode adminMatches = objectMapper.readTree(adminList.getBody()).get("matches");
        for (JsonNode m : adminMatches) {
            String status = m.get("status").asText();
            assertTrue("UPCOMING".equals(status) || "LIVE".equals(status),
                    "Admin endpoint must exclude completed matches, found: " + status);
            assertNotEquals("one-over-test", m.get("id").asText());
        }

        // Verify completed match moved to completed_matches table via paginated category API
        ResponseEntity<String> completedPage = restTemplate.getForEntity(
                "/api/matches/category/completed?page=0&size=5", String.class);
        assertEquals(HttpStatus.OK, completedPage.getStatusCode());
        JsonNode cp = objectMapper.readTree(completedPage.getBody());
        assertEquals("completed", cp.get("category").asText());
        assertTrue(cp.get("totalElements").asLong() >= 1);
        assertTrue(cp.get("matches").toString().contains("one-over-test"));

        // Create UPCOMING match -> lands in upcoming_matches -> toss moves it to live_matches
        ResponseEntity<String> upRes = restTemplate.exchange(
                "/api/admin/matches", HttpMethod.POST,
                new HttpEntity<>(Map.of(
                        "id", "cat-flow-test",
                        "teamA", "England",
                        "teamB", "Australia",
                        "battingFirst", "England",
                        "oversPerInnings", 5,
                        "mode", "MANUAL",
                        "status", "UPCOMING"
                ), adminHeaders),
                String.class
        );
        assertEquals(HttpStatus.CREATED, upRes.getStatusCode());
        JsonNode upPage = objectMapper.readTree(restTemplate.getForEntity(
                "/api/matches/category/upcoming?page=0&size=5", String.class).getBody());
        assertTrue(upPage.get("matches").toString().contains("cat-flow-test"));

        assertEquals(200, patchJson("/api/admin/matches/cat-flow-test", adminToken,
                Map.of("status", "LIVE", "battingFirst", "Australia", "tossInfo", "Australia chose to bat")).statusCode());
        JsonNode upAfterToss = objectMapper.readTree(restTemplate.getForEntity(
                "/api/matches/category/upcoming?page=0&size=5", String.class).getBody());
        assertFalse(upAfterToss.get("matches").toString().contains("cat-flow-test"));
        JsonNode liveAfterToss = objectMapper.readTree(restTemplate.getForEntity(
                "/api/matches/category/live?page=0&size=1", String.class).getBody());
        assertEquals(1, liveAfterToss.get("size").asInt());
        assertTrue(liveAfterToss.get("counts").get("live").asLong() >= 1);

        // Invalid category -> 400
        assertEquals(HttpStatus.BAD_REQUEST, restTemplate.getForEntity(
                "/api/matches/category/invalid", String.class).getStatusCode());
    }

    @Test
    void fullStatsAndScorecardExposeBothInningsAndStoreHighlights() throws Exception {
        ResponseEntity<String> adminLogin = restTemplate.postForEntity(
                "/api/auth/login",
                Map.of("email", "admin@krikbuzz.live", "password", "AdminPassword123!"),
                String.class
        );
        assertEquals(HttpStatus.OK, adminLogin.getStatusCode());
        String adminToken = objectMapper.readTree(adminLogin.getBody()).get("token").asText();
        HttpHeaders adminHeaders = jsonAuthHeaders(adminToken);

        ResponseEntity<String> createRes = restTemplate.exchange(
                "/api/admin/matches", HttpMethod.POST,
                new HttpEntity<>(Map.of(
                        "id", "stats-highlights-test",
                        "teamA", "India",
                        "teamB", "Australia",
                        "battingFirst", "India",
                        "oversPerInnings", 4,
                        "mode", "MANUAL"
                ), adminHeaders),
                String.class
        );
        assertEquals(HttpStatus.CREATED, createRes.getStatusCode());

        // 16 sixes (96) + 1 four (100) by V. Kohli -> HALF_CENTURY, CENTURY, SIX, FOUR
        for (int i = 0; i < 16; i++) {
            restTemplate.exchange(
                    "/api/matches/stats-highlights-test/simulate", HttpMethod.POST,
                    new HttpEntity<>(Map.of("runsBatter", 6, "extraType", "NONE", "isWicket", false,
                            "batterName", "V. Kohli", "bowlerName", "M. Starc"), adminHeaders),
                    String.class
            );
        }
        restTemplate.exchange(
                "/api/matches/stats-highlights-test/simulate", HttpMethod.POST,
                new HttpEntity<>(Map.of("runsBatter", 4, "extraType", "NONE", "isWicket", false,
                        "batterName", "V. Kohli", "bowlerName", "M. Starc"), adminHeaders),
                String.class
        );
        // 1 CAUGHT out + 1 BOWLED out (ball 18 & 19)
        restTemplate.exchange(
                "/api/matches/stats-highlights-test/simulate", HttpMethod.POST,
                new HttpEntity<>(Map.of("runsBatter", 0, "extraType", "NONE", "isWicket", true,
                        "wicketType", "CAUGHT", "batterName", "V. Kohli", "bowlerName", "P. Cummins"), adminHeaders),
                String.class
        );
        restTemplate.exchange(
                "/api/matches/stats-highlights-test/simulate", HttpMethod.POST,
                new HttpEntity<>(Map.of("runsBatter", 0, "extraType", "NONE", "isWicket", true,
                        "wicketType", "BOWLED", "batterName", "R. Sharma", "bowlerName", "P. Cummins"), adminHeaders),
                String.class
        );
        // Finish remaining 5 legal balls of innings 1 as dots (24 legal balls = 4 overs)
        for (int i = 0; i < 5; i++) {
            restTemplate.exchange(
                    "/api/matches/stats-highlights-test/simulate", HttpMethod.POST,
                    new HttpEntity<>(Map.of("runsBatter", 0, "extraType", "NONE", "isWicket", false,
                            "batterName", "S. Yadav", "bowlerName", "P. Cummins"), adminHeaders),
                    String.class
            );
        }
        // Innings 2: Australia scores 4 + 1 wide, then mark match COMPLETED
        restTemplate.exchange(
                "/api/matches/stats-highlights-test/simulate", HttpMethod.POST,
                new HttpEntity<>(Map.of("runsBatter", 4, "extraType", "NONE", "isWicket", false,
                        "batterName", "T. Head", "bowlerName", "J. Bumrah"), adminHeaders),
                String.class
        );
        restTemplate.exchange(
                "/api/matches/stats-highlights-test/simulate", HttpMethod.POST,
                new HttpEntity<>(Map.of("runsBatter", 0, "runsExtras", 1, "extraType", "WIDE", "isWicket", false,
                        "batterName", "T. Head", "bowlerName", "J. Bumrah"), adminHeaders),
                String.class
        );
        assertEquals(200, patchJson("/api/admin/matches/stats-highlights-test", adminToken,
                Map.of("status", "COMPLETED")).statusCode());

        // Single JSON REST endpoint returns BOTH innings + categorized highlights
        ResponseEntity<String> statsRes = restTemplate.getForEntity("/api/matches/stats-highlights-test/stats", String.class);
        assertEquals(HttpStatus.OK, statsRes.getStatusCode());
        JsonNode stats = objectMapper.readTree(statsRes.getBody());
        assertEquals("COMPLETED", stats.get("status").asText());
        assertEquals(2, stats.get("innings").size());
        assertEquals("India", stats.get("innings").get(0).get("scorecard").get("battingTeam").asText());
        assertEquals(100, stats.get("innings").get(0).get("scorecard").get("runs").asInt());
        assertEquals(2, stats.get("innings").get(0).get("scorecard").get("wickets").asInt());
        assertEquals("Australia", stats.get("innings").get(1).get("scorecard").get("battingTeam").asText());
        assertEquals(5, stats.get("innings").get(1).get("scorecard").get("runs").asInt());
        assertEquals(1, stats.get("innings").get(1).get("extras").asInt());

        JsonNode cats = stats.get("highlightsByCategory");
        assertEquals(1, cats.get("halfCenturies").size());
        assertEquals(1, cats.get("centuries").size());
        assertEquals(1, cats.get("catchOuts").size());
        assertEquals(2, cats.get("wickets").size());
        assertEquals(18, cats.get("boundaries").size()); // 16 sixes + 2 fours across both innings

        // /scorecard alias returns the identical structure and 404 on unknown match
        ResponseEntity<String> scRes = restTemplate.getForEntity("/api/matches/stats-highlights-test/scorecard", String.class);
        assertEquals(HttpStatus.OK, scRes.getStatusCode());
        assertEquals(stats, objectMapper.readTree(scRes.getBody()));
        assertEquals(HttpStatus.NOT_FOUND, restTemplate.getForEntity("/api/matches/no-such-match/stats", String.class).getStatusCode());
    }
}
