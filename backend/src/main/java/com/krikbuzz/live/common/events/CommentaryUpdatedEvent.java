package com.krikbuzz.live.common.events;

public record CommentaryUpdatedEvent(
        String matchId,
        int seq,
        String commentary,
        String author
) {}
