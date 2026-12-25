package com.krikbuzz.live.realtime;

import jakarta.annotation.PreDestroy;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.TextMessage;

import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@Component
public class SessionRegistry {
    private final Map<String, Set<BufferedWsSession>> matchSessions = new ConcurrentHashMap<>();
    private final Map<String, BufferedWsSession> byId = new ConcurrentHashMap<>();
    private final ExecutorService sendExecutor = Executors.newVirtualThreadPerTaskExecutor();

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
            deliver(session, seq, message);
        }
    }

    public void sendToSession(String sessionId, TextMessage message) {
        BufferedWsSession session = byId.get(sessionId);
        if (session != null) {
            deliver(session, null, message);
        }
    }

    private void deliver(BufferedWsSession session, Integer seq, TextMessage message) {
        if (!session.isOpen()) {
            unregister(session.getSessionId());
            return;
        }
        boolean scheduleDrain = false;
        boolean overflowed = false;
        synchronized (session.getLock()) {
            BufferedWsSession.State state = session.getState();
            if (state == BufferedWsSession.State.BUFFERING) {
                if (!session.enqueueLocked(seq, message)) {
                    overflowed = true;
                }
            } else if (state == BufferedWsSession.State.LIVE) {
                if (session.enqueueLocked(seq, message)) {
                    scheduleDrain = true;
                } else {
                    overflowed = true;
                }
            }
        }
        if (overflowed) {
            unregister(session.getSessionId());
        } else if (scheduleDrain) {
            scheduleLiveDrain(session);
        }
    }

    private void scheduleLiveDrain(BufferedWsSession session) {
        if (!session.tryStartDrain() || sendExecutor.isShutdown()) {
            return;
        }
        sendExecutor.execute(() -> drainLiveLoop(session));
    }

    private void drainLiveLoop(BufferedWsSession session) {
        boolean failed = false;
        try {
            QueuedEvent ev;
            while ((ev = session.pollQueued()) != null) {
                if (!session.sendDirect(ev.message())) {
                    failed = true;
                    break;
                }
            }
        } finally {
            session.finishDrain();
        }
        if (failed || !session.isOpen()) {
            unregister(session.getSessionId());
        } else if (session.hasQueued() && session.tryStartDrain() && !sendExecutor.isShutdown()) {
            sendExecutor.execute(() -> drainLiveLoop(session));
        }
    }

    public int getActiveSubscriberCount(String matchId) {
        Set<BufferedWsSession> sessions = matchSessions.get(matchId);
        return sessions == null ? 0 : sessions.size();
    }

    @PreDestroy
    public void shutdown() {
        sendExecutor.shutdownNow();
    }
}
