package com.krikbuzz.live;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.krikbuzz.live.match.BallIngestionService;
import com.krikbuzz.live.simulator.SimulateBallRequest;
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

import java.util.ArrayList;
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
        "spring.datasource.url=jdbc:h2:mem:ws_replay_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1",
        "app.simulator.enabled=false",
        "app.redis.enabled=false"
})
class WebSocketReplayIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private BallIngestionService ballIngestionService;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void replaysStrictlyAfterSinceStreamsLiveAndEnforcesSimulateRole() throws Exception {
        // 1. Ingest balls 1..5 before client connects
        for (int i = 1; i <= 5; i++) {
            var res = ballIngestionService.recordBall("demo", new SimulateBallRequest(
                    i % 2 == 0 ? 4 : 1, 0, "NONE", false, null, null, null));
            assertEquals(i, res.ball().seq());
        }

        // 2. Connect WS client with since=2
        BlockingQueue<JsonNode> received = new LinkedBlockingQueue<>();
        StandardWebSocketClient client = new StandardWebSocketClient();
        String url = "ws://localhost:" + port + "/ws?matchId=demo&since=2";
        WebSocketSession session = client.execute(new TextWebSocketHandler() {
            @Override
            protected void handleTextMessage(WebSocketSession s, TextMessage message) throws Exception {
                JsonNode node = objectMapper.readTree(message.getPayload());
                if ("ball".equals(node.path("type").asText())) {
                    received.offer(node);
                }
            }
        }, url).get(5, TimeUnit.SECONDS);

        try {
            // 3. Assert exact replay seq 3, 4, 5 (and NOT 1 or 2)
            List<Integer> replayedSeqs = new ArrayList<>();
            for (int i = 0; i < 3; i++) {
                JsonNode msg = received.poll(5, TimeUnit.SECONDS);
                assertNotNull(msg, "Expected replayed ball " + (3 + i));
                assertEquals("ball", msg.get("type").asText());
                assertEquals("demo", msg.get("matchId").asText());
                assertTrue(msg.has("ball") && msg.has("scorecard"));
                replayedSeqs.add(msg.get("seq").asInt());
            }
            assertEquals(List.of(3, 4, 5), replayedSeqs);

            // 4. Ingest balls 6 and 7 while connected
            ballIngestionService.recordBall("demo", new SimulateBallRequest(6, 0, "NONE", false, null, null, null));
            ballIngestionService.recordBall("demo", new SimulateBallRequest(0, 0, "NONE", true, "BOWLED", null, null));

            JsonNode m6 = received.poll(5, TimeUnit.SECONDS);
            JsonNode m7 = received.poll(5, TimeUnit.SECONDS);
            assertNotNull(m6);
            assertNotNull(m7);
            assertEquals(6, m6.get("seq").asInt());
            assertEquals(7, m7.get("seq").asInt());
            assertEquals(1, m7.get("scorecard").get("wickets").asInt());
            assertEquals(2, m7.get("scorecard").get("currentOver").asInt());

            // 5. Signup fan -> 403 on POST /api/matches/demo/simulate
            String fanEmail = "wsfan-" + UUID.randomUUID() + "@test.com";
            ResponseEntity<String> signupRes = restTemplate.postForEntity(
                    "/api/auth/signup",
                    Map.of("email", fanEmail, "password", "password123", "name", "WS Fan"),
                    String.class
            );
            assertEquals(HttpStatus.CREATED, signupRes.getStatusCode());
            String fanToken = objectMapper.readTree(signupRes.getBody()).get("token").asText();

            HttpHeaders fanHeaders = new HttpHeaders();
            fanHeaders.setBearerAuth(fanToken);
            fanHeaders.setContentType(MediaType.APPLICATION_JSON);
            ResponseEntity<String> fanSim = restTemplate.exchange(
                    "/api/matches/demo/simulate",
                    HttpMethod.POST,
                    new HttpEntity<>("{}", fanHeaders),
                    String.class
            );
            assertEquals(HttpStatus.FORBIDDEN, fanSim.getStatusCode());

            // 6. Login admin -> 201 on /simulate -> WS client receives seq 8
            ResponseEntity<String> adminRes = restTemplate.postForEntity(
                    "/api/auth/login",
                    Map.of("email", "admin@krikbuzz.live", "password", "AdminPassword123!"),
                    String.class
            );
            assertEquals(HttpStatus.OK, adminRes.getStatusCode());
            String adminToken = objectMapper.readTree(adminRes.getBody()).get("token").asText();

            HttpHeaders adminHeaders = new HttpHeaders();
            adminHeaders.setBearerAuth(adminToken);
            adminHeaders.setContentType(MediaType.APPLICATION_JSON);
            ResponseEntity<String> adminSim = restTemplate.exchange(
                    "/api/matches/demo/simulate",
                    HttpMethod.POST,
                    new HttpEntity<>("{\"runsBatter\":4,\"extraType\":\"NONE\"}", adminHeaders),
                    String.class
            );
            assertEquals(HttpStatus.CREATED, adminSim.getStatusCode());
            JsonNode simJson = objectMapper.readTree(adminSim.getBody());
            assertTrue(simJson.has("ball") && simJson.has("scorecard"));
            assertEquals(8, simJson.get("ball").get("seq").asInt());

            JsonNode m8 = received.poll(5, TimeUnit.SECONDS);
            assertNotNull(m8);
            assertEquals(8, m8.get("seq").asInt());
            assertEquals(4, m8.get("ball").get("runsBatter").asInt());
            assertNull(received.poll(300, TimeUnit.MILLISECONDS), "Expected zero duplicate ball events");
        } finally {
            session.close();
        }
    }
}
