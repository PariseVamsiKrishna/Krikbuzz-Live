package com.krikbuzz.live;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.krikbuzz.live.entity.League;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.repository.LeagueRepository;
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
import java.util.Map;
import java.util.UUID;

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
}
