package com.krikbuzz.live;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.krikbuzz.live.dto.BallDto;
import com.krikbuzz.live.dto.BallScorecardSnapshot;
import com.krikbuzz.live.entity.User;
import com.krikbuzz.live.realtime.BallEventBroadcastListener;
import com.krikbuzz.live.realtime.BallReplayCache;
import com.krikbuzz.live.realtime.BufferedWsSession;
import com.krikbuzz.live.realtime.LocalRealtimeEventBus;
import com.krikbuzz.live.realtime.MatchWebSocketHandler;
import com.krikbuzz.live.realtime.SessionRegistry;
import com.krikbuzz.live.repository.MatchRepository;
import com.krikbuzz.live.security.JwtService;
import com.krikbuzz.live.security.WsAuthHandshakeInterceptor;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.http.server.ServletServerHttpResponse;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketExtension;
import org.springframework.web.socket.WebSocketMessage;
import org.springframework.web.socket.WebSocketSession;

import java.io.IOException;
import java.lang.reflect.Proxy;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.Principal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.junit.jupiter.api.Assertions.*;

class WebSocketBehaviorTest {

    private final ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules();
    private final String jwtSecret = "test-jwt-secret-key-for-krikbuzz-live-ws-tests-2026-secure";

    private BallDto sampleBall(String matchId, int seq) {
        BallScorecardSnapshot score = new BallScorecardSnapshot(seq * 2, 0, "0." + seq, 12.0);
        return new BallDto(
                seq, matchId, 1, 1, seq, true, 2, 0, 2, "NONE",
                false, null, "Rohit Sharma", "Pat Cummins", null, score, Instant.now(),
                "ball", "Rohit Sharma", "Virat Kohli", "Pat Cummins", 0, null, score, null
        );
    }

    @Test
    void ballArrivingDuringReplayIsQueuedWithoutGapOrDuplicates() throws Exception {
        SessionRegistry registry = new SessionRegistry();
        try {
            List<String> received = Collections.synchronizedList(new ArrayList<>());
            CountDownLatch gotBall4 = new CountDownLatch(1);
            StubWebSocketSession raw = new StubWebSocketSession("s1", URI.create("ws://localhost/ws?matchId=demo&since=0")) {
                @Override
                public void sendMessage(WebSocketMessage<?> message) {
                    String payload = ((TextMessage) message).getPayload();
                    received.add(payload);
                    if (payload.contains("\"seq\":4")) gotBall4.countDown();
                }
            };
            BufferedWsSession buffered = new BufferedWsSession("s1", "demo", raw);
            registry.register("demo", buffered);

            // Simulate balls 2 (duplicate of replay) and 3 arriving while session is BUFFERING
            registry.fanOut("demo", 2, new TextMessage("{\"seq\":2}"));
            registry.fanOut("demo", 3, new TextMessage("{\"seq\":3}"));

            // Replay thread finishes sending seq 1 and 2
            buffered.sendDirect(new TextMessage("{\"seq\":1}"));
            buffered.sendDirect(new TextMessage("{\"seq\":2}"));

            // Drain skips seq <= 2 and switches atomically to LIVE
            buffered.drainAndGoLive(2, () -> registry.unregister("s1"));

            // Live ball 4 arrives
            registry.fanOut("demo", 4, new TextMessage("{\"seq\":4}"));

            assertTrue(gotBall4.await(3, TimeUnit.SECONDS));
            List<Integer> seqs = new ArrayList<>();
            for (String p : received) {
                seqs.add(objectMapper.readTree(p).get("seq").asInt());
            }
            assertEquals(List.of(1, 2, 3, 4), seqs);
        } finally {
            registry.shutdown();
        }
    }

    @Test
    void bufferingOverflowClosesSessionInsteadOfDroppingBalls() {
        SessionRegistry registry = new SessionRegistry();
        try {
            StubWebSocketSession raw = new StubWebSocketSession("overflow-1", URI.create("ws://localhost/ws?matchId=demo&since=0"));
            BufferedWsSession buffered = new BufferedWsSession("overflow-1", "demo", raw);
            registry.register("demo", buffered);

            for (int i = 1; i <= BufferedWsSession.MAX_BUFFER_SIZE + 1; i++) {
                registry.fanOut("demo", i, new TextMessage("{\"seq\":" + i + "}"));
            }
            assertEquals(0, registry.getActiveSubscriberCount("demo"));
            assertTrue(raw.closed.get());
            assertEquals(BufferedWsSession.State.CLOSED, buffered.getState());
        } finally {
            registry.shutdown();
        }
    }

    @Test
    void matchIsolationAndSlowOrFailingClientDoesNotBlockHealthyClient() throws Exception {
        SessionRegistry registry = new SessionRegistry();
        BallEventBroadcastListener listener = new BallEventBroadcastListener(
                new LocalRealtimeEventBus(registry), new BallReplayCache(objectMapper), objectMapper);
        try {
            CountDownLatch healthyGot1 = new CountDownLatch(1);
            CountDownLatch healthyGot2 = new CountDownLatch(1);
            CountDownLatch slowStarted = new CountDownLatch(1);
            CountDownLatch releaseSlow = new CountDownLatch(1);

            List<String> healthyMsgs = new CopyOnWriteArrayList<>();
            StubWebSocketSession healthy = new StubWebSocketSession("healthy", URI.create("ws://localhost/ws?matchId=match-a")) {
                @Override
                public void sendMessage(WebSocketMessage<?> message) {
                    String payload = ((TextMessage) message).getPayload();
                    healthyMsgs.add(payload);
                    if (payload.contains("\"seq\":1")) healthyGot1.countDown();
                    if (payload.contains("\"seq\":2")) healthyGot2.countDown();
                }
            };

            List<String> otherMatchMsgs = new CopyOnWriteArrayList<>();
            StubWebSocketSession otherMatch = new StubWebSocketSession("other", URI.create("ws://localhost/ws?matchId=match-b")) {
                @Override
                public void sendMessage(WebSocketMessage<?> message) {
                    otherMatchMsgs.add(((TextMessage) message).getPayload());
                }
            };

            StubWebSocketSession slow = new StubWebSocketSession("slow", URI.create("ws://localhost/ws?matchId=match-a")) {
                @Override
                public void sendMessage(WebSocketMessage<?> message) {
                    slowStarted.countDown();
                    try {
                        releaseSlow.await(2, TimeUnit.SECONDS);
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                    }
                }
            };

            StubWebSocketSession failing = new StubWebSocketSession("failing", URI.create("ws://localhost/ws?matchId=match-a")) {
                @Override
                public void sendMessage(WebSocketMessage<?> message) throws IOException {
                    throw new IOException("broken pipe");
                }
            };

            for (StubWebSocketSession s : List.of(healthy, slow, failing)) {
                BufferedWsSession bs = new BufferedWsSession(s.getId(), "match-a", s);
                registry.register("match-a", bs);
                bs.drainAndGoLive(0, () -> registry.unregister(s.getId()));
            }
            BufferedWsSession otherBs = new BufferedWsSession("other", "match-b", otherMatch);
            registry.register("match-b", otherBs);
            otherBs.drainAndGoLive(0, () -> registry.unregister("other"));

            // Publish seq 1 on match-a while "slow" blocks and "failing" throws
            listener.publishBall("match-a", sampleBall("match-a", 1));
            assertTrue(healthyGot1.await(1, TimeUnit.SECONDS), "Healthy client must not be blocked by slow client");
            assertTrue(slowStarted.await(1, TimeUnit.SECONDS));

            // Publish seq 2; failing client is removed while healthy receives seq 2
            listener.publishBall("match-a", sampleBall("match-a", 2));
            assertTrue(healthyGot2.await(1, TimeUnit.SECONDS));
            releaseSlow.countDown();

            long deadline = System.currentTimeMillis() + 1000;
            while (registry.getActiveSubscriberCount("match-a") > 2 && System.currentTimeMillis() < deadline) {
                Thread.sleep(20);
            }
            assertEquals(2, registry.getActiveSubscriberCount("match-a"));
            assertTrue(failing.closed.get());
            assertTrue(otherMatchMsgs.isEmpty(), "match-b must not receive match-a balls");
            assertEquals(2, healthyMsgs.size());
        } finally {
            registry.shutdown();
        }
    }

    @Test
    void unknownMatchClosesConnectionWithoutRegistering() {
        SessionRegistry registry = new SessionRegistry();
        MatchRepository matchRepository = (MatchRepository) Proxy.newProxyInstance(
                MatchRepository.class.getClassLoader(),
                new Class<?>[]{MatchRepository.class},
                (proxy, method, args) -> {
                    if ("existsById".equals(method.getName())) return false;
                    if ("findById".equals(method.getName())) return Optional.empty();
                    return null;
                }
        );
        BallReplayCache replayCache = new BallReplayCache(objectMapper);
        BallEventBroadcastListener listener = new BallEventBroadcastListener(new LocalRealtimeEventBus(registry), replayCache, objectMapper);
        MatchWebSocketHandler handler = new MatchWebSocketHandler(registry, replayCache, matchRepository, null, listener, objectMapper);
        StubWebSocketSession raw = new StubWebSocketSession("unknown-1", URI.create("ws://localhost:8080/ws?matchId=nope"));

        handler.afterConnectionEstablished(raw);

        assertEquals(0, registry.getActiveSubscriberCount("nope"));
        assertTrue(raw.closed.get());
        assertNotNull(raw.closeStatus);
        assertEquals(4404, raw.closeStatus.getCode());
        registry.shutdown();
    }

    @Test
    void handshakeInterceptorEnforcesAuthSettingAndStoresUserId() {
        JwtService jwtService = new JwtService(jwtSecret, 1);
        UUID userId = UUID.randomUUID();
        String validToken = jwtService.generateToken(new User(userId, "u@test.com", "hash", "Viewer", "fan", Instant.now()));
        String expiredToken = Jwts.builder()
                .subject(userId.toString())
                .issuedAt(Date.from(Instant.now().minusSeconds(3600)))
                .expiration(Date.from(Instant.now().minusSeconds(60)))
                .signWith(Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8)))
                .compact();

        // require-auth = false allows missing token
        WsAuthHandshakeInterceptor open = new WsAuthHandshakeInterceptor(jwtService, false);
        MockHttpServletResponse openRes = new MockHttpServletResponse();
        Map<String, Object> openAttrs = new HashMap<>();
        assertTrue(open.beforeHandshake(
                new ServletServerHttpRequest(new MockHttpServletRequest("GET", "/ws")),
                new ServletServerHttpResponse(openRes), null, openAttrs));
        assertNull(openAttrs.get(WsAuthHandshakeInterceptor.USER_ID_ATTR));

        // require-auth = true rejects missing, invalid, and expired tokens with 401
        WsAuthHandshakeInterceptor strict = new WsAuthHandshakeInterceptor(jwtService, true);
        for (String query : List.of("", "token=bad.jwt.value", "token=" + expiredToken)) {
            MockHttpServletRequest req = new MockHttpServletRequest("GET", "/ws");
            if (!query.isEmpty()) req.setQueryString(query);
            MockHttpServletResponse res = new MockHttpServletResponse();
            Map<String, Object> attrs = new HashMap<>();
            assertFalse(strict.beforeHandshake(
                    new ServletServerHttpRequest(req), new ServletServerHttpResponse(res), null, attrs));
            assertEquals(HttpStatus.UNAUTHORIZED.value(), res.getStatus());
            assertNull(attrs.get(WsAuthHandshakeInterceptor.USER_ID_ATTR));
        }

        // require-auth = true accepts valid token and stores userId
        MockHttpServletRequest okReq = new MockHttpServletRequest("GET", "/ws");
        okReq.setQueryString("matchId=demo&token=" + validToken);
        MockHttpServletResponse okRes = new MockHttpServletResponse();
        Map<String, Object> okAttrs = new HashMap<>();
        assertTrue(strict.beforeHandshake(
                new ServletServerHttpRequest(okReq), new ServletServerHttpResponse(okRes), null, okAttrs));
        assertEquals(userId, okAttrs.get(WsAuthHandshakeInterceptor.USER_ID_ATTR));
    }

    @Test
    void concurrentRegisterUnregisterLeavesNoGhostOrZombieSessions() throws Exception {
        SessionRegistry registry = new SessionRegistry();
        try {
            CountDownLatch done = new CountDownLatch(500);
            for (int i = 0; i < 500; i++) {
                String id = "race-" + i;
                StubWebSocketSession raw = new StubWebSocketSession(id, URI.create("ws://localhost/ws?matchId=demo"));
                BufferedWsSession bs = new BufferedWsSession(id, "demo", raw);
                Thread.ofVirtual().start(() -> {
                    registry.register("demo", bs);
                    done.countDown();
                });
                Thread.ofVirtual().start(() -> registry.unregister(id));
            }
            assertTrue(done.await(5, TimeUnit.SECONDS));
            for (int i = 0; i < 500; i++) {
                registry.unregister("race-" + i);
            }
            assertEquals(0, registry.getActiveSubscriberCount("demo"));

            CountDownLatch received = new CountDownLatch(1);
            StubWebSocketSession probeRaw = new StubWebSocketSession("probe", URI.create("ws://localhost/ws?matchId=demo")) {
                @Override
                public void sendMessage(WebSocketMessage<?> message) {
                    received.countDown();
                }
            };
            BufferedWsSession probe = new BufferedWsSession("probe", "demo", probeRaw);
            registry.register("demo", probe);
            probe.drainAndGoLive(0, () -> registry.unregister("probe"));
            registry.fanOut("demo", 1, new TextMessage("{\"seq\":1}"));
            assertTrue(received.await(2, TimeUnit.SECONDS));
        } finally {
            registry.shutdown();
        }
    }

    private static class StubWebSocketSession implements WebSocketSession {
        private final String id;
        private final URI uri;
        private final Map<String, Object> attrs = new HashMap<>();
        final AtomicBoolean closed = new AtomicBoolean(false);
        volatile CloseStatus closeStatus;

        StubWebSocketSession(String id, URI uri) {
            this.id = id;
            this.uri = uri;
        }

        @Override public String getId() { return id; }
        @Override public URI getUri() { return uri; }
        @Override public HttpHeaders getHandshakeHeaders() { return new HttpHeaders(); }
        @Override public Map<String, Object> getAttributes() { return attrs; }
        @Override public Principal getPrincipal() { return null; }
        @Override public InetSocketAddress getLocalAddress() { return null; }
        @Override public InetSocketAddress getRemoteAddress() { return null; }
        @Override public String getAcceptedProtocol() { return null; }
        @Override public void setTextMessageSizeLimit(int messageSizeLimit) {}
        @Override public int getTextMessageSizeLimit() { return 65536; }
        @Override public void setBinaryMessageSizeLimit(int messageSizeLimit) {}
        @Override public int getBinaryMessageSizeLimit() { return 65536; }
        @Override public List<WebSocketExtension> getExtensions() { return List.of(); }
        @Override public void sendMessage(WebSocketMessage<?> message) throws IOException {}
        @Override public boolean isOpen() { return !closed.get(); }
        @Override public void close() { closed.set(true); }
        @Override public void close(CloseStatus status) { closeStatus = status; closed.set(true); }
    }
}
