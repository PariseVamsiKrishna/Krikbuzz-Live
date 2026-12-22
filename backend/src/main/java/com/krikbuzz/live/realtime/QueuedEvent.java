package com.krikbuzz.live.realtime;

import org.springframework.web.socket.TextMessage;

public record QueuedEvent(Integer seq, TextMessage message) {}
