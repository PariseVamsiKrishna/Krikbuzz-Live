package com.krikbuzz.live;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.krikbuzz.live.entity.League;
import com.krikbuzz.live.entity.LeagueStanding;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.repository.LeagueRepository;
import com.krikbuzz.live.repository.LeagueStandingRepository;
import com.krikbuzz.live.repository.MatchRepository;
import com.krikbuzz.live.service.LeagueService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.*;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:league_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1",
        "app.simulator.enabled=false",
        "app.redis.enabled=false"
})
class LeagueContractTest {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private LeagueRepository leagueRepository;

    @Autowired
    private LeagueStandingRepository standingRepository;

    @Autowired
    private MatchRepository matchRepository;

    @Autowired
    private BallRepository ballRepository;

    @Autowired
    private LeagueService leagueService;

    private final HttpClient httpClient = HttpClient.newHttpClient();

    private HttpHeaders authHeaders(String token) {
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
    void enforcesAdminUpdatesStandingsWithPctAndCleansUpExpiredLeagues() throws Exception {
        String fanEmail = "league-fan-" + UUID.randomUUID() + "@test.com";
        String fanToken = objectMapper.readTree(restTemplate.postForEntity(
                "/api/auth/signup",
                Map.of("email", fanEmail, "password", "password123", "name", "Fan"),
                String.class).getBody()).get("token").asText();
        String adminToken = objectMapper.readTree(restTemplate.postForEntity(
                "/api/auth/login",
                Map.of("email", "admin@krikbuzz.live", "password", "AdminPassword123!"),
                String.class).getBody()).get("token").asText();

        // 1. Fan cannot create or update leagues
        assertEquals(HttpStatus.FORBIDDEN, restTemplate.exchange(
                "/api/admin/leagues", HttpMethod.POST,
                new HttpEntity<>(Map.of("name", "Blocked"), authHeaders(fanToken)),
                String.class).getStatusCode());
        assertEquals(403, patchJson("/api/admin/leagues/wtc-test", fanToken, Map.of("status", "COMPLETED")).statusCode());

        // 2. Admin creates WTC league (12/6/4/4)
        ResponseEntity<String> createLeagueRes = restTemplate.exchange(
                "/api/admin/leagues", HttpMethod.POST,
                new HttpEntity<>(Map.of("id", "wtc-test", "name", "World Test Championship", "format", "WTC"), authHeaders(adminToken)),
                String.class);
        assertEquals(HttpStatus.CREATED, createLeagueRes.getStatusCode());

        // 3. Create 2 matches in wtc-test
        assertEquals(HttpStatus.CREATED, restTemplate.exchange(
                "/api/admin/matches", HttpMethod.POST,
                new HttpEntity<>(Map.of(
                        "id", "wtc-m1", "teamA", "India", "teamB", "Australia",
                        "battingFirst", "India", "oversPerInnings", 1, "mode", "MANUAL", "leagueId", "wtc-test"
                ), authHeaders(adminToken)), String.class).getStatusCode());
        assertEquals(HttpStatus.CREATED, restTemplate.exchange(
                "/api/admin/matches", HttpMethod.POST,
                new HttpEntity<>(Map.of(
                        "id", "wtc-m2", "teamA", "India", "teamB", "Australia",
                        "battingFirst", "Australia", "oversPerInnings", 1, "mode", "MANUAL", "leagueId", "wtc-test"
                ), authHeaders(adminToken)), String.class).getStatusCode());

        // Complete m1: India 10 runs vs Australia 4 runs -> India wins (12 pts)
        for (int i = 0; i < 5; i++) {
            restTemplate.exchange("/api/matches/wtc-m1/simulate", HttpMethod.POST,
                    new HttpEntity<>(Map.of("runsBatter", 2, "extraType", "NONE", "isWicket", false), authHeaders(adminToken)), String.class);
        }
        restTemplate.exchange("/api/matches/wtc-m1/simulate", HttpMethod.POST,
                new HttpEntity<>(Map.of("runsBatter", 0, "extraType", "NONE", "isWicket", false), authHeaders(adminToken)), String.class);
        restTemplate.exchange("/api/matches/wtc-m1/simulate", HttpMethod.POST,
                new HttpEntity<>(Map.of("runsBatter", 4, "extraType", "NONE", "isWicket", false), authHeaders(adminToken)), String.class);
        for (int i = 0; i < 5; i++) {
            restTemplate.exchange("/api/matches/wtc-m1/simulate", HttpMethod.POST,
                    new HttpEntity<>(Map.of("runsBatter", 0, "extraType", "NONE", "isWicket", false), authHeaders(adminToken)), String.class);
        }

        // Mark m2 as DRAW (4 pts each)
        assertEquals(200, patchJson("/api/admin/matches/wtc-m2", adminToken,
                Map.of("status", "COMPLETED", "resultType", "DRAW")).statusCode());

        // 4. Verify GET /api/leagues/wtc-test returns standings sorted by PCT desc
        ResponseEntity<String> detailRes = restTemplate.getForEntity("/api/leagues/wtc-test", String.class);
        assertEquals(HttpStatus.OK, detailRes.getStatusCode());
        JsonNode detail = objectMapper.readTree(detailRes.getBody());
        assertEquals(2, detail.get("matches").size());
        JsonNode standings = detail.get("standings");
        assertEquals(2, standings.size());

        JsonNode first = standings.get(0);
        assertEquals(1, first.get("rank").asInt());
        assertEquals("India", first.get("team").asText());
        assertEquals(2, first.get("matches").asInt());
        assertEquals(1, first.get("won").asInt());
        assertEquals(0, first.get("lost").asInt());
        assertEquals(1, first.get("drawn").asInt());
        assertEquals(16, first.get("points").asInt());
        assertEquals(66.667, first.get("pct").asDouble(), 0.001);

        JsonNode second = standings.get(1);
        assertEquals(2, second.get("rank").asInt());
        assertEquals("Australia", second.get("team").asText());
        assertEquals(4, second.get("points").asInt());
        assertEquals(16.667, second.get("pct").asDouble(), 0.001);

        // 5. Mark league completed > 1 year ago -> hidden on GET and wiped by cleanup job
        assertEquals(200, patchJson("/api/admin/leagues/wtc-test", adminToken, Map.of("status", "COMPLETED")).statusCode());
        League l = leagueRepository.findById("wtc-test").orElseThrow();
        l.setCompletedAt(Instant.now().minus(400, ChronoUnit.DAYS));
        leagueRepository.save(l);

        assertFalse(restTemplate.getForEntity("/api/leagues", String.class).getBody().contains("wtc-test"));
        assertEquals(HttpStatus.NOT_FOUND, restTemplate.getForEntity("/api/leagues/wtc-test", String.class).getStatusCode());

        int deleted = leagueService.cleanupExpiredLeagues();
        assertEquals(1, deleted);
        assertFalse(leagueRepository.existsById("wtc-test"));
        assertFalse(matchRepository.existsById("wtc-m1"));
        assertEquals(0, ballRepository.countByMatchId("wtc-m1"));
    }

    @Test
    void sortsTiedPctByPointsDescAndSerializesConcurrentCompletionsAndSkipsReactivatedCleanup() throws Exception {
        String adminToken = objectMapper.readTree(restTemplate.postForEntity(
                "/api/auth/login",
                Map.of("email", "admin@krikbuzz.live", "password", "AdminPassword123!"),
                String.class).getBody()).get("token").asText();

        // 1. Tied PCT (50.0%) must sort by points DESC, not points ASC
        String sortLeagueId = "sort-" + UUID.randomUUID().toString().substring(0, 8);
        assertEquals(HttpStatus.CREATED, restTemplate.exchange(
                "/api/admin/leagues", HttpMethod.POST,
                new HttpEntity<>(Map.of("id", sortLeagueId, "name", "Sort League", "format", "T20"), authHeaders(adminToken)),
                String.class).getStatusCode());
        LeagueStanding alpha = new LeagueStanding(sortLeagueId, "Alpha");
        alpha.setMatchesPlayed(2);
        alpha.setWon(1);
        alpha.setLost(1);
        alpha.setPoints(2);
        alpha.setPct(50.0);
        LeagueStanding beta = new LeagueStanding(sortLeagueId, "Beta");
        beta.setMatchesPlayed(4);
        beta.setWon(2);
        beta.setLost(2);
        beta.setPoints(4);
        beta.setPct(50.0);
        standingRepository.saveAll(List.of(alpha, beta));

        JsonNode sorted = objectMapper.readTree(
                restTemplate.getForEntity("/api/leagues/" + sortLeagueId, String.class).getBody()).get("standings");
        assertEquals("Beta", sorted.get(0).get("team").asText());
        assertEquals(4, sorted.get(0).get("points").asInt());
        assertEquals("Alpha", sorted.get(1).get("team").asText());
        assertEquals(2, sorted.get(1).get("points").asInt());

        // 2. Concurrent match completions sharing a team must not lose updates or throw PK violations
        String concLeagueId = "conc-" + UUID.randomUUID().toString().substring(0, 8);
        assertEquals(HttpStatus.CREATED, restTemplate.exchange(
                "/api/admin/leagues", HttpMethod.POST,
                new HttpEntity<>(Map.of("id", concLeagueId, "name", "Concurrent League", "format", "T20"), authHeaders(adminToken)),
                String.class).getStatusCode());
        String m1 = "cm1-" + UUID.randomUUID().toString().substring(0, 6);
        String m2 = "cm2-" + UUID.randomUUID().toString().substring(0, 6);
        for (List<String> spec : List.of(List.of(m1, "Australia"), List.of(m2, "England"))) {
            assertEquals(HttpStatus.CREATED, restTemplate.exchange(
                    "/api/admin/matches", HttpMethod.POST,
                    new HttpEntity<>(Map.of(
                            "id", spec.get(0), "teamA", "India", "teamB", spec.get(1),
                            "battingFirst", "India", "oversPerInnings", 2, "mode", "MANUAL", "leagueId", concLeagueId
                    ), authHeaders(adminToken)), String.class).getStatusCode());
        }

        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch go = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> f1 = pool.submit(() -> {
                ready.countDown();
                go.await(5, TimeUnit.SECONDS);
                return patchJson("/api/admin/matches/" + m1, adminToken,
                        Map.of("status", "COMPLETED", "resultType", "NR")).statusCode();
            });
            Future<Integer> f2 = pool.submit(() -> {
                ready.countDown();
                go.await(5, TimeUnit.SECONDS);
                return patchJson("/api/admin/matches/" + m2, adminToken,
                        Map.of("status", "COMPLETED", "resultType", "NR")).statusCode();
            });
            assertTrue(ready.await(5, TimeUnit.SECONDS));
            go.countDown();
            assertEquals(200, f1.get(10, TimeUnit.SECONDS));
            assertEquals(200, f2.get(10, TimeUnit.SECONDS));
        } finally {
            pool.shutdownNow();
        }

        JsonNode concStandings = objectMapper.readTree(
                restTemplate.getForEntity("/api/leagues/" + concLeagueId, String.class).getBody()).get("standings");
        JsonNode india = null;
        for (JsonNode row : concStandings) {
            if ("India".equals(row.get("team").asText())) india = row;
        }
        assertNotNull(india);
        assertEquals(2, india.get("matches").asInt());
        assertEquals(2, india.get("nr").asInt());
        assertEquals(2, india.get("points").asInt());

        // 3. Re-activated league with old completedAt is never deleted by cleanup
        League activeOld = leagueRepository.findById(sortLeagueId).orElseThrow();
        activeOld.setStatus("ACTIVE");
        activeOld.setCompletedAt(Instant.now().minus(400, ChronoUnit.DAYS));
        leagueRepository.save(activeOld);
        leagueService.cleanupExpiredLeagues();
        assertTrue(leagueRepository.existsById(sortLeagueId));
    }
}
