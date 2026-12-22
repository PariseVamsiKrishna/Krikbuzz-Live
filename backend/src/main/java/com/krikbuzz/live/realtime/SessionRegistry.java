package com.krikbuzz.live.realtime;

import org.springframework.stereotype.Component;
import org.springframework.web.socket.TextMessage;

import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class SessionRegistry {
    private final Map<String, Set<BufferedWsSession>> matchSessions = new ConcurrentHashMap<>();
    private final Map<String, BufferedWsSession> byId = new ConcurrentHashMap<>();

    public void register(String matchId, BufferedWsSession session) {
        byId.put(session.getSessionId(), session);
        matchSessions.computeIfAbsent(matchId, k -> ConcurrentHashMap.newKeySet()).add(session);
    }

    public void unregister(String sessionId) {
        BufferedWsSession removed = byId.remove(sessionId);
        if (removed != null) {
            removed.close();
            Set<BufferedWsSession> set = matchSessions.get(removed.getMatchId());
            if (set != null) {
                set.remove(removed);
                if (set.isEmpty()) {
                    matchSessions.remove(removed.getMatchId(), set);
                }
            }
        }
    }

    public void fanOut(String matchId, Integer seq, TextMessage message) {
        Set<BufferedWsSession> sessions = matchSessions.get(matchId);
        if (sessions == null || sessions.isEmpty()) {
            return;
        }
        for (BufferedWsSession session : sessions) {
            if (!session.isOpen()) {
                unregister(session.getSessionId());
                continue;
            }
            boolean shouldSendDirect = false;
            synchronized (session.getLock()) {
                BufferedWsSession.State state = session.getState();
                if (state == BufferedWsSession.State.BUFFERING) {
                    session.enqueueLocked(seq, message);
                } else if (state == BufferedWsSession.State.LIVE) {
                    shouldSendDirect = true;
                }
            }
            if (shouldSendDirect) {
                session.sendDirect(message);
                if (!session.isOpen()) {
                    unregister(session.getSessionId());
                }
            }
        }
    }

    public int getActiveSubscriberCount(String matchId) {
        Set<BufferedWsSession> sessions = matchSessions.get(matchId);
        return sessions == null ? 0 : sessions.size();
    }
}
