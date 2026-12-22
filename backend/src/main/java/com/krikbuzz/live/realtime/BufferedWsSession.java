package com.krikbuzz.live.realtime;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

import java.io.IOException;
import java.util.concurrent.ConcurrentLinkedQueue;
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

    public void enqueueLocked(Integer seq, TextMessage message) {
        if (bufferSize.get() >= MAX_BUFFER_SIZE) {
            if (buffer.poll() != null) {
                bufferSize.decrementAndGet();
            }
        }
        buffer.offer(new QueuedEvent(seq, message));
        bufferSize.incrementAndGet();
    }

    public void drainAndGoLive(int initialLastSentSeq) {
        synchronized (lock) {
            if (state == State.CLOSED) {
                return;
            }
            int lastSentSeq = initialLastSentSeq;
            QueuedEvent event;
            while ((event = buffer.poll()) != null) {
                bufferSize.decrementAndGet();
                if (event.seq() != null && event.seq() <= lastSentSeq) {
                    continue;
                }
                sendDirect(event.message());
                if (event.seq() != null && event.seq() > lastSentSeq) {
                    lastSentSeq = event.seq();
                }
            }
            state = State.LIVE;
        }
    }

    public void sendDirect(TextMessage message) {
        if (!delegate.isOpen()) {
            state = State.CLOSED;
            return;
        }
        try {
            delegate.sendMessage(message);
        } catch (IOException | IllegalStateException e) {
            log.debug("Dropping slow/closed WS session {}: {}", sessionId, e.getMessage());
            state = State.CLOSED;
        }
    }

    public void close() {
        synchronized (lock) {
            state = State.CLOSED;
            buffer.clear();
            bufferSize.set(0);
        }
    }

    public boolean isOpen() {
        return state != State.CLOSED && delegate.isOpen();
    }
}
