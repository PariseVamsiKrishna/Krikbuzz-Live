package com.krikbuzz.live;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.krikbuzz.live.dto.SimulateBallRequest;
import com.krikbuzz.live.entity.Match;
import com.krikbuzz.live.repository.MatchRepository;
import com.krikbuzz.live.service.BallIngestionService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import java.net.URI;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:ws_auth_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1",
        "ws.require-auth=true",
        "app.simulator.enabled=false",
        "app.redis.enabled=false"
})
class WebSocketAuthIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private MatchRepository matchRepository;

    @Autowired
    private BallIngestionService ballIngestionService;

    @Test
    void enforcesJwtOnUpgradeAndRestrictsOriginsAndStreamsFlatBallFields() throws Exception {
        StandardWebSocketClient client = new StandardWebSocketClient();
        TextWebSocketHandler noop = new TextWebSocketHandler();

        // Missing token -> rejected with 401
        Exception missingEx = assertThrows(Exception.class, () ->
                client.execute(noop, "ws://localhost:" + port + "/ws?matchId=demo").get(5, TimeUnit.SECONDS));
        assertTrue(missingEx.toString().contains("401"), "Expected 401 rejection, got: " + missingEx);

        // Invalid token -> rejected with 401
        Exception invalidEx = assertThrows(Exception.class, () ->
                client.execute(noop, "ws://localhost:" + port + "/ws?matchId=demo&token=invalid").get(5, TimeUnit.SECONDS));
        assertTrue(invalidEx.toString().contains("401"), "Expected 401 rejection, got: " + invalidEx);

        // Valid login JWT
        ResponseEntity<String> loginRes = restTemplate.postForEntity(
                "/api/auth/login",
                Map.of("email", "admin@krikbuzz.live", "password", "AdminPassword123!"),
                String.class
        );
        assertEquals(HttpStatus.OK, loginRes.getStatusCode());
        String token = objectMapper.readTree(loginRes.getBody()).get("token").asText();

        // Disallowed Origin -> rejected with 403
        WebSocketHttpHeaders badOrigin = new WebSocketHttpHeaders();
        badOrigin.setOrigin("https://evil.example");
        Exception originEx = assertThrows(Exception.class, () ->
                client.execute(noop, badOrigin, URI.create("ws://localhost:" + port + "/ws?matchId=demo&token=" + token))
                        .get(5, TimeUnit.SECONDS));
        assertTrue(originEx.toString().contains("403"), "Expected 403 origin rejection, got: " + originEx);

        // Second match for isolation check
        matchRepository.save(new Match("match-b", "England", "Pakistan", "LIVE", (short) 1, 1, 1, 0, Instant.now()));

        BlockingQueue<JsonNode> demoEvents = new LinkedBlockingQueue<>();
        BlockingQueue<JsonNode> matchBEvents = new LinkedBlockingQueue<>();
        WebSocketHttpHeaders allowedOrigin = new WebSocketHttpHeaders();
        allowedOrigin.setOrigin("http://localhost:3000");

        WebSocketSession sDemo = client.execute(new TextWebSocketHandler() {
            @Override
            protected void handleTextMessage(WebSocketSession s, TextMessage message) throws Exception {
                demoEvents.offer(objectMapper.readTree(message.getPayload()));
            }
        }, allowedOrigin, URI.create("ws://localhost:" + port + "/ws?matchId=demo&since=0&token=" + token)).get(5, TimeUnit.SECONDS);

        WebSocketSession sB = client.execute(new TextWebSocketHandler() {
            @Override
            protected void handleTextMessage(WebSocketSession s, TextMessage message) throws Exception {
                matchBEvents.offer(objectMapper.readTree(message.getPayload()));
            }
        }, allowedOrigin, URI.create("ws://localhost:" + port + "/ws?matchId=match-b&since=0&token=" + token)).get(5, TimeUnit.SECONDS);

        try {
            ballIngestionService.recordBall("demo", new SimulateBallRequest(4, 0, "NONE", false, null, null, null));

            JsonNode ball = demoEvents.poll(5, TimeUnit.SECONDS);
            assertNotNull(ball);
            assertEquals("ball", ball.get("type").asText());
            assertEquals(1, ball.get("seq").asInt());
            assertEquals("demo", ball.get("matchId").asText());
            assertEquals(4, ball.get("runsBatter").asInt());
            assertEquals(0, ball.get("runsExtra").asInt());
            assertEquals("NONE", ball.get("extraType").asText());
            assertFalse(ball.get("isWicket").asBoolean());
            assertEquals(4, ball.get("score").get("runs").asInt());
            assertEquals("0.1", ball.get("score").get("overs").asText());
            assertTrue(ball.has("innings") && ball.has("over") && ball.has("ballInOver")
                    && ball.has("batter") && ball.has("nonStriker") && ball.has("bowler")
                    && ball.has("wicketType") && ball.has("playerOut") && ball.has("commentary"));

            assertNull(matchBEvents.poll(300, TimeUnit.MILLISECONDS), "match-b must not receive demo ball");
        } finally {
            sDemo.close();
            sB.close();
        }
    }
}
