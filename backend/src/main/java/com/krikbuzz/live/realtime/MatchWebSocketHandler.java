package com.krikbuzz.live.realtime;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.krikbuzz.live.dto.BallDto;
import com.krikbuzz.live.dto.BallScorecardSnapshot;
import com.krikbuzz.live.dto.ScorecardDto;
import com.krikbuzz.live.entity.Match;
import com.krikbuzz.live.repository.MatchRepository;
import com.krikbuzz.live.service.MatchService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.ConcurrentWebSocketSessionDecorator;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import org.springframework.web.util.UriComponentsBuilder;

import java.io.IOException;
import java.net.URI;
import java.util.List;
import java.util.Map;

@Component
public class MatchWebSocketHandler extends TextWebSocketHandler {
    private static final Logger log = LoggerFactory.getLogger(MatchWebSocketHandler.class);
    private static final CloseStatus MATCH_NOT_FOUND = new CloseStatus(4404, "Match not found");
    private static final int MAX_INITIAL_REPLAY = 500;

    private final SessionRegistry sessionRegistry;
    private final BallReplayCache replayCache;
    private final MatchRepository matchRepository;
    private final MatchService matchService;
    private final BallEventBroadcastListener broadcastListener;
    private final ObjectMapper objectMapper;

    public MatchWebSocketHandler(
            SessionRegistry sessionRegistry,
            BallReplayCache replayCache,
            MatchRepository matchRepository,
            MatchService matchService,
            BallEventBroadcastListener broadcastListener,
            ObjectMapper objectMapper
    ) {
        this.sessionRegistry = sessionRegistry;
        this.replayCache = replayCache;
        this.matchRepository = matchRepository;
        this.matchService = matchService;
        this.broadcastListener = broadcastListener;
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

        // 1. Check match exists (RAM fast-path skips DB when match is cached or known to have 0 balls)
        boolean knownEmpty = replayCache.isKnownEmpty(matchId);
        boolean hasCachedBalls = replayCache.hasMatch(matchId);
        Match coldMatch = null;
        if (!hasCachedBalls && !knownEmpty) {
            coldMatch = matchRepository.findById(matchId).orElse(null);
            if (coldMatch == null) {
                safeClose(rawSession, MATCH_NOT_FOUND);
                return;
            }
            if (coldMatch.getLastSeq() == 0) {
                replayCache.markKnownEmpty(matchId);
                knownEmpty = true;
            }
        }

        // 2. Wrap for thread-safe bounded sends and register in BUFFERING state BEFORE replaying balls
        WebSocketSession decorated = new ConcurrentWebSocketSessionDecorator(rawSession, 2000, 64 * 1024);
        BufferedWsSession buffered = new BufferedWsSession(rawSession.getId(), matchId, decorated);
        sessionRegistry.register(matchId, buffered);

        int lastSentSeq = since;
        boolean failed = false;
        try {
            // 3. Serve missed balls from RAM cache first; skip DB on known 0-ball matches; else fall back to PostgreSQL
            List<BallReplayCache.CachedBall> cached = replayCache.getEntriesSince(matchId, since);
            if (cached != null) {
                for (BallReplayCache.CachedBall entry : cached) {
                    if (!buffered.sendDirect(entry.message())) {
                        failed = true;
                        break;
                    }
                    lastSentSeq = Math.max(lastSentSeq, entry.seq());
                }
            } else if (!knownEmpty) {
                List<BallDto> missed = matchService.getBallsSince(matchId, since);
                if (since == 0 && missed.size() > MAX_INITIAL_REPLAY) {
                    missed = missed.subList(missed.size() - MAX_INITIAL_REPLAY, missed.size());
                }

                Match match = coldMatch != null ? coldMatch : matchRepository.findById(matchId).orElse(null);
                ScorecardDto latestScorecard = match != null ? matchService.toMatchDto(match).scorecard() : null;
                for (BallDto ball : missed) {
                    ScorecardDto sc = (latestScorecard != null
                            && match.getLastSeq() == ball.seq()
                            && match.getCurrentInnings() == ball.innings())
                            ? latestScorecard
                            : minimalScorecard(ball, match);
                    Map<String, Object> payload = broadcastListener.buildBallPayload(ball, sc);
                    if (!buffered.sendDirect(new TextMessage(objectMapper.writeValueAsString(payload)))) {
                        failed = true;
                        break;
                    }
                    lastSentSeq = Math.max(lastSentSeq, ball.seq());
                }
            }
        } catch (Exception e) {
            log.warn("Replay error for match {} since {}: {}", matchId, since, e.getMessage());
            failed = true;
        }

        // 4 & 5. Drain queued balls skipping seq <= lastSentSeq, then switch atomically to LIVE
        if (failed) {
            sessionRegistry.unregister(buffered.getSessionId());
        } else {
            buffered.drainAndGoLive(lastSentSeq, () -> sessionRegistry.unregister(buffered.getSessionId()));
        }
    }

    private ScorecardDto minimalScorecard(BallDto ball, Match match) {
        BallScorecardSnapshot s = ball.score();
        int legalBalls = parseLegalBalls(s.overs());
        int currentOver = Math.max(1, (legalBalls / 6) + 1);
        String battingTeam = match != null ? match.resolveBattingTeam(ball.innings()) : null;
        String bowlingTeam = match != null ? match.resolveBowlingTeam(ball.innings()) : null;
        return new ScorecardDto(
                ball.innings(), battingTeam, bowlingTeam, s.runs(), s.wickets(),
                legalBalls, s.overs(), s.runRate(), currentOver, null, List.of(), List.of()
        );
    }

    private int parseLegalBalls(String overs) {
        if (overs == null || !overs.contains(".")) return 0;
        String[] parts = overs.split("\\.");
        return Integer.parseInt(parts[0]) * 6 + Integer.parseInt(parts[1]);
    }

    private void safeClose(WebSocketSession session, CloseStatus status) {
        try {
            if (session.isOpen()) {
                session.close(status);
            }
        } catch (IOException | IllegalStateException ignored) {
        }
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) {
        if ("ping".equalsIgnoreCase(message.getPayload().trim())) {
            sessionRegistry.sendToSession(session.getId(), new TextMessage("{\"type\":\"pong\"}"));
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
