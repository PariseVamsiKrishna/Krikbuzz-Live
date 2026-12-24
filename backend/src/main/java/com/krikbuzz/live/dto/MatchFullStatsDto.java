package com.krikbuzz.live.dto;

import java.util.List;
import java.util.Map;

public record MatchFullStatsDto(
        String matchId,
        String teamA,
        String teamB,
        String status,
        String venue,
        String tossInfo,
        int oversPerInnings,
        int currentInnings,
        int matchCycle,
        String result,
        List<InningsFullStatsDto> innings,
        List<MatchHighlightDto> highlights,
        Map<String, List<MatchHighlightDto>> highlightsByCategory
) {}
