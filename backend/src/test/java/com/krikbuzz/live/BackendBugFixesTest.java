package com.krikbuzz.live;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.krikbuzz.live.entity.Ball;
import com.krikbuzz.live.entity.Match;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.repository.MatchRepository;
import com.krikbuzz.live.security.JwtService;
import com.krikbuzz.live.service.RateLimitService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.support.TransactionTemplate;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:bug_fixes_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1",
        "app.simulator.enabled=false",
        "app.redis.enabled=false"
})
class BackendBugFixesTest {

    @LocalServerPort
    private int port;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private MatchRepository matchRepository;

    @Autowired
    private BallRepository ballRepository;

    @Autowired
    private TransactionTemplate txTemplate;

    private final HttpClient httpClient = HttpClient.newHttpClient();

    private HttpResponse<String> send(String method, String path, String token, Object body) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path));
        if (token != null) b.header("Authorization", "Bearer " + token);
        if (body != null) {
            b.header("Content-Type", "application/json");
            b.method(method, HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body)));
        } else {
            b.method(method, HttpRequest.BodyPublishers.noBody());
        }
        return httpClient.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private String loginAdmin() throws Exception {
        HttpResponse<String> res = send("POST", "/api/auth/login", null,
                Map.of("email", "admin@krikbuzz.live", "password", "AdminPassword123!"));
        assertEquals(200, res.statusCode(), res.body());
        return objectMapper.readTree(res.body()).get("token").asText();
    }

    @Test
    void rejectsBallOnCompletedMatchAndProtectsFinalizedLeagueStandings() throws Exception {
        String adminToken = loginAdmin();
        String leagueId = "lg-" + UUID.randomUUID().toString().substring(0, 8);
        String matchId = "fx-" + UUID.randomUUID().toString().substring(0, 8);

        assertEquals(201, send("POST", "/api/admin/leagues", adminToken,
                Map.of("id", leagueId, "name", "Fix League", "format", "T20")).statusCode());
        assertEquals(201, send("POST", "/api/admin/matches", adminToken, Map.of(
                "id", matchId, "teamA", "India", "teamB", "England",
                "battingFirst", "India", "oversPerInnings", 2, "mode", "MANUAL", "leagueId", leagueId
        )).statusCode());

        // Bug #4: 0-ball match marked COMPLETED without resultType must NOT record a fake TIE
        assertEquals(200, send("PATCH", "/api/admin/matches/" + matchId, adminToken,
                Map.of("status", "COMPLETED")).statusCode());
        JsonNode emptyStandings = objectMapper.readTree(
                send("GET", "/api/leagues/" + leagueId, null, null).body()).get("standings");
        assertEquals(0, emptyStandings.size());

        // Bug #1: recording a ball on a COMPLETED match returns 409 and does not resurrect it
        assertEquals(409, send("POST", "/api/matches/" + matchId + "/simulate", adminToken,
                Map.of("runsBatter", 4, "extraType", "NONE", "isWicket", false)).statusCode());
        assertEquals("COMPLETED", matchRepository.findById(matchId).orElseThrow().getStatus());
        assertEquals(0, matchRepository.findById(matchId).orElseThrow().getLastSeq());

        // Setting explicit NR records standings once, then blocks mutation back to LIVE / other resultType
        assertEquals(200, send("PATCH", "/api/admin/matches/" + matchId, adminToken,
                Map.of("status", "COMPLETED", "resultType", "NR")).statusCode());
        JsonNode standings = objectMapper.readTree(
                send("GET", "/api/leagues/" + leagueId, null, null).body()).get("standings");
        assertEquals(2, standings.size());
        assertEquals(1, standings.get(0).get("nr").asInt());
        assertEquals(409, send("PATCH", "/api/admin/matches/" + matchId, adminToken,
                Map.of("status", "LIVE")).statusCode());
        assertEquals(409, send("PATCH", "/api/admin/matches/" + matchId, adminToken,
                Map.of("resultType", "DRAW")).statusCode());
    }

    @Test
    void capsSinceZeroBallReplayAt500WithAccurateBaselineScore() throws Exception {
        String matchId = "cap-" + UUID.randomUUID().toString().substring(0, 8);
        Match m = new Match(matchId, "India", "Australia", "LIVE", (short) 1, 87, 1, 520, Instant.now());
        matchRepository.save(m);

        List<Ball> batch = new ArrayList<>(520);
        for (int seq = 1; seq <= 520; seq++) {
            Ball b = new Ball();
            b.setMatchId(matchId);
            b.setMatchCycle(1);
            b.setSeq(seq);
            b.setInnings((short) 1);
            b.setOverNumber(((seq - 1) / 6) + 1);
            b.setBallInOver(((seq - 1) % 6) + 1);
            b.setLegal(true);
            b.setRunsBatter(1);
            b.setRunsExtras(0);
            b.setExtraType("NONE");
            b.setWicket(false);
            b.setBatterName("V. Kohli");
            b.setBowlerName("P. Cummins");
            b.setCreatedAt(Instant.now());
            batch.add(b);
        }
        ballRepository.saveAll(batch);

        HttpResponse<String> res = send("GET", "/api/matches/" + matchId + "/balls?since=0", null, null);
        assertEquals(200, res.statusCode(), res.body());
        JsonNode balls = objectMapper.readTree(res.body()).get("balls");
        assertEquals(500, balls.size());
        assertEquals(21, balls.get(0).get("seq").asInt());
        assertEquals(21, balls.get(0).get("score").get("runs").asInt());
        assertEquals(520, balls.get(499).get("seq").asInt());
        assertEquals(520, balls.get(499).get("score").get("runs").asInt());
    }

    @Test
    void jwtServiceRejectsBlankShortAndLegacySecrets() {
        assertThrows(IllegalStateException.class, () -> new JwtService("", 24));
        assertThrows(IllegalStateException.class, () -> new JwtService("too-short-secret", 24));
        assertThrows(IllegalStateException.class,
                () -> new JwtService("krikbuzz-live-dev-secret-key-please-override-in-production-2026", 24));
    }

    @Test
    void scoresTruncatedFinalOverPredictionsAndRecordsCaughtBehindAsCatchOut() throws Exception {
        String adminToken = loginAdmin();
        String fanEmail = "trunc-" + UUID.randomUUID() + "@test.com";
        String fanToken = objectMapper.readTree(send("POST", "/api/auth/signup", null,
                Map.of("email", fanEmail, "password", "Password123!", "name", "TruncFan")).body()).get("token").asText();
        String matchId = "tr-" + UUID.randomUUID().toString().substring(0, 8);

        assertEquals(201, send("POST", "/api/admin/matches", adminToken, Map.of(
                "id", matchId, "teamA", "India", "teamB", "Pakistan",
                "battingFirst", "India", "oversPerInnings", 2, "mode", "MANUAL", "status", "LIVE"
        )).statusCode());

        // Predict Over 2 bucket 0-5 (exact when Innings 1 ends early on all-out? Wait: end Innings 1 in Over 1 with 10 runs,
        // predict Over 2 of Innings 1, then chase target 11 in Over 2? Even simpler: predict Over 2 of Innings 1 = 0-5,
        // bowl 10 wickets across Over 1 (6 dots) + Over 2 (4 dots) so Innings 1 ends truncated at 1.4!)
        assertEquals(201, send("POST", "/api/matches/" + matchId + "/predictions", fanToken,
                Map.of("innings", 1, "over", 2, "bucket", "0-5")).statusCode());

        // Over 1: 6 wickets (all dots)
        for (int i = 0; i < 6; i++) {
            assertEquals(201, send("POST", "/api/matches/" + matchId + "/simulate", adminToken,
                    Map.of("runsBatter", 0, "extraType", "NONE", "isWicket", true, "wicketType", "CAUGHT_BEHIND", "generateAiCommentary", false)).statusCode());
        }
        // Over 2: 4 wickets (all dots -> 10 wickets, truncated at 1.4 overs)
        for (int i = 0; i < 4; i++) {
            assertEquals(201, send("POST", "/api/matches/" + matchId + "/simulate", adminToken,
                    Map.of("runsBatter", 0, "extraType", "NONE", "isWicket", true, "wicketType", "CAUGHT_BEHIND", "generateAiCommentary", false)).statusCode());
        }

        // Bug #12: truncated Over 2 prediction scored (+10 pts)
        JsonNode lb = objectMapper.readTree(
                send("GET", "/api/matches/" + matchId + "/leaderboard", null, null).body()).get("leaderboard");
        assertEquals(1, lb.size());
        assertEquals("TruncFan", lb.get(0).get("name").asText());
        assertEquals(10, lb.get(0).get("points").asInt());

        // Bug #11: CAUGHT_BEHIND counted under catchOuts
        JsonNode catchOuts = objectMapper.readTree(
                send("GET", "/api/matches/" + matchId + "/stats", null, null).body())
                .get("highlightsByCategory").get("catchOuts");
        assertEquals(10, catchOuts.size());
    }

    @Test
    void validatesBallInputsTeamWidthsEmailLengthOverLabelsAndPreservesAdminCommentary() throws Exception {
        String adminToken = loginAdmin();

        // >255-char email rejected with 400 (not 409)
        String longEmail = "a".repeat(250) + "@test.com";
        assertEquals(400, send("POST", "/api/auth/signup", null,
                Map.of("email", longEmail, "password", "Password123!", "name", "Long")).statusCode());

        // 70-char team name succeeds after V8 widens batting_team/bowling_team to VARCHAR(80)
        String longTeamA = "A".repeat(70);
        String matchId = "val-" + UUID.randomUUID().toString().substring(0, 8);
        assertEquals(201, send("POST", "/api/admin/matches", adminToken, Map.of(
                "id", matchId, "teamA", longTeamA, "teamB", "Team B",
                "battingFirst", longTeamA, "oversPerInnings", 2, "mode", "MANUAL", "status", "LIVE"
        )).statusCode());

        // Invalid extraType and batter runs on WIDE rejected with 400
        assertEquals(400, send("POST", "/api/matches/" + matchId + "/simulate", adminToken,
                Map.of("runsBatter", 0, "extraType", "WD", "isWicket", false)).statusCode());
        assertEquals(400, send("POST", "/api/matches/" + matchId + "/simulate", adminToken,
                Map.of("runsBatter", 4, "extraType", "WIDE", "isWicket", false)).statusCode());

        // Valid opening ball gets over label "0.1" (not "1.1") in AskMatchService fallback
        assertEquals(201, send("POST", "/api/matches/" + matchId + "/simulate", adminToken,
                Map.of("runsBatter", 1, "extraType", "NONE", "isWicket", false, "generateAiCommentary", false)).statusCode());
        String recent = objectMapper.readTree(send("POST", "/api/matches/" + matchId + "/ask", adminToken,
                Map.of("question", "What happened on the last ball?")).body()).get("answer").asText();
        assertTrue(recent.contains("0.1"), recent);
        assertFalse(recent.contains("1.1"), recent);

        // Conditional AI commentary update must not overwrite existing admin commentary
        assertEquals(200, send("PATCH", "/api/admin/matches/" + matchId + "/balls/1/commentary", adminToken,
                Map.of("commentary", "Admin live line")).statusCode());
        int updated = txTemplate.execute(s ->
                ballRepository.setAiCommentaryIfBlank(matchId, 1, "Late AI line"));
        assertEquals(0, updated);
        assertEquals("Admin live line", ballRepository.findByMatchIdAndSeq(matchId, 1).orElseThrow().getAiCommentary());

        // Local RateLimitService handles >500 keys concurrently without throwing
        RateLimitService rl = new RateLimitService(null, false);
        for (int i = 0; i < 600; i++) {
            assertTrue(rl.checkChatLimit(matchId, UUID.randomUUID()).allowed());
        }
    }
}
