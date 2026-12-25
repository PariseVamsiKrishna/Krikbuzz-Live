package com.krikbuzz.live.dto;

import java.util.List;

public record LeagueDetailDto(
        LeagueDto league,
        List<LeagueStandingDto> standings,
        List<MatchDto> matches
) {}
