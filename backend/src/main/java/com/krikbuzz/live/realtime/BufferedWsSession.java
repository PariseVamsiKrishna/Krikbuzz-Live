package com.krikbuzz.live.realtime;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

public class BufferedWsSession {
    private static final Logger log = LoggerFactory.getLogger(BufferedWsSession.class);
    public static final int MAX_BUFFER_SIZE = 500;

    public enum State { BUFFERING, LIVE, CLOSED }

    private final String sessionId;
    private final String matchId;
    private final WebSocketSession delegate;
    private final Object lock = new Object();
    private final ConcurrentLinkedQueue<QueuedEvent> buffer = new ConcurrentLinkedQueue<>();
    private final AtomicInteger bufferSize = new AtomicInteger(0);
    private final AtomicBoolean draining = new AtomicBoolean(false);
    private volatile State state = State.BUFFERING;

    public BufferedWsSession(String sessionId, String matchId, WebSocketSession delegate) {
        this.sessionId = sessionId;
        this.matchId = matchId;
        this.delegate = delegate;
    }

    public String getSessionId() { return sessionId; }
    public String getMatchId() { return matchId; }
    public Object getLock() { return lock; }
    public State getState() { return state; }

    public boolean enqueueLocked(Integer seq, TextMessage message) {
        if (bufferSize.get() >= MAX_BUFFER_SIZE) {
            // Never silently drop events (even while BUFFERING) — close so client reconnects cleanly from last seq
            state = State.CLOSED;
            buffer.clear();
            bufferSize.set(0);
            return false;
        }
        buffer.offer(new QueuedEvent(seq, message));
        bufferSize.incrementAndGet();
        return true;
    }

    public QueuedEvent pollQueued() {
        QueuedEvent ev = buffer.poll();
        if (ev != null) {
            bufferSize.decrementAndGet();
        }
        return ev;
    }

    public boolean hasQueued() { return !buffer.isEmpty(); }
    public boolean tryStartDrain() { return draining.compareAndSet(false, true); }
    public void finishDrain() { draining.set(false); }

    public void drainAndGoLive(int initialLastSentSeq, Runnable onFailure) {
        int lastSentSeq = initialLastSentSeq;
        while (true) {
            List<QueuedEvent> batch = new ArrayList<>();
            synchronized (lock) {
                if (state == State.CLOSED) {
                    return;
                }
                QueuedEvent event;
                while ((event = buffer.poll()) != null) {
                    bufferSize.decrementAndGet();
                    batch.add(event);
                }
                if (batch.isEmpty()) {
                    state = State.LIVE;
                    return;
                }
            }
            for (QueuedEvent event : batch) {
                if (event.seq() != null && event.seq() <= lastSentSeq) {
                    continue;
                }
                if (!sendDirect(event.message())) {
                    onFailure.run();
                    return;
                }
                if (event.seq() != null && event.seq() > lastSentSeq) {
                    lastSentSeq = event.seq();
                }
            }
        }
    }

    public boolean sendDirect(TextMessage message) {
        if (state == State.CLOSED || !delegate.isOpen()) {
            state = State.CLOSED;
            return false;
        }
        try {
            delegate.sendMessage(message);
            return true;
        } catch (RuntimeException | IOException e) {
            // Includes SessionLimitExceededException thrown by ConcurrentWebSocketSessionDecorator
            log.debug("Dropping slow/closed WS session {}: {}", sessionId, e.getMessage());
            state = State.CLOSED;
            safeCloseDelegate();
            return false;
        }
    }

    public void close() {
        synchronized (lock) {
            state = State.CLOSED;
            buffer.clear();
            bufferSize.set(0);
        }
        safeCloseDelegate();
    }

    private void safeCloseDelegate() {
        try {
            if (delegate.isOpen()) {
                delegate.close();
            }
        } catch (IOException | IllegalStateException ignored) {
        }
    }

    public boolean isOpen() {
        return state != State.CLOSED && delegate.isOpen();
    }
}
