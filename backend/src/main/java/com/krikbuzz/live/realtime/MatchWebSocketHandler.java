package com.krikbuzz.live.realtime;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.krikbuzz.live.match.Ball;
import com.krikbuzz.live.match.BallRepository;
import com.krikbuzz.live.match.Match;
import com.krikbuzz.live.match.MatchRepository;
import com.krikbuzz.live.match.ScorecardCalculator;
import com.krikbuzz.live.match.dto.BallDto;
import com.krikbuzz.live.match.dto.BallScorecardSnapshot;
import com.krikbuzz.live.match.dto.ScorecardDto;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.ConcurrentWebSocketSessionDecorator;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.util.*;

@Component
public class MatchWebSocketHandler extends TextWebSocketHandler {
    private static final Logger log = LoggerFactory.getLogger(MatchWebSocketHandler.class);
    private static final int MAX_INITIAL_REPLAY = 500;

    private final SessionRegistry sessionRegistry;
    private final MatchRepository matchRepository;
    private final BallRepository ballRepository;
    private final ScorecardCalculator scorecardCalculator;
    private final ObjectMapper objectMapper;

    public MatchWebSocketHandler(
            SessionRegistry sessionRegistry,
            MatchRepository matchRepository,
            BallRepository ballRepository,
            ScorecardCalculator scorecardCalculator,
            ObjectMapper objectMapper
    ) {
        this.sessionRegistry = sessionRegistry;
        this.matchRepository = matchRepository;
        this.ballRepository = ballRepository;
        this.scorecardCalculator = scorecardCalculator;
        this.objectMapper = objectMapper;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession rawSession) {
        String matchId = "demo";
        int since = 0;

        URI uri = rawSession.getUri();
        if (uri != null) {
            var params = UriComponentsBuilder.fromUri(uri).build().getQueryParams();
            String m = params.getFirst("matchId");
            if (m != null && !m.isBlank()) matchId = m.trim();
            String s = params.getFirst("since");
            if (s != null && !s.isBlank()) {
                try {
                    since = Math.max(0, Integer.parseInt(s.trim()));
                } catch (NumberFormatException ignored) {
                    since = 0;
                }
            }
        }

        // 1. Thread-safe wrapper with slow-client protection (2s send limit, 64KB buffer)
        WebSocketSession decorated = new ConcurrentWebSocketSessionDecorator(rawSession, 2000, 64 * 1024);
        BufferedWsSession buffered = new BufferedWsSession(rawSession.getId(), matchId, decorated);

        // 2. Register in BUFFERING state BEFORE querying DB (zero-gap Buffer-Replay-Switch)
        sessionRegistry.register(matchId, buffered);

        int lastSentSeq = since;
        try {
            Match match = matchRepository.findById(matchId).orElse(null);
            if (match != null) {
                // 3. Replay missed balls from PostgreSQL in strict seq ASC order
                List<Ball> missed = ballRepository.findByMatchIdAndSeqGreaterThanOrderBySeqAsc(matchId, since);
                if (since == 0 && missed.size() > MAX_INITIAL_REPLAY) {
                    missed = missed.subList(missed.size() - MAX_INITIAL_REPLAY, missed.size());
                }

                Map<String, List<Ball>> inningsHistory = new HashMap<>();
                for (Ball b : missed) {
                    String key = b.getMatchCycle() + ":" + b.getInnings();
                    List<Ball> history = inningsHistory.get(key);
                    if (history == null) {
                        history = new ArrayList<>();
                        // Load prior balls in the same cycle/innings for exact cumulative replay scorecard
                        List<Ball> fullInnings = ballRepository.findByMatchIdAndMatchCycleAndInningsOrderBySeqAsc(
                                matchId, b.getMatchCycle(), b.getInnings());
                        for (Ball prev : fullInnings) {
                            if (prev.getSeq() < b.getSeq()) history.add(prev);
                        }
                        inningsHistory.put(key, history);
                    }
                    history.add(b);

                    Integer target = b.getInnings() == 2
                            ? ballRepository.sumInningsRuns(matchId, b.getMatchCycle(), (short) 1) + 1
                            : null;
                    ScorecardDto sc = scorecardCalculator.calculateScorecard(
                            match, history, b.getInnings(), target, b.getOverNumber());
                    BallDto ballDto = scorecardCalculator.toBallDto(
                            b, new BallScorecardSnapshot(sc.runs(), sc.wickets(), sc.overs(), sc.runRate()));

                    Map<String, Object> event = new LinkedHashMap<>();
                    event.put("type", "ball");
                    event.put("seq", b.getSeq());
                    event.put("matchId", matchId);
                    event.put("ball", ballDto);
                    event.put("scorecard", sc);

                    buffered.sendDirect(new TextMessage(objectMapper.writeValueAsString(event)));
                    lastSentSeq = Math.max(lastSentSeq, b.getSeq());
                }
            }
        } catch (Exception e) {
            log.warn("Replay error for match {} since {}: {}", matchId, since, e.getMessage());
        } finally {
            // 4. Atomic drain, dedupe (discard seq <= lastSentSeq), and switch to LIVE
            buffered.drainAndGoLive(lastSentSeq);
        }
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) {
        if ("ping".equalsIgnoreCase(message.getPayload().trim())) {
            try {
                session.sendMessage(new TextMessage("{\"type\":\"pong\"}"));
            } catch (Exception ignored) {
            }
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        sessionRegistry.unregister(session.getId());
    }

    @Override
    public void handleTransportError(WebSocketSession session, Throwable exception) {
        sessionRegistry.unregister(session.getId());
    }
}
