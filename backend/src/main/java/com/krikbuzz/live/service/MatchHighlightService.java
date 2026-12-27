package com.krikbuzz.live.service;

import com.krikbuzz.live.dto.MatchHighlightDto;
import com.krikbuzz.live.entity.Ball;
import com.krikbuzz.live.entity.MatchHighlight;
import com.krikbuzz.live.repository.MatchHighlightRepository;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.*;

@Service
public class MatchHighlightService {
    public static final String TYPE_FOUR = "FOUR";
    public static final String TYPE_SIX = "SIX";
    public static final String TYPE_HALF_CENTURY = "HALF_CENTURY";
    public static final String TYPE_CENTURY = "CENTURY";
    public static final String TYPE_WICKET = "WICKET";
    public static final String TYPE_CATCH_OUT = "CATCH_OUT";

    private final MatchHighlightRepository highlightRepository;

    public MatchHighlightService(MatchHighlightRepository highlightRepository) {
        this.highlightRepository = highlightRepository;
    }

    public List<MatchHighlight> recordHighlightsForBall(Ball ball, List<Ball> priorInningsBalls) {
        int runsBefore = 0;
        for (Ball b : priorInningsBalls) {
            if (b.getBatterName().equalsIgnoreCase(ball.getBatterName())) {
                runsBefore += b.getRunsBatter();
            }
        }
        List<MatchHighlight> created = buildForBall(ball, runsBefore);
        if (!created.isEmpty()) {
            highlightRepository.saveAll(created);
        }
        return created;
    }

    public List<MatchHighlightDto> getHighlightsForCycle(String matchId, int matchCycle, List<Ball> inn1Balls, List<Ball> inn2Balls) {
        List<MatchHighlight> stored = highlightRepository.findByMatchIdAndMatchCycleOrderBySeqAsc(matchId, matchCycle);
        if (!stored.isEmpty()) {
            return stored.stream().map(this::toDto).toList();
        }
        // Fallback for matches recorded before V6__match_highlights.sql
        List<MatchHighlightDto> computed = new ArrayList<>();
        computed.addAll(extractForInnings(inn1Balls));
        computed.addAll(extractForInnings(inn2Balls));
        computed.sort(Comparator.comparingInt(MatchHighlightDto::seq));
        return computed;
    }

    public List<MatchHighlightDto> extractForInnings(List<Ball> inningsBalls) {
        if (inningsBalls == null || inningsBalls.isEmpty()) return List.of();
        Map<String, Integer> batterRuns = new HashMap<>();
        List<MatchHighlightDto> out = new ArrayList<>();
        for (Ball b : inningsBalls) {
            String key = b.getBatterName().toLowerCase(Locale.ROOT);
            int before = batterRuns.getOrDefault(key, 0);
            for (MatchHighlight h : buildForBall(b, before)) {
                out.add(toDto(h));
            }
            batterRuns.put(key, before + b.getRunsBatter());
        }
        return out;
    }

    public Map<String, List<MatchHighlightDto>> categorize(List<MatchHighlightDto> all) {
        List<MatchHighlightDto> centuries = new ArrayList<>();
        List<MatchHighlightDto> halfCenturies = new ArrayList<>();
        List<MatchHighlightDto> catchOuts = new ArrayList<>();
        List<MatchHighlightDto> wickets = new ArrayList<>();
        List<MatchHighlightDto> boundaries = new ArrayList<>();

        for (MatchHighlightDto h : all) {
            switch (h.type()) {
                case TYPE_CENTURY -> centuries.add(h);
                case TYPE_HALF_CENTURY -> halfCenturies.add(h);
                case TYPE_CATCH_OUT -> {
                    catchOuts.add(h);
                    wickets.add(h);
                }
                case TYPE_WICKET -> wickets.add(h);
                case TYPE_FOUR, TYPE_SIX -> boundaries.add(h);
                default -> {}
            }
        }

        Map<String, List<MatchHighlightDto>> map = new LinkedHashMap<>();
        map.put("centuries", centuries);
        map.put("halfCenturies", halfCenturies);
        map.put("wickets", wickets);
        map.put("catchOuts", catchOuts);
        map.put("boundaries", boundaries);
        return map;
    }

    public MatchHighlightDto toDto(MatchHighlight h) {
        return new MatchHighlightDto(
                h.getId(), h.getInnings(), h.getSeq(), h.getOverNumber(), h.getBallInOver(),
                h.getHighlightType(), h.getBatterName(), h.getBowlerName(),
                h.getWicketType(), h.getRuns(), h.getDescription(), h.getCreatedAt()
        );
    }

    private List<MatchHighlight> buildForBall(Ball ball, int batterRunsBefore) {
        List<MatchHighlight> items = new ArrayList<>();
        Instant ts = ball.getCreatedAt() != null ? ball.getCreatedAt() : Instant.now();
        String overLabel = (ball.getOverNumber() - 1) + "." + ball.getBallInOver();

        if (ball.getRunsBatter() == 4) {
            items.add(new MatchHighlight(
                    ball.getMatchId(), ball.getMatchCycle(), ball.getInnings(), ball.getSeq(),
                    ball.getOverNumber(), ball.getBallInOver(), TYPE_FOUR,
                    ball.getBatterName(), ball.getBowlerName(), null, 4,
                    truncate(overLabel + " — FOUR by " + ball.getBatterName() + " off " + ball.getBowlerName(), 200),
                    ts
            ));
        } else if (ball.getRunsBatter() == 6) {
            items.add(new MatchHighlight(
                    ball.getMatchId(), ball.getMatchCycle(), ball.getInnings(), ball.getSeq(),
                    ball.getOverNumber(), ball.getBallInOver(), TYPE_SIX,
                    ball.getBatterName(), ball.getBowlerName(), null, 6,
                    truncate(overLabel + " — SIX by " + ball.getBatterName() + " off " + ball.getBowlerName(), 200),
                    ts
            ));
        }

        int batterRunsAfter = batterRunsBefore + ball.getRunsBatter();
        if (batterRunsBefore < 50 && batterRunsAfter >= 50) {
            items.add(new MatchHighlight(
                    ball.getMatchId(), ball.getMatchCycle(), ball.getInnings(), ball.getSeq(),
                    ball.getOverNumber(), ball.getBallInOver(), TYPE_HALF_CENTURY,
                    ball.getBatterName(), ball.getBowlerName(), null, batterRunsAfter,
                    truncate(overLabel + " — FIFTY! " + ball.getBatterName() + " reaches " + batterRunsAfter + " runs", 200),
                    ts
            ));
        }
        if (batterRunsBefore < 100 && batterRunsAfter >= 100) {
            items.add(new MatchHighlight(
                    ball.getMatchId(), ball.getMatchCycle(), ball.getInnings(), ball.getSeq(),
                    ball.getOverNumber(), ball.getBallInOver(), TYPE_CENTURY,
                    ball.getBatterName(), ball.getBowlerName(), null, batterRunsAfter,
                    truncate(overLabel + " — CENTURY! " + ball.getBatterName() + " reaches " + batterRunsAfter + " runs", 200),
                    ts
            ));
        }

        if (ball.isWicket()) {
            String wicketType = (ball.getWicketType() == null || ball.getWicketType().isBlank())
                    ? "OUT"
                    : ball.getWicketType().trim().toUpperCase(Locale.ROOT);
            String outName = (ball.getPlayerOut() != null && !ball.getPlayerOut().isBlank())
                    ? ball.getPlayerOut().trim()
                    : ball.getBatterName();
            boolean isCatch = "CAUGHT".equals(wicketType)
                    || "CAUGHT_BEHIND".equals(wicketType)
                    || "CAUGHT_AND_BOWLED".equals(wicketType);
            items.add(new MatchHighlight(
                    ball.getMatchId(), ball.getMatchCycle(), ball.getInnings(), ball.getSeq(),
                    ball.getOverNumber(), ball.getBallInOver(),
                    isCatch ? TYPE_CATCH_OUT : TYPE_WICKET,
                    outName, ball.getBowlerName(), wicketType, 0,
                    truncate(overLabel + " — " + (isCatch ? "CAUGHT OUT! " : "OUT! ")
                            + outName + " (" + wicketType.replace("_", " ").toLowerCase(Locale.ROOT)
                            + ") b " + ball.getBowlerName(), 200),
                    ts
            ));
        }

        return items;
    }

    private static String truncate(String s, int max) {
        return s.length() <= max ? s : s.substring(0, max);
    }
}
