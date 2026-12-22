package com.krikbuzz.live.dto;

public record SimulateBallRequest(
        Integer runsBatter,
        Integer runsExtras,
        String extraType,
        Boolean isWicket,
        String wicketType,
        String batterName,
        String bowlerName,
        String commentary,
        Boolean generateAiCommentary,
        String nonStriker,
        String playerOut
) {
    public SimulateBallRequest(
            Integer runsBatter,
            Integer runsExtras,
            String extraType,
            Boolean isWicket,
            String wicketType,
            String batterName,
            String bowlerName
    ) {
        this(runsBatter, runsExtras, extraType, isWicket, wicketType, batterName, bowlerName, null, null, null, null);
    }

    public SimulateBallRequest(
            Integer runsBatter,
            Integer runsExtras,
            String extraType,
            Boolean isWicket,
            String wicketType,
            String batterName,
            String bowlerName,
            String commentary,
            Boolean generateAiCommentary
    ) {
        this(runsBatter, runsExtras, extraType, isWicket, wicketType, batterName, bowlerName, commentary, generateAiCommentary, null, null);
    }
}
