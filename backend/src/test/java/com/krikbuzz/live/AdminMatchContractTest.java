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
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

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
        Map<String, Object> createPayload = Map.of(
                "id", "test-final",
                "teamA", "India",
                "teamB", "Pakistan",
                "battingFirst", "India",
                "oversPerInnings", 20,
                "venue", "Narendra Modi Stadium, Ahmedabad",
                "tossInfo", "India won the toss and opted to bat",
                "mode", "MANUAL",
                "teamASquad", List.of("R. Sharma", "V. Kohli", "S. Yadav"),
                "teamBSquad", List.of("B. Azam", "M. Rizwan", "S. Afridi")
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
}
