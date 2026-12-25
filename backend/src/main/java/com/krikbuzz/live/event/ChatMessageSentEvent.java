package com.krikbuzz.live.event;

import com.krikbuzz.live.dto.ChatMessageDto;

public record ChatMessageSentEvent(String matchId, ChatMessageDto message) {}
