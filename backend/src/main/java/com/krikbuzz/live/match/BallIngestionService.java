package com.krikbuzz.live.match;

import com.krikbuzz.live.common.AppException;
import com.krikbuzz.live.match.dto.BallDto;
import com.krikbuzz.live.match.dto.BallScorecardSnapshot;
import com.krikbuzz.live.match.dto.ScorecardDto;
import com.krikbuzz.live.match.dto.SimulateBallRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Random;

@Service
public class BallIngestionService {
    private static final String[] TEAM_A_BATTERS = {
            "R. Sharma", "V. Kohli", "S. Yadav", "H. Pandya", "R. Jadeja",
            "K. Rahul", "R. Pant", "S. Gill", "S. Iyer", "A. Patel", "J. Bumrah"
    };
    private static final String[] TEAM_B_BATTERS = {
            "T. Head", "M. Marsh", "S. Smith", "G. Maxwell", "M. Stoinis",
            "T. David", "M. Wade", "P. Cummins", "M. Starc", "A. Zampa", "J. Hazlewood"
    };
    private static final String[] TEAM_A_BOWLERS = {"J. Bumrah", "M. Shami", "M. Siraj", "H. Pandya", "R. Jadeja"};
    private static final String[] TEAM_B_BOWLERS = {"M. Starc", "P. Cummins", "J. Hazlewood", "A. Zampa", "G. Maxwell"};

    private final MatchRepository matchRepository;
    private final BallRepository ballRepository;
    private final ScorecardCalculator scorecardCalculator;
    private final int oversPerInnings;
    private final Random random = new Random();

    public BallIngestionService(
            MatchRepository matchRepository,
            BallRepository ballRepository,
            ScorecardCalculator scorecardCalculator,
            @Value("${app.match.overs-per-innings:5}") int oversPerInnings
    ) {
        this.matchRepository = matchRepository;
        this.ballRepository = ballRepository;
        this.scorecardCalculator = scorecardCalculator;
        this.oversPerInnings = oversPerInnings;
    }

    @Transactional
    public BallDto recordBall(String matchId, SimulateBallRequest req) {
        Match match = matchRepository.findByIdForUpdate(matchId)
                .orElseThrow(() -> AppException.notFound("Match not found: " + matchId));

        int cycle = match.getMatchCycle();
        short innings = match.getCurrentInnings();
        List<Ball> existing = ballRepository.findByMatchIdAndMatchCycleAndInningsOrderBySeqAsc(matchId, cycle, innings);

        int legalBefore = 0;
        int wicketsBefore = 0;
        for (Ball b : existing) {
            if (b.isLegal()) legalBefore++;
            if (b.isWicket()) wicketsBefore++;
        }
        int overNumber = (legalBefore / 6) + 1;
        int ballInOver = (legalBefore % 6) + 1;

        String[] batters = innings == 1 ? TEAM_A_BATTERS : TEAM_B_BATTERS;
        String[] bowlers = innings == 1 ? TEAM_B_BOWLERS : TEAM_A_BOWLERS;
        String defaultBatter = batters[Math.min(wicketsBefore, batters.length - 1)];
        String defaultBowler = bowlers[(overNumber - 1) % bowlers.length];

        String extraType;
        int runsBatter;
        int runsExtras;
        boolean isWicket;
        String wicketType = null;

        if (req == null || (req.runsBatter() == null && req.isWicket() == null && req.extraType() == null && req.runsExtras() == null)) {
            int roll = random.nextInt(100);
            if (roll < 18) { runsBatter = 0; runsExtras = 0; extraType = "NONE"; isWicket = false; }
            else if (roll < 44) { runsBatter = 1; runsExtras = 0; extraType = "NONE"; isWicket = false; }
            else if (roll < 60) { runsBatter = 2; runsExtras = 0; extraType = "NONE"; isWicket = false; }
            else if (roll < 76) { runsBatter = 4; runsExtras = 0; extraType = "NONE"; isWicket = false; }
            else if (roll < 86) { runsBatter = 6; runsExtras = 0; extraType = "NONE"; isWicket = false; }
            else if (roll < 92) { runsBatter = 0; runsExtras = 0; extraType = "NONE"; isWicket = true; wicketType = "CAUGHT"; }
            else if (roll < 96) { runsBatter = 0; runsExtras = 1; extraType = "WIDE"; isWicket = false; }
            else { runsBatter = 1; runsExtras = 1; extraType = "NO_BALL"; isWicket = false; }
        } else {
            extraType = (req.extraType() == null || req.extraType().isBlank())
                    ? "NONE" : req.extraType().trim().toUpperCase(Locale.ROOT);
            runsBatter = req.runsBatter() == null ? 0 : Math.max(0, req.runsBatter());
            runsExtras = req.runsExtras() != null
                    ? Math.max(0, req.runsExtras())
                    : (("WIDE".equals(extraType) || "NO_BALL".equals(extraType)) ? 1 : 0);
            isWicket = Boolean.TRUE.equals(req.isWicket());
            if (isWicket) {
                wicketType = (req.wicketType() != null && !req.wicketType().isBlank())
                        ? req.wicketType().trim().toUpperCase(Locale.ROOT) : "CAUGHT";
            }
        }

        boolean isLegal = scorecardCalculator.isLegalDelivery(extraType);
        int nextSeq = match.getLastSeq() + 1;

        Ball ball = new Ball();
        ball.setMatchId(matchId);
        ball.setMatchCycle(cycle);
        ball.setSeq(nextSeq);
        ball.setInnings(innings);
        ball.setOverNumber(overNumber);
        ball.setBallInOver(ballInOver);
        ball.setLegal(isLegal);
        ball.setRunsBatter(runsBatter);
        ball.setRunsExtras(runsExtras);
        ball.setExtraType(extraType);
        ball.setWicket(isWicket);
        ball.setWicketType(wicketType);
        ball.setBatterName(req != null && req.batterName() != null && !req.batterName().isBlank() ? req.batterName().trim() : defaultBatter);
        ball.setBowlerName(req != null && req.bowlerName() != null && !req.bowlerName().isBlank() ? req.bowlerName().trim() : defaultBowler);
        ball.setCreatedAt(Instant.now());
        ballRepository.save(ball);

        List<Ball> updated = new ArrayList<>(existing.size() + 1);
        updated.addAll(existing);
        updated.add(ball);

        Integer target = innings == 2 ? ballRepository.sumInningsRuns(matchId, cycle, (short) 1) + 1 : null;
        ScorecardDto sc = scorecardCalculator.calculateScorecard(match, updated, innings, target);
        boolean inningsDone = sc.wickets() >= 10
                || sc.legalBalls() >= oversPerInnings * 6
                || (innings == 2 && target != null && sc.runs() >= target);

        match.setLastSeq(nextSeq);
        match.setStatus("LIVE");
        if (inningsDone) {
            if (innings == 1) {
                match.setCurrentInnings((short) 2);
                match.setCurrentOver(1);
            } else {
                match.setMatchCycle(cycle + 1);
                match.setCurrentInnings((short) 1);
                match.setCurrentOver(1);
            }
        } else {
            match.setCurrentOver((sc.legalBalls() / 6) + 1);
        }
        match.setUpdatedAt(Instant.now());
        matchRepository.save(match);

        return scorecardCalculator.toBallDto(ball, new BallScorecardSnapshot(sc.runs(), sc.wickets(), sc.overs(), sc.runRate()));
    }
}
