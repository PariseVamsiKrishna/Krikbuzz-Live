package com.krikbuzz.live.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.krikbuzz.live.dto.BatterStatDto;
import com.krikbuzz.live.dto.BowlerStatDto;
import com.krikbuzz.live.dto.ScorecardDto;
import com.krikbuzz.live.entity.Ball;
import com.krikbuzz.live.entity.InningsSummary;
import com.krikbuzz.live.entity.Match;
import com.krikbuzz.live.event.InningsCompletedEvent;
import com.krikbuzz.live.event.InningsSummaryReadyEvent;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.repository.InningsSummaryRepository;
import com.krikbuzz.live.repository.MatchRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.time.Instant;
import java.util.*;

@Service
public class InningsSummaryService {
    private static final String SYSTEM_PROMPT =
            "You summarize a completed cricket innings using ONLY the provided JSON scorecard. "
                    + "Return ONLY a JSON array of exactly 3 short highlight strings (max 20 words each). "
                    + "Never invent numbers or outside facts.";

    private final MatchRepository matchRepository;
    private final BallRepository ballRepository;
    private final InningsSummaryRepository summaryRepository;
    private final ScorecardCalculator scorecardCalculator;
    private final LlmClient llmClient;
    private final ApplicationEventPublisher eventPublisher;
    private final ObjectMapper objectMapper;

    public InningsSummaryService(
            MatchRepository matchRepository,
            BallRepository ballRepository,
            InningsSummaryRepository summaryRepository,
            ScorecardCalculator scorecardCalculator,
            LlmClient llmClient,
            ApplicationEventPublisher eventPublisher,
            ObjectMapper objectMapper
    ) {
        this.matchRepository = matchRepository;
        this.ballRepository = ballRepository;
        this.summaryRepository = summaryRepository;
        this.scorecardCalculator = scorecardCalculator;
        this.llmClient = llmClient;
        this.eventPublisher = eventPublisher;
        this.objectMapper = objectMapper;
    }

    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void onInningsCompleted(InningsCompletedEvent event) {
        if (summaryRepository.findByMatchIdAndMatchCycleAndInnings(
                event.matchId(), event.matchCycle(), (short) event.innings()).isPresent()) {
            return;
        }
        Match match = matchRepository.findById(event.matchId()).orElse(null);
        if (match == null) return;
        List<Ball> balls = ballRepository.findByMatchIdAndMatchCycleAndInningsOrderBySeqAsc(
                event.matchId(), event.matchCycle(), (short) event.innings());
        if (balls.isEmpty()) return;

        Integer target = event.innings() == 2
                ? ballRepository.sumInningsRuns(event.matchId(), event.matchCycle(), (short) 1) + 1
                : null;
        ScorecardDto sc = scorecardCalculator.calculateScorecard(match, balls, event.innings(), target);
        List<String> highlights = generateHighlights(sc, balls);

        try {
            String json = objectMapper.writeValueAsString(highlights);
            summaryRepository.saveAndFlush(new InningsSummary(
                    event.matchId(), event.matchCycle(), (short) event.innings(), json, Instant.now()));
            eventPublisher.publishEvent(new InningsSummaryReadyEvent(event.matchId(), event.innings(), highlights));
        } catch (DataIntegrityViolationException ignored) {
            // Already generated concurrently
        } catch (Exception ignored) {
            // Never disrupt live feed
        }
    }

    List<String> generateHighlights(ScorecardDto sc, List<Ball> balls) {
        if (llmClient.isConfigured()) {
            try {
                String raw = llmClient.complete(SYSTEM_PROMPT, objectMapper.writeValueAsString(sc), 0.2, 180)
                        .orElse("");
                String cleaned = raw.replaceFirst("^```(?:json)?\\s*", "").replaceFirst("\\s*```$", "").trim();
                if (cleaned.startsWith("[")) {
                    List<String> parsed = objectMapper.readValue(cleaned, new TypeReference<List<String>>() {});
                    List<String> filtered = parsed.stream()
                            .filter(Objects::nonNull)
                            .map(String::trim)
                            .filter(s -> !s.isEmpty())
                            .limit(3)
                            .toList();
                    if (filtered.size() == 3) {
                        return filtered;
                    }
                }
            } catch (Exception ignored) {
                // Fall back deterministically
            }
        }
        return deterministicHighlights(sc, balls);
    }

    private List<String> deterministicHighlights(ScorecardDto sc, List<Ball> balls) {
        int fours = 0;
        int sixes = 0;
        for (Ball b : balls) {
            if (b.getRunsBatter() == 4) fours++;
            else if (b.getRunsBatter() == 6) sixes++;
        }
        String line1 = sc.battingTeam() + " finished on " + sc.runs() + "/" + sc.wickets()
                + " in " + sc.overs() + " overs (RR " + sc.runRate() + ").";

        BatterStatDto topBatter = sc.batters() == null ? null : sc.batters().stream()
                .max(Comparator.comparingInt(BatterStatDto::runs)).orElse(null);
        String line2 = topBatter != null
                ? "Top scorer: " + topBatter.name() + " with " + topBatter.runs() + " (" + topBatter.balls() + "b)."
                : "Boundaries hit: " + fours + " fours and " + sixes + " sixes.";

        BowlerStatDto bestBowler = sc.bowlers() == null ? null : sc.bowlers().stream()
                .max(Comparator.comparingInt(BowlerStatDto::wickets)
                        .thenComparing(b -> -b.economy())).orElse(null);
        String line3 = bestBowler != null
                ? "Best bowling: " + bestBowler.name() + " " + bestBowler.wickets() + "/" + bestBowler.runs()
                        + " (" + bestBowler.overs() + " ov), " + fours + "x4 & " + sixes + "x6 in innings."
                : "Total boundaries: " + fours + " fours and " + sixes + " sixes.";

        return List.of(line1, line2, line3);
    }
}
