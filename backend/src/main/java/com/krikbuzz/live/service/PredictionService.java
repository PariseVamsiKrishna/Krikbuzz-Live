package com.krikbuzz.live.service;

import com.krikbuzz.live.dto.CreatePredictionRequest;
import com.krikbuzz.live.dto.LeaderboardEntryDto;
import com.krikbuzz.live.dto.PredictionDto;
import com.krikbuzz.live.entity.Ball;
import com.krikbuzz.live.entity.Match;
import com.krikbuzz.live.entity.Prediction;
import com.krikbuzz.live.event.InningsCompletedEvent;
import com.krikbuzz.live.event.LeaderboardUpdatedEvent;
import com.krikbuzz.live.event.OverCompletedEvent;
import com.krikbuzz.live.exception.AppException;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.repository.MatchRepository;
import com.krikbuzz.live.repository.PredictionRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class PredictionService {
    private static final Set<String> VALID_BUCKETS = Set.of("0-5", "6-10", "11+");
    private static final int LEADERBOARD_LIMIT = 50;

    private final PredictionRepository predictionRepository;
    private final MatchRepository matchRepository;
    private final BallRepository ballRepository;
    private final ApplicationEventPublisher eventPublisher;

    public PredictionService(
            PredictionRepository predictionRepository,
            MatchRepository matchRepository,
            BallRepository ballRepository,
            ApplicationEventPublisher eventPublisher
    ) {
        this.predictionRepository = predictionRepository;
        this.matchRepository = matchRepository;
        this.ballRepository = ballRepository;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public PredictionDto placePrediction(String matchId, UUID userId, CreatePredictionRequest req) {
        if (req == null || req.bucket() == null || !VALID_BUCKETS.contains(req.bucket().trim())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "Bucket must be one of: 0-5, 6-10, 11+");
        }
        if (req.innings() == null || req.over() == null || req.innings() < 1 || req.over() < 1) {
            throw new AppException(HttpStatus.BAD_REQUEST, "Valid innings and over are required");
        }
        Match match = matchRepository.findByIdForUpdate(matchId)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "Match not found"));
        if (!"LIVE".equalsIgnoreCase(match.getStatus())) {
            throw new AppException(HttpStatus.CONFLICT, "Predictions are only open for live matches");
        }
        int innings = req.innings();
        int over = req.over();
        int maxOvers = Math.max(1, match.getOversPerInnings());
        if (over > maxOvers) {
            throw new AppException(HttpStatus.BAD_REQUEST, "Over exceeds match overs per innings");
        }
        if (innings != match.getCurrentInnings() || over <= match.getCurrentOver()) {
            throw new AppException(HttpStatus.CONFLICT, "Over " + over + " is already locked");
        }

        Prediction prediction = new Prediction(
                matchId,
                match.getMatchCycle(),
                userId,
                (short) innings,
                over,
                req.bucket().trim(),
                Instant.now()
        );
        try {
            Prediction saved = predictionRepository.saveAndFlush(prediction);
            return toDto(saved);
        } catch (DataIntegrityViolationException ex) {
            throw new AppException(HttpStatus.CONFLICT, "Prediction already submitted for this over");
        }
    }

    @Transactional(readOnly = true)
    public List<PredictionDto> getMyPredictions(String matchId, UUID userId) {
        Match match = matchRepository.findById(matchId)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "Match not found"));
        return predictionRepository
                .findByMatchIdAndMatchCycleAndUserIdOrderByInningsAscOverNumberAsc(
                        matchId, match.getMatchCycle(), userId)
                .stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<LeaderboardEntryDto> getLeaderboard(String matchId) {
        Match match = matchRepository.findById(matchId)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "Match not found"));
        return buildLeaderboard(matchId, match.getMatchCycle());
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void onOverCompleted(OverCompletedEvent event) {
        List<Prediction> pending = predictionRepository
                .findByMatchIdAndMatchCycleAndInningsAndOverNumberAndScoredFalse(
                        event.matchId(), event.matchCycle(), (short) event.innings(), event.overNumber());
        if (pending.isEmpty()) {
            return;
        }
        for (Prediction p : pending) {
            p.setPointsAwarded(scoreBucket(p.getBucket(), event.totalRunsInOver()));
            p.setScored(true);
        }
        predictionRepository.saveAll(pending);
        List<LeaderboardEntryDto> board = buildLeaderboard(event.matchId(), event.matchCycle());
        eventPublisher.publishEvent(new LeaderboardUpdatedEvent(event.matchId(), board));
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void onInningsCompleted(InningsCompletedEvent event) {
        List<Prediction> pending = predictionRepository
                .findByMatchIdAndMatchCycleAndInningsAndScoredFalse(
                        event.matchId(), event.matchCycle(), (short) event.innings());
        if (pending.isEmpty()) {
            return;
        }
        List<Ball> inningsBalls = ballRepository.findByMatchIdAndMatchCycleAndInningsOrderBySeqAsc(
                event.matchId(), event.matchCycle(), (short) event.innings());
        Map<Integer, Integer> runsByOver = new HashMap<>();
        for (Ball b : inningsBalls) {
            runsByOver.merge(b.getOverNumber(), b.getTotalRuns(), Integer::sum);
        }
        List<Prediction> toScore = new ArrayList<>();
        for (Prediction p : pending) {
            Integer overRuns = runsByOver.get(p.getOverNumber());
            if (overRuns != null) {
                p.setPointsAwarded(scoreBucket(p.getBucket(), overRuns));
                p.setScored(true);
                toScore.add(p);
            }
        }
        if (toScore.isEmpty()) {
            return;
        }
        predictionRepository.saveAll(toScore);
        List<LeaderboardEntryDto> board = buildLeaderboard(event.matchId(), event.matchCycle());
        eventPublisher.publishEvent(new LeaderboardUpdatedEvent(event.matchId(), board));
    }

    public static int scoreBucket(String bucket, int actualRuns) {
        int predicted = bucketIndex(bucket);
        int actual = actualRuns <= 5 ? 0 : (actualRuns <= 10 ? 1 : 2);
        int diff = Math.abs(predicted - actual);
        if (diff == 0) return 10;
        if (diff == 1) return 3;
        return 0;
    }

    private static int bucketIndex(String bucket) {
        if ("0-5".equals(bucket)) return 0;
        if ("6-10".equals(bucket)) return 1;
        return 2;
    }

    private List<LeaderboardEntryDto> buildLeaderboard(String matchId, int cycle) {
        List<Object[]> rows = predictionRepository.aggregateLeaderboard(
                matchId, cycle, PageRequest.of(0, LEADERBOARD_LIMIT));
        List<LeaderboardEntryDto> out = new ArrayList<>(rows.size());
        int rank = 1;
        for (Object[] r : rows) {
            out.add(new LeaderboardEntryDto(
                    rank++,
                    (UUID) r[0],
                    (String) r[1],
                    ((Number) r[2]).intValue(),
                    ((Number) r[3]).intValue(),
                    ((Number) r[4]).intValue()
            ));
        }
        return out;
    }

    private PredictionDto toDto(Prediction p) {
        return new PredictionDto(
                p.getId(),
                p.getMatchId(),
                p.getInnings(),
                p.getOverNumber(),
                p.getBucket(),
                p.getPointsAwarded(),
                p.isScored()
        );
    }
}
