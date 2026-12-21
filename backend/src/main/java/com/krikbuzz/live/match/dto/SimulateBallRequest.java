package com.krikbuzz.live.match.dto;

public record SimulateBallRequest(
        Integer runsBatter,
        Integer runsExtras,
        String extraType,
        Boolean isWicket,
        String wicketType,
        String batterName,
        String bowlerName
) {}
