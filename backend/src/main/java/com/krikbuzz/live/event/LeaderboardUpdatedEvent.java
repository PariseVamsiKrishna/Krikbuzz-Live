package com.krikbuzz.live.event;

import com.krikbuzz.live.dto.LeaderboardEntryDto;

import java.util.List;

public record LeaderboardUpdatedEvent(String matchId, List<LeaderboardEntryDto> leaderboard) {}
