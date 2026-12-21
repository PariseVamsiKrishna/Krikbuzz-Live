package com.krikbuzz.live.match;

import com.krikbuzz.live.common.AppException;
import com.krikbuzz.live.match.dto.BallDto;
import com.krikbuzz.live.match.dto.MatchDto;
import com.krikbuzz.live.match.dto.ScorecardDto;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class MatchService {
    private final MatchRepository matchRepository;
    private final BallRepository ballRepository;
    private final ScorecardCalculator scorecardCalculator;

    public MatchService(
            MatchRepository matchRepository,
            BallRepository ballRepository,
            ScorecardCalculator scorecardCalculator
    ) {
        this.matchRepository = matchRepository;
        this.ballRepository = ballRepository;
        this.scorecardCalculator = scorecardCalculator;
    }

    @Transactional(readOnly = true)
    public List<MatchDto> getAllMatches() {
        return matchRepository.findAll().stream().map(this::toMatchDto).toList();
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

    private MatchDto toMatchDto(Match match) {
        int cycle = match.getMatchCycle();
        short innings = match.getCurrentInnings();
        List<Ball> inningsBalls = ballRepository.findByMatchIdAndMatchCycleAndInningsOrderBySeqAsc(match.getId(), cycle, innings);
        Integer target = innings == 2 ? ballRepository.sumInningsRuns(match.getId(), cycle, (short) 1) + 1 : null;
        ScorecardDto sc = scorecardCalculator.calculateScorecard(match, inningsBalls, innings, target);
        return new MatchDto(
                match.getId(), match.getTeamA(), match.getTeamB(), match.getStatus(),
                innings, match.getCurrentOver(), match.getLastSeq(), sc, List.of()
        );
    }
}
