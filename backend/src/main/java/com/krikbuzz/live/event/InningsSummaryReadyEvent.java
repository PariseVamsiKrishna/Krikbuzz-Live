package com.krikbuzz.live.event;

import java.util.List;

public record InningsSummaryReadyEvent(String matchId, int innings, List<String> highlights) {}
