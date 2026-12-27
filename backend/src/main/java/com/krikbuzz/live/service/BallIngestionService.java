package com.krikbuzz.live.service;

import com.krikbuzz.live.dto.BallDto;
import com.krikbuzz.live.dto.BallScorecardSnapshot;
import com.krikbuzz.live.dto.ScorecardDto;
import com.krikbuzz.live.dto.SimulateBallRequest;
import com.krikbuzz.live.entity.Ball;
import com.krikbuzz.live.entity.Match;
import com.krikbuzz.live.event.BallRecordedEvent;
import com.krikbuzz.live.event.InningsCompletedEvent;
import com.krikbuzz.live.event.MatchStatusUpdatedEvent;
import com.krikbuzz.live.event.OverCompletedEvent;
import com.krikbuzz.live.exception.AppException;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.repository.MatchRepository;
import com.krikbuzz.live.simulator.CricketStateMachine;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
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
    private final MatchStatusSyncService statusSyncService;
    private final MatchHighlightService highlightService;
    private final LeagueService leagueService;
    private final CricketStateMachine stateMachine;
    private final ApplicationEventPublisher eventPublisher;
    private final ObjectMapper objectMapper;
    private final int defaultOversPerInnings;

    public record RecordBallResult(BallDto ball, ScorecardDto scorecard) {}

    public BallIngestionService(
            MatchRepository matchRepository,
            BallRepository ballRepository,
            ScorecardCalculator scorecardCalculator,
            MatchStatusSyncService statusSyncService,
            MatchHighlightService highlightService,
            LeagueService leagueService,
            CricketStateMachine stateMachine,
            ApplicationEventPublisher eventPublisher,
            ObjectMapper objectMapper,
            @Value("${app.simulator.overs-per-innings:${app.match.overs-per-innings:5}}") int defaultOversPerInnings
    ) {
        this.matchRepository = matchRepository;
        this.ballRepository = ballRepository;
        this.scorecardCalculator = scorecardCalculator;
        this.statusSyncService = statusSyncService;
        this.highlightService = highlightService;
        this.leagueService = leagueService;
        this.stateMachine = stateMachine;
        this.eventPublisher = eventPublisher;
        this.objectMapper = objectMapper;
        this.defaultOversPerInnings = defaultOversPerInnings;
    }

    @Transactional
    public RecordBallResult recordBall(String matchId, SimulateBallRequest req) {
        Match match = matchRepository.findByIdForUpdate(matchId)
                .orElseThrow(() -> AppException.notFound("Match not found: " + matchId));
        if ("COMPLETED".equalsIgnoreCase(match.getStatus())) {
            throw AppException.conflict("Cannot record balls on a completed match");
        }

        int cycle = match.getMatchCycle();
        short innings = match.getCurrentInnings();
        int oversPerInnings = match.getOversPerInnings() > 0 ? match.getOversPerInnings() : defaultOversPerInnings;
        List<Ball> existing = ballRepository.findByMatchIdAndMatchCycleAndInningsOrderBySeqAsc(matchId, cycle, innings);

        int legalBefore = 0;
        for (Ball b : existing) {
            if (b.isLegal()) legalBefore++;
        }
        int overNumber = (legalBefore / 6) + 1;
        int ballInOver = (legalBefore % 6) + 1;

        String battingTeam = match.resolveBattingTeam(innings);
        boolean battingIsTeamA = battingTeam.equalsIgnoreCase(match.getTeamA());
        List<String> battingSquad = parseSquad(battingIsTeamA ? match.getTeamASquad() : match.getTeamBSquad());
        List<String> bowlingSquad = parseSquad(battingIsTeamA ? match.getTeamBSquad() : match.getTeamASquad());

        CricketStateMachine.DeliveryOutcome outcome = stateMachine.resolve(
                req, innings, overNumber, existing, battingSquad, bowlingSquad, battingIsTeamA);
        boolean isLegal = scorecardCalculator.isLegalDelivery(outcome.extraType());
        int nextSeq = match.getLastSeq() + 1;

        String customCommentary = (req != null && req.commentary() != null && !req.commentary().trim().isEmpty())
                ? req.commentary().trim()
                : null;
        if (customCommentary != null && customCommentary.length() > 300) {
            customCommentary = customCommentary.substring(0, 300);
        }
        boolean shouldGenerateAi = customCommentary == null
                && (req == null || req.generateAiCommentary() == null || req.generateAiCommentary());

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
        if (req != null && req.nonStriker() != null && !req.nonStriker().trim().isEmpty()) {
            ball.setNonStriker(req.nonStriker().trim());
        }
        if (outcome.isWicket()) {
            String outPlayer = (req != null && req.playerOut() != null && !req.playerOut().trim().isEmpty())
                    ? req.playerOut().trim()
                    : outcome.batterName();
            ball.setPlayerOut(outPlayer);
        }
        ball.setBowlerName(outcome.bowlerName());
        ball.setAiCommentary(customCommentary);
        ball.setCreatedAt(Instant.now());
        ballRepository.save(ball);
        highlightService.recordHighlightsForBall(ball, existing);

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

        boolean isManual = "MANUAL".equalsIgnoreCase(match.getMode());
        match.setLastSeq(nextSeq);
        if (inningsCompleted) {
            if (innings == 1) {
                match.setCurrentInnings((short) 2);
                match.setCurrentOver(1);
                match.setStatus("LIVE");
            } else if (isManual) {
                match.setStatus("COMPLETED");
                match.setCurrentOver(Math.max(1, (legalAfter / 6) + (overCompleted ? 0 : 1)));
            } else {
                // Endless demo loop — NEVER reset lastSeq
                match.setMatchCycle(cycle + 1);
                match.setCurrentInnings((short) 1);
                match.setCurrentOver(1);
                match.setStatus("LIVE");
            }
        } else {
            match.setStatus("LIVE");
            match.setCurrentOver((legalAfter / 6) + 1);
        }
        match.setUpdatedAt(Instant.now());
        matchRepository.save(match);
        if ("COMPLETED".equalsIgnoreCase(match.getStatus())) {
            leagueService.recordMatchResultIfEligible(match);
        }
        statusSyncService.sync(match);

        BallDto ballDto = scorecardCalculator.toBallDto(
                ball, new BallScorecardSnapshot(rawSc.runs(), rawSc.wickets(), rawSc.overs(), rawSc.runRate()));
        ScorecardDto emittedSc;
        if (inningsCompleted && (innings == 1 || !isManual)) {
            // Emit the fresh next-innings scorecard so clients advance cleanly instead of sticking on the finished innings
            int nextInnings = match.getCurrentInnings();
            Integer nextTarget = nextInnings == 2 ? rawSc.runs() + 1 : null;
            emittedSc = scorecardCalculator.calculateScorecard(match, List.of(), nextInnings, nextTarget, 1);
        } else {
            emittedSc = new ScorecardDto(
                    rawSc.innings(), rawSc.battingTeam(), rawSc.bowlingTeam(), rawSc.runs(), rawSc.wickets(),
                    rawSc.legalBalls(), rawSc.overs(), rawSc.runRate(), match.getCurrentOver(),
                    rawSc.target(), rawSc.batters(), rawSc.bowlers()
            );
        }

        eventPublisher.publishEvent(new BallRecordedEvent(matchId, cycle, nextSeq, ballDto, emittedSc, shouldGenerateAi));

        if (overCompleted) {
            int overRuns = 0;
            for (Ball b : updated) {
                if (b.getOverNumber() == overNumber) overRuns += b.getTotalRuns();
            }
            eventPublisher.publishEvent(new OverCompletedEvent(matchId, cycle, innings, overNumber, overRuns));
        }
        if (inningsCompleted) {
            eventPublisher.publishEvent(new InningsCompletedEvent(matchId, cycle, innings));
            if ("COMPLETED".equalsIgnoreCase(match.getStatus())) {
                eventPublisher.publishEvent(new MatchStatusUpdatedEvent(
                        matchId, "COMPLETED", match.getTossInfo(), match.getVenue(),
                        match.isSimulatorPaused(), match.getMode()));
            }
        }

        return new RecordBallResult(ballDto, emittedSc);
    }

    private List<String> parseSquad(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, new TypeReference<List<String>>() {});
        } catch (Exception e) {
            return List.of();
        }
    }
}
