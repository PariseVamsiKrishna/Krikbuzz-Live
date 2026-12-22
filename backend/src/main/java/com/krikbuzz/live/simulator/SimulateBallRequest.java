package com.krikbuzz.live.simulator;

public record SimulateBallRequest(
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
    public SimulateBallRequest(
            Integer runsBatter,
            Integer runsExtras,
            String extraType,
            Boolean isWicket,
            String wicketType,
            String batterName,
            String bowlerName
    ) {
        this(runsBatter, runsExtras, extraType, isWicket, wicketType, batterName, bowlerName, null, null);
    }
}
