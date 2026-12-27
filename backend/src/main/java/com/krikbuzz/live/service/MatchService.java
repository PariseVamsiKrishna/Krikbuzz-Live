package com.krikbuzz.live.service;

import com.krikbuzz.live.dto.BallDto;
import com.krikbuzz.live.dto.BallScorecardSnapshot;
import com.krikbuzz.live.dto.InningsFullStatsDto;
import com.krikbuzz.live.dto.MatchDto;
import com.krikbuzz.live.dto.MatchFullStatsDto;
import com.krikbuzz.live.dto.MatchHighlightDto;
import com.krikbuzz.live.dto.OverSummaryDto;
import com.krikbuzz.live.dto.ScorecardDto;
import com.krikbuzz.live.entity.Ball;
import com.krikbuzz.live.entity.InningsSummary;
import com.krikbuzz.live.entity.Match;
import com.krikbuzz.live.exception.AppException;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.repository.InningsSummaryRepository;
import com.krikbuzz.live.repository.MatchRepository;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class MatchService {
    private final MatchRepository matchRepository;
    private final BallRepository ballRepository;
    private final InningsSummaryRepository inningsSummaryRepository;
    private final ScorecardCalculator scorecardCalculator;
    private final MatchHighlightService highlightService;
    private final ObjectMapper objectMapper;

    public MatchService(
            MatchRepository matchRepository,
            BallRepository ballRepository,
            InningsSummaryRepository inningsSummaryRepository,
            ScorecardCalculator scorecardCalculator,
            MatchHighlightService highlightService,
            ObjectMapper objectMapper
    ) {
        this.matchRepository = matchRepository;
        this.ballRepository = ballRepository;
        this.inningsSummaryRepository = inningsSummaryRepository;
        this.scorecardCalculator = scorecardCalculator;
        this.highlightService = highlightService;
        this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public List<MatchDto> getAllMatches() {
        return toMatchDtos(matchRepository.findAll());
    }

    @Transactional(readOnly = true)
    public List<MatchDto> getMatchesByStatuses(List<String> statuses) {
        List<String> normalized = statuses.stream().map(s -> s.toUpperCase(Locale.ROOT)).toList();
        return toMatchDtos(matchRepository.findByStatuses(normalized));
    }

    @Transactional(readOnly = true)
    public List<BallDto> getBallsSince(String matchId, int since) {
        if (!matchRepository.existsById(matchId)) {
            throw AppException.notFound("Match not found: " + matchId);
        }
        int safeSince = Math.max(0, since);
        List<Ball> balls;
        if (safeSince == 0) {
            balls = new ArrayList<>(ballRepository.findTop500ByMatchIdOrderBySeqDesc(matchId));
            Collections.reverse(balls);
        } else {
            balls = ballRepository.findByMatchIdAndSeqGreaterThanOrderBySeqAsc(matchId, safeSince);
        }
        if (balls.isEmpty()) return List.of();

        int baselineSeq = safeSince > 0 ? safeSince : balls.get(0).getSeq() - 1;
        Map<String, int[]> baseline = new HashMap<>();
        if (baselineSeq > 0) {
            Set<String> seen = new HashSet<>();
            for (Ball b : balls) {
                String key = b.getMatchCycle() + ":" + b.getInnings();
                if (seen.add(key)) {
                    Object[] raw = ballRepository.sumStateUpToSeq(matchId, b.getMatchCycle(), b.getInnings(), baselineSeq);
                    Object[] row = (raw.length == 1 && raw[0] instanceof Object[] nested) ? nested : raw;
                    baseline.put(key, new int[]{
                            row[0] == null ? 0 : ((Number) row[0]).intValue(),
                            row[1] == null ? 0 : ((Number) row[1]).intValue(),
                            row[2] == null ? 0 : ((Number) row[2]).intValue()
                    });
                }
            }
        }
        return scorecardCalculator.toBallDtosWithSnapshots(balls, baseline);
    }

    @Transactional(readOnly = true)
    public MatchFullStatsDto getMatchFullStats(String matchId) {
        Match match = matchRepository.findById(matchId)
                .orElseThrow(() -> AppException.notFound("Match not found: " + matchId));
        int cycle = match.getMatchCycle();
        List<Ball> inn1Balls = ballRepository.findByMatchIdAndMatchCycleAndInningsOrderBySeqAsc(matchId, cycle, (short) 1);
        List<Ball> inn2Balls = ballRepository.findByMatchIdAndMatchCycleAndInningsOrderBySeqAsc(matchId, cycle, (short) 2);

        List<MatchHighlightDto> allHighlights = highlightService.getHighlightsForCycle(matchId, cycle, inn1Balls, inn2Balls);
        List<MatchHighlightDto> inn1Highlights = allHighlights.stream().filter(h -> h.innings() == 1).toList();
        List<MatchHighlightDto> inn2Highlights = allHighlights.stream().filter(h -> h.innings() == 2).toList();

        List<InningsFullStatsDto> inningsStats = new ArrayList<>();
        inningsStats.add(buildInningsStats(match, inn1Balls, 1, null, inn1Highlights));
        int inn1Total = inn1Balls.stream().mapToInt(Ball::getTotalRuns).sum();
        if (!inn2Balls.isEmpty() || match.getCurrentInnings() == 2) {
            inningsStats.add(buildInningsStats(match, inn2Balls, 2, inn1Total + 1, inn2Highlights));
        }

        return new MatchFullStatsDto(
                match.getId(),
                match.getTeamA(),
                match.getTeamB(),
                match.getStatus(),
                match.getVenue(),
                match.getTossInfo(),
                match.getOversPerInnings(),
                match.getCurrentInnings(),
                cycle,
                computeResult(match, inn1Total, inn2Balls),
                inningsStats,
                allHighlights,
                highlightService.categorize(allHighlights)
        );
    }

    private InningsFullStatsDto buildInningsStats(
            Match match,
            List<Ball> inningsBalls,
            int inningsNum,
            Integer target,
            List<MatchHighlightDto> highlights
    ) {
        int legalCount = 0;
        int extras = 0;
        int fours = 0;
        int sixes = 0;
        int dotBalls = 0;
        Map<Integer, int[]> byOver = new TreeMap<>();
        for (Ball b : inningsBalls) {
            if (b.isLegal()) {
                legalCount++;
                if (b.getTotalRuns() == 0) dotBalls++;
            }
            extras += b.getRunsExtras();
            if (b.getRunsBatter() == 4) fours++;
            else if (b.getRunsBatter() == 6) sixes++;
            int[] agg = byOver.computeIfAbsent(b.getOverNumber(), k -> new int[3]);
            agg[0] += b.getTotalRuns();
            if (b.isWicket()) agg[1]++;
            if (b.isLegal()) agg[2]++;
        }
        int lastOver = legalCount == 0 ? 1 : (legalCount / 6) + (legalCount % 6 == 0 ? 0 : 1);
        ScorecardDto sc = scorecardCalculator.calculateScorecard(match, inningsBalls, inningsNum, target, lastOver);
        List<OverSummaryDto> overs = byOver.entrySet().stream()
                .map(e -> new OverSummaryDto(e.getKey(), e.getValue()[0], e.getValue()[1], e.getValue()[2]))
                .toList();
        return new InningsFullStatsDto(sc, extras, fours, sixes, dotBalls, overs, highlights);
    }

    /** Batch-loads balls and innings summaries for all matches in 2 queries (avoids N+1 over remote Postgres). */
    public List<MatchDto> toMatchDtos(List<Match> matches) {
        if (matches.isEmpty()) return List.of();
        List<String> ids = matches.stream().map(Match::getId).toList();
        Map<String, List<Ball>> inn1ByMatch = new HashMap<>();
        Map<String, List<Ball>> inn2ByMatch = new HashMap<>();
        for (Ball b : ballRepository.findCurrentCycleBallsByMatchIds(ids)) {
            if (b.getInnings() == 1) {
                inn1ByMatch.computeIfAbsent(b.getMatchId(), k -> new ArrayList<>()).add(b);
            } else if (b.getInnings() == 2) {
                inn2ByMatch.computeIfAbsent(b.getMatchId(), k -> new ArrayList<>()).add(b);
            }
        }
        Map<String, List<InningsSummary>> summariesByMatch = new HashMap<>();
        for (InningsSummary s : inningsSummaryRepository.findCurrentCycleSummariesByMatchIds(ids)) {
            summariesByMatch.computeIfAbsent(s.getMatchId(), k -> new ArrayList<>()).add(s);
        }
        List<MatchDto> out = new ArrayList<>(matches.size());
        for (Match match : matches) {
            String id = match.getId();
            out.add(toMatchDto(
                    match,
                    inn1ByMatch.getOrDefault(id, List.of()),
                    inn2ByMatch.getOrDefault(id, List.of()),
                    summariesByMatch.getOrDefault(id, List.of())
            ));
        }
        return out;
    }

    public MatchDto toMatchDto(Match match) {
        return toMatchDtos(List.of(match)).get(0);
    }

    private MatchDto toMatchDto(
            Match match,
            List<Ball> inn1Balls,
            List<Ball> inn2Balls,
            List<InningsSummary> summaryRows
    ) {
        short innings = match.getCurrentInnings();
        List<Ball> inningsBalls = innings == 2 ? inn2Balls : inn1Balls;
        int inn1Runs = 0;
        for (Ball b : inn1Balls) inn1Runs += b.getTotalRuns();
        Integer target = innings == 2 ? inn1Runs + 1 : null;
        ScorecardDto sc = scorecardCalculator.calculateScorecard(match, inningsBalls, innings, target);
        return new MatchDto(
                match.getId(),
                match.getTeamA(),
                match.getTeamB(),
                match.getStatus(),
                innings,
                match.getCurrentOver(),
                match.getLastSeq(),
                match.getOversPerInnings(),
                match.resolveBattingTeam(innings),
                match.resolveBowlingTeam(innings),
                match.getMode(),
                match.isSimulatorPaused(),
                parseSquad(match.getTeamASquad()),
                parseSquad(match.getTeamBSquad()),
                parseRoles(match.getTeamARoles()),
                parseRoles(match.getTeamBRoles()),
                match.getScheduledAt(),
                match.getTossInfo(),
                match.getVenue(),
                sc,
                formatInningsSummaries(summaryRows),
                new BallScorecardSnapshot(sc.runs(), sc.wickets(), sc.overs(), sc.runRate()),
                computeResult(match, inn1Runs, inn2Balls),
                match.getLeagueId(),
                match.getResultType()
        );
    }

    private String computeResult(Match match, int inn1Runs, List<Ball> inn2Balls) {
        if (!"COMPLETED".equalsIgnoreCase(match.getStatus())) return null;
        if ("DRAW".equalsIgnoreCase(match.getResultType())) return "Match drawn";
        if ("NR".equalsIgnoreCase(match.getResultType())) return "No result";
        if ("TIE".equalsIgnoreCase(match.getResultType())) return "Match tied";
        String team1 = match.resolveBattingTeam(1);
        String team2 = match.resolveBattingTeam(2);
        if (inn2Balls.isEmpty()) {
            return inn1Runs > 0 ? team1 + " posted " + inn1Runs + " runs (Match ended)" : "Match completed";
        }
        int inn2Runs = 0;
        int inn2Wickets = 0;
        for (Ball b : inn2Balls) {
            inn2Runs += b.getTotalRuns();
            if (b.isWicket()) inn2Wickets++;
        }
        if (inn1Runs > inn2Runs) {
            int diff = inn1Runs - inn2Runs;
            return team1 + " won by " + diff + (diff == 1 ? " run" : " runs");
        }
        if (inn2Runs > inn1Runs) {
            int wicketsLeft = Math.max(0, 10 - inn2Wickets);
            return team2 + " won by " + wicketsLeft + (wicketsLeft == 1 ? " wicket" : " wickets");
        }
        return "Match tied";
    }

    private List<Object> formatInningsSummaries(List<InningsSummary> rows) {
        if (rows.isEmpty()) return List.of();
        List<Object> out = new ArrayList<>(rows.size());
        for (InningsSummary row : rows) {
            try {
                List<String> highlights = objectMapper.readValue(
                        row.getHighlightsJson(), new TypeReference<List<String>>() {});
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("innings", row.getInnings());
                item.put("highlights", highlights);
                item.put("createdAt", row.getCreatedAt());
                out.add(item);
            } catch (Exception ignored) {
                // Skip malformed summary row
            }
        }
        return out;
    }

    private List<String> parseSquad(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, new TypeReference<List<String>>() {});
        } catch (Exception e) {
            return List.of();
        }
    }

    private Map<String, String> parseRoles(String json) {
        if (json == null || json.isBlank()) return Map.of();
        try {
            return objectMapper.readValue(json, new TypeReference<Map<String, String>>() {});
        } catch (Exception e) {
            return Map.of();
        }
    }
}
