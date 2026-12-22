package com.krikbuzz.live.match;

import com.krikbuzz.live.common.AppException;
import com.krikbuzz.live.common.events.BallRecordedEvent;
import com.krikbuzz.live.common.events.InningsCompletedEvent;
import com.krikbuzz.live.common.events.OverCompletedEvent;
import com.krikbuzz.live.match.dto.BallDto;
import com.krikbuzz.live.match.dto.BallScorecardSnapshot;
import com.krikbuzz.live.match.dto.ScorecardDto;
import com.krikbuzz.live.simulator.CricketStateMachine;
import com.krikbuzz.live.simulator.SimulateBallRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Service
public class BallIngestionService {
    private final MatchRepository matchRepository;
    private final BallRepository ballRepository;
    private final ScorecardCalculator scorecardCalculator;
    private final CricketStateMachine stateMachine;
    private final ApplicationEventPublisher eventPublisher;
    private final int oversPerInnings;

    public record RecordBallResult(BallDto ball, ScorecardDto scorecard) {}

    public BallIngestionService(
            MatchRepository matchRepository,
            BallRepository ballRepository,
            ScorecardCalculator scorecardCalculator,
            CricketStateMachine stateMachine,
            ApplicationEventPublisher eventPublisher,
            @Value("${app.simulator.overs-per-innings:${app.match.overs-per-innings:5}}") int oversPerInnings
    ) {
        this.matchRepository = matchRepository;
        this.ballRepository = ballRepository;
        this.scorecardCalculator = scorecardCalculator;
        this.stateMachine = stateMachine;
        this.eventPublisher = eventPublisher;
        this.oversPerInnings = oversPerInnings;
    }

    @Transactional
    public RecordBallResult recordBall(String matchId, SimulateBallRequest req) {
        Match match = matchRepository.findByIdForUpdate(matchId)
                .orElseThrow(() -> AppException.notFound("Match not found: " + matchId));

        int cycle = match.getMatchCycle();
        short innings = match.getCurrentInnings();
        List<Ball> existing = ballRepository.findByMatchIdAndMatchCycleAndInningsOrderBySeqAsc(matchId, cycle, innings);

        int legalBefore = 0;
        for (Ball b : existing) {
            if (b.isLegal()) legalBefore++;
        }
        int overNumber = (legalBefore / 6) + 1;
        int ballInOver = (legalBefore % 6) + 1;

        CricketStateMachine.DeliveryOutcome outcome = stateMachine.resolve(req, innings, overNumber, existing);
        boolean isLegal = scorecardCalculator.isLegalDelivery(outcome.extraType());
        int nextSeq = match.getLastSeq() + 1;

        Ball ball = new Ball();
        ball.setMatchId(matchId);
        ball.setMatchCycle(cycle);
        ball.setSeq(nextSeq);
        ball.setInnings(innings);
        ball.setOverNumber(overNumber);
        ball.setBallInOver(ballInOver);
        ball.setLegal(isLegal);
        ball.setRunsBatter(outcome.runsBatter());
        ball.setRunsExtras(outcome.runsExtras());
        ball.setExtraType(outcome.extraType());
        ball.setWicket(outcome.isWicket());
        ball.setWicketType(outcome.wicketType());
        ball.setBatterName(outcome.batterName());
        ball.setBowlerName(outcome.bowlerName());
        ball.setCreatedAt(Instant.now());
        ballRepository.save(ball);

        List<Ball> updated = new ArrayList<>(existing.size() + 1);
        updated.addAll(existing);
        updated.add(ball);

        Integer target = innings == 2 ? ballRepository.sumInningsRuns(matchId, cycle, (short) 1) + 1 : null;
        ScorecardDto rawSc = scorecardCalculator.calculateScorecard(match, updated, innings, target, overNumber);
        int legalAfter = rawSc.legalBalls();
        boolean overCompleted = isLegal && legalAfter > 0 && (legalAfter % 6 == 0);
        boolean inningsCompleted = rawSc.wickets() >= 10
                || legalAfter >= oversPerInnings * 6
                || (innings == 2 && target != null && rawSc.runs() >= target);

        match.setLastSeq(nextSeq);
        match.setStatus("LIVE");
        if (inningsCompleted) {
            if (innings == 1) {
                match.setCurrentInnings((short) 2);
                match.setCurrentOver(1);
            } else {
                match.setMatchCycle(cycle + 1);
                match.setCurrentInnings((short) 1);
                match.setCurrentOver(1);
            }
        } else {
            match.setCurrentOver((legalAfter / 6) + 1);
        }
        match.setUpdatedAt(Instant.now());
        matchRepository.save(match);

        BallDto ballDto = scorecardCalculator.toBallDto(
                ball, new BallScorecardSnapshot(rawSc.runs(), rawSc.wickets(), rawSc.overs(), rawSc.runRate()));
        ScorecardDto emittedSc = new ScorecardDto(
                rawSc.innings(), rawSc.battingTeam(), rawSc.bowlingTeam(), rawSc.runs(), rawSc.wickets(),
                rawSc.legalBalls(), rawSc.overs(), rawSc.runRate(), match.getCurrentOver(),
                rawSc.target(), rawSc.batters(), rawSc.bowlers()
        );

        // Published strictly AFTER_COMMIT by BallEventBroadcastListener (zero DB/WS skew)
        eventPublisher.publishEvent(new BallRecordedEvent(matchId, cycle, nextSeq, ballDto, emittedSc));

        if (overCompleted) {
            int overRuns = 0;
            for (Ball b : updated) {
                if (b.getOverNumber() == overNumber) {
                    overRuns += b.getTotalRuns();
                }
            }
            eventPublisher.publishEvent(new OverCompletedEvent(matchId, cycle, innings, overNumber, overRuns));
        }

        if (inningsCompleted) {
            eventPublisher.publishEvent(new InningsCompletedEvent(matchId, cycle, innings));
        }

        return new RecordBallResult(ballDto, emittedSc);
    }
}
