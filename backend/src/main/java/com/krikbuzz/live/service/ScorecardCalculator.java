package com.krikbuzz.live.service;

import com.krikbuzz.live.dto.*;
import com.krikbuzz.live.entity.Ball;
import com.krikbuzz.live.entity.Match;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

@Component
public class ScorecardCalculator {
    private static final Set<String> NON_BOWLER_WICKETS = Set.of(
            "RUN_OUT", "RETIRED_OUT", "RETIRED_HURT", "TIMED_OUT",
            "OBSTRUCTING_FIELD", "OBSTRUCTING_THE_FIELD", "HANDLED_BALL"
    );

    public boolean isLegalDelivery(String extraType) {
        if (extraType == null) return true;
        String normalized = extraType.toUpperCase(Locale.ROOT);
        return !"WIDE".equals(normalized) && !"NO_BALL".equals(normalized);
    }

    public String formatOvers(int legalBalls) {
        return (legalBalls / 6) + "." + (legalBalls % 6);
    }

    public double calculateRunRate(int runs, int legalBalls) {
        if (legalBalls <= 0) return 0.0;
        return round2((runs * 6.0) / legalBalls);
    }

    private double round2(double value) {
        return BigDecimal.valueOf(value).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }

    public ScorecardDto calculateScorecard(Match match, List<Ball> inningsBalls, int innings, Integer target) {
        return calculateScorecard(match, inningsBalls, innings, target, match.getCurrentOver());
    }

    public ScorecardDto calculateScorecard(
            Match match,
            List<Ball> inningsBalls,
            int innings,
            Integer target,
            int currentOver
    ) {
        String battingTeam = match.resolveBattingTeam(innings);
        String bowlingTeam = match.resolveBowlingTeam(innings);

        int totalRuns = 0;
        int wickets = 0;
        int legalBalls = 0;
        Map<String, BatterAccum> batters = new LinkedHashMap<>();
        Map<String, BowlerAccum> bowlers = new LinkedHashMap<>();

        for (Ball b : inningsBalls) {
            totalRuns += b.getTotalRuns();
            if (b.isLegal()) legalBalls++;
            if (b.isWicket()) wickets++;

            BatterAccum ba = batters.computeIfAbsent(
                    b.getBatterName().toLowerCase(Locale.ROOT), k -> new BatterAccum(b.getBatterName()));
            String extra = b.getExtraType() == null ? "NONE" : b.getExtraType().toUpperCase(Locale.ROOT);
            if (!"WIDE".equals(extra)) ba.balls++;
            ba.runs += b.getRunsBatter();
            if (b.getRunsBatter() == 4) ba.fours++;
            else if (b.getRunsBatter() == 6) ba.sixes++;
            if (b.isWicket()) {
                String outName = (b.getPlayerOut() != null && !b.getPlayerOut().isBlank())
                        ? b.getPlayerOut()
                        : b.getBatterName();
                BatterAccum outBatter = batters.computeIfAbsent(
                        outName.toLowerCase(Locale.ROOT), k -> new BatterAccum(outName));
                outBatter.out = true;
                outBatter.wicketType = b.getWicketType();
            }

            BowlerAccum bo = bowlers.computeIfAbsent(b.getBowlerName(), BowlerAccum::new);
            if (b.isLegal()) bo.legalBalls++;
            if (!"BYE".equals(extra) && !"LEG_BYE".equals(extra)) {
                bo.runs += b.getTotalRuns();
            }
            String wt = b.getWicketType() == null ? "" : b.getWicketType().trim().toUpperCase(Locale.ROOT);
            if (b.isWicket() && !NON_BOWLER_WICKETS.contains(wt)) bo.wickets++;
        }

        List<BatterStatDto> batterDtos = batters.values().stream()
                .map(ba -> new BatterStatDto(
                        ba.name, ba.runs, ba.balls, ba.fours, ba.sixes,
                        ba.balls == 0 ? 0.0 : round2((ba.runs * 100.0) / ba.balls),
                        ba.out, ba.wicketType
                ))
                .toList();

        List<BowlerStatDto> bowlerDtos = bowlers.values().stream()
                .map(bo -> new BowlerStatDto(
                        bo.name, bo.legalBalls, formatOvers(bo.legalBalls), bo.runs, bo.wickets,
                        calculateRunRate(bo.runs, bo.legalBalls)
                ))
                .toList();

        return new ScorecardDto(
                innings, battingTeam, bowlingTeam, totalRuns, wickets, legalBalls,
                formatOvers(legalBalls), calculateRunRate(totalRuns, legalBalls),
                currentOver, target, batterDtos, bowlerDtos
        );
    }

    public List<BallDto> toBallDtosWithSnapshots(List<Ball> balls, Map<String, int[]> initialState) {
        Map<String, int[]> stateByCycleInnings = new HashMap<>();
        for (Map.Entry<String, int[]> entry : initialState.entrySet()) {
            int[] v = entry.getValue();
            stateByCycleInnings.put(entry.getKey(), new int[]{v[0], v[1], v[2]});
        }
        List<BallDto> result = new ArrayList<>(balls.size());
        for (Ball b : balls) {
            String key = b.getMatchCycle() + ":" + b.getInnings();
            int[] state = stateByCycleInnings.computeIfAbsent(key, k -> new int[3]);
            state[0] += b.getTotalRuns();
            if (b.isWicket()) state[1]++;
            if (b.isLegal()) state[2]++;
            result.add(toBallDto(b, new BallScorecardSnapshot(
                    state[0], state[1], formatOvers(state[2]), calculateRunRate(state[0], state[2])
            )));
        }
        return result;
    }

    public BallDto toBallDto(Ball b, BallScorecardSnapshot snapshot) {
        String playerOut = b.getPlayerOut() != null
                ? b.getPlayerOut()
                : (b.isWicket() ? b.getBatterName() : null);
        return new BallDto(
                b.getSeq(), b.getMatchId(), b.getInnings(), b.getOverNumber(), b.getBallInOver(),
                b.isLegal(), b.getRunsBatter(), b.getRunsExtras(), b.getTotalRuns(), b.getExtraType(),
                b.isWicket(), b.getWicketType(), b.getBatterName(), b.getBowlerName(),
                b.getAiCommentary(), snapshot, b.getCreatedAt(),
                "ball", b.getBatterName(), b.getNonStriker(), b.getBowlerName(),
                b.getRunsExtras(), playerOut, snapshot, b.getAiCommentary()
        );
    }

    private static class BatterAccum {
        final String name;
        int runs, balls, fours, sixes;
        boolean out;
        String wicketType;
        BatterAccum(String name) { this.name = name; }
    }

    private static class BowlerAccum {
        final String name;
        int legalBalls, runs, wickets;
        BowlerAccum(String name) { this.name = name; }
    }
}
