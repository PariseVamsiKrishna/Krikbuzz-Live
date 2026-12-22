package com.krikbuzz.live.event;

public record CommentaryUpdatedEvent(
        String matchId,
        int seq,
        String commentary,
        String author
) {}
