package com.krikbuzz.live.service;

import com.krikbuzz.live.dto.BallDto;
import com.krikbuzz.live.dto.BallScorecardSnapshot;
import com.krikbuzz.live.dto.MatchDto;
import com.krikbuzz.live.dto.ScorecardDto;
import com.krikbuzz.live.entity.Ball;
import com.krikbuzz.live.entity.Match;
import com.krikbuzz.live.exception.AppException;
import com.krikbuzz.live.repository.BallRepository;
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
    private final ScorecardCalculator scorecardCalculator;
    private final ObjectMapper objectMapper;

    public MatchService(
            MatchRepository matchRepository,
            BallRepository ballRepository,
            ScorecardCalculator scorecardCalculator,
            ObjectMapper objectMapper
    ) {
        this.matchRepository = matchRepository;
        this.ballRepository = ballRepository;
        this.scorecardCalculator = scorecardCalculator;
        this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public List<MatchDto> getAllMatches() {
        return matchRepository.findAll().stream().map(this::toMatchDto).toList();
    }

    @Transactional(readOnly = true)
    public List<MatchDto> getMatchesByStatuses(List<String> statuses) {
        List<String> normalized = statuses.stream().map(s -> s.toUpperCase(Locale.ROOT)).toList();
        return matchRepository.findByStatuses(normalized).stream().map(this::toMatchDto).toList();
    }

    @Transactional(readOnly = true)
    public List<BallDto> getBallsSince(String matchId, int since) {
        if (!matchRepository.existsById(matchId)) {
            throw AppException.notFound("Match not found: " + matchId);
        }
        int safeSince = Math.max(0, since);
        List<Ball> balls = ballRepository.findByMatchIdAndSeqGreaterThanOrderBySeqAsc(matchId, safeSince);
        if (balls.isEmpty()) return List.of();

        Map<String, int[]> baseline = new HashMap<>();
        if (safeSince > 0) {
            Set<String> seen = new HashSet<>();
            for (Ball b : balls) {
                String key = b.getMatchCycle() + ":" + b.getInnings();
                if (seen.add(key)) {
                    Object[] raw = ballRepository.sumStateUpToSeq(matchId, b.getMatchCycle(), b.getInnings(), safeSince);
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

    public MatchDto toMatchDto(Match match) {
        int cycle = match.getMatchCycle();
        short innings = match.getCurrentInnings();
        List<Ball> inningsBalls = ballRepository.findByMatchIdAndMatchCycleAndInningsOrderBySeqAsc(match.getId(), cycle, innings);
        Integer target = innings == 2 ? ballRepository.sumInningsRuns(match.getId(), cycle, (short) 1) + 1 : null;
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
                List.of(),
                new BallScorecardSnapshot(sc.runs(), sc.wickets(), sc.overs(), sc.runRate()),
                computeResult(match, cycle)
        );
    }

    private String computeResult(Match match, int cycle) {
        if (!"COMPLETED".equalsIgnoreCase(match.getStatus())) return null;
        String team1 = match.resolveBattingTeam(1);
        String team2 = match.resolveBattingTeam(2);
        int inn1Runs = ballRepository.sumInningsRuns(match.getId(), cycle, (short) 1);
        List<Ball> inn2Balls = ballRepository.findByMatchIdAndMatchCycleAndInningsOrderBySeqAsc(match.getId(), cycle, (short) 2);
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
