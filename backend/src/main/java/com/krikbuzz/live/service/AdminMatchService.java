package com.krikbuzz.live.service;

import com.krikbuzz.live.dto.CreateMatchRequest;
import com.krikbuzz.live.dto.MatchDto;
import com.krikbuzz.live.dto.UpdateMatchRequest;
import com.krikbuzz.live.entity.Ball;
import com.krikbuzz.live.entity.Match;
import com.krikbuzz.live.event.CommentaryUpdatedEvent;
import com.krikbuzz.live.event.InningsCompletedEvent;
import com.krikbuzz.live.event.MatchStatusUpdatedEvent;
import com.krikbuzz.live.exception.AppException;
import com.krikbuzz.live.realtime.BallReplayCache;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.repository.MatchRepository;
import com.krikbuzz.live.security.AuthPrincipal;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.util.*;

@Service
public class AdminMatchService {
    private static final Set<String> VALID_MODES = Set.of("MANUAL", "SIMULATED");
    private static final Set<String> VALID_STATUSES = Set.of("LIVE", "UPCOMING", "COMPLETED");

    private final MatchRepository matchRepository;
    private final BallRepository ballRepository;
    private final MatchService matchService;
    private final MatchStatusSyncService statusSyncService;
    private final LeagueService leagueService;
    private final BallCommentaryService commentaryService;
    private final BallReplayCache replayCache;
    private final ApplicationEventPublisher eventPublisher;
    private final ObjectMapper objectMapper;
    private final TransactionTemplate writeTx;

    public AdminMatchService(
            MatchRepository matchRepository,
            BallRepository ballRepository,
            MatchService matchService,
            MatchStatusSyncService statusSyncService,
            LeagueService leagueService,
            BallCommentaryService commentaryService,
            BallReplayCache replayCache,
            ApplicationEventPublisher eventPublisher,
            ObjectMapper objectMapper,
            PlatformTransactionManager txManager
    ) {
        this.matchRepository = matchRepository;
        this.ballRepository = ballRepository;
        this.matchService = matchService;
        this.statusSyncService = statusSyncService;
        this.leagueService = leagueService;
        this.commentaryService = commentaryService;
        this.replayCache = replayCache;
        this.eventPublisher = eventPublisher;
        this.objectMapper = objectMapper;
        this.writeTx = new TransactionTemplate(txManager);
    }

    @Transactional(readOnly = true)
    public List<MatchDto> getActiveMatches() {
        return matchService.getMatchesByStatuses(List.of("UPCOMING", "LIVE"));
    }

    @Transactional
    public MatchDto createMatch(CreateMatchRequest req, AuthPrincipal principal) {
        if (req == null || isBlank(req.teamA()) || isBlank(req.teamB())) {
            throw AppException.badRequest("teamA and teamB are required");
        }
        String teamA = req.teamA().trim();
        String teamB = req.teamB().trim();
        if (teamA.length() > 80 || teamB.length() > 80) {
            throw AppException.badRequest("Team names must be 80 characters or fewer");
        }
        if (teamA.equalsIgnoreCase(teamB)) {
            throw AppException.badRequest("teamA and teamB must be distinct");
        }

        int overs = req.oversPerInnings() == null ? 5 : req.oversPerInnings();
        if (overs < 1 || overs > 500) {
            throw AppException.badRequest("oversPerInnings must be between 1 and 500");
        }

        String id = isBlank(req.id()) ? generateSlug(teamA, teamB) : slugify(req.id());
        if (id.isEmpty()) {
            id = generateSlug(teamA, teamB);
        }
        if (id.length() > 64) {
            throw AppException.badRequest("Match id must be 64 characters or fewer");
        }
        if (matchRepository.existsById(id)) {
            throw AppException.conflict("Match with id '" + id + "' already exists");
        }

        String mode = isBlank(req.mode()) ? "MANUAL" : req.mode().trim().toUpperCase(Locale.ROOT);
        if (!VALID_MODES.contains(mode)) {
            throw AppException.badRequest("mode must be MANUAL or SIMULATED");
        }

        String status = isBlank(req.status()) ? "LIVE" : req.status().trim().toUpperCase(Locale.ROOT);
        if (!VALID_STATUSES.contains(status)) {
            throw AppException.badRequest("status must be LIVE, UPCOMING, or COMPLETED");
        }

        String battingFirst;
        if (isBlank(req.battingFirst())) {
            battingFirst = teamA;
        } else if (req.battingFirst().trim().equalsIgnoreCase(teamA)) {
            battingFirst = teamA;
        } else if (req.battingFirst().trim().equalsIgnoreCase(teamB)) {
            battingFirst = teamB;
        } else {
            throw AppException.badRequest("battingFirst must match teamA or teamB");
        }
        String bowlingFirst = battingFirst.equals(teamA) ? teamB : teamA;

        Match match = new Match();
        match.setId(id);
        match.setTeamA(teamA);
        match.setTeamB(teamB);
        match.setStatus(status);
        match.setCurrentInnings((short) 1);
        match.setCurrentOver(1);
        match.setMatchCycle(1);
        match.setLastSeq(0);
        match.setOversPerInnings(overs);
        match.setBattingTeam(battingFirst);
        match.setBowlingTeam(bowlingFirst);
        match.setMode(mode);
        match.setSimulatorPaused("MANUAL".equals(mode));
        match.setTeamASquad(serializeSquad(req.teamASquad()));
        match.setTeamBSquad(serializeSquad(req.teamBSquad()));
        match.setTeamARoles(serializeRoles(req.teamARoles()));
        match.setTeamBRoles(serializeRoles(req.teamBRoles()));
        match.setScheduledAt(req.scheduledAt());
        match.setTossInfo(trimOrNull(req.tossInfo(), 160));
        match.setVenue(trimOrNull(req.venue(), 120));
        if (!isBlank(req.leagueId())) {
            String leagueId = req.leagueId().trim();
            leagueService.validateLeagueExists(leagueId);
            match.setLeagueId(leagueId);
        }
        match.setCreatedBy(principal != null ? principal.userId() : null);
        match.setUpdatedAt(Instant.now());
        matchRepository.save(match);
        statusSyncService.sync(match);
        replayCache.markKnownEmpty(match.getId());

        return matchService.toMatchDto(match);
    }

    @Transactional
    public MatchDto updateMatch(String matchId, UpdateMatchRequest req) {
        Match match = matchRepository.findByIdForUpdate(matchId)
                .orElseThrow(() -> AppException.notFound("Match not found: " + matchId));
        String prevStatus = match.getStatus();

        if (req != null) {
            boolean finalized = match.isCountedInStandings();
            if (!isBlank(req.status())) {
                String status = req.status().trim().toUpperCase(Locale.ROOT);
                if (!VALID_STATUSES.contains(status)) {
                    throw AppException.badRequest("status must be LIVE, UPCOMING, or COMPLETED");
                }
                if (finalized && !"COMPLETED".equals(status)) {
                    throw AppException.conflict("Match already finalized in league standings");
                }
                match.setStatus(status);
            }
            if (req.simulatorPaused() != null) {
                match.setSimulatorPaused(req.simulatorPaused());
            }
            if (req.tossInfo() != null) {
                match.setTossInfo(trimOrNull(req.tossInfo(), 160));
            }
            if (req.venue() != null) {
                match.setVenue(trimOrNull(req.venue(), 120));
            }
            if (!isBlank(req.mode())) {
                String mode = req.mode().trim().toUpperCase(Locale.ROOT);
                if (!VALID_MODES.contains(mode)) {
                    throw AppException.badRequest("mode must be MANUAL or SIMULATED");
                }
                match.setMode(mode);
            }
            if (!isBlank(req.battingFirst())) {
                if (match.getLastSeq() > 0) {
                    throw AppException.conflict("Cannot change batting order after balls have been recorded");
                }
                String requestedBf = req.battingFirst().trim();
                String bf;
                if (requestedBf.equalsIgnoreCase(match.getTeamA())) {
                    bf = match.getTeamA();
                } else if (requestedBf.equalsIgnoreCase(match.getTeamB())) {
                    bf = match.getTeamB();
                } else {
                    throw AppException.badRequest("battingFirst must match teamA or teamB");
                }
                match.setBattingTeam(bf);
                match.setBowlingTeam(bf.equals(match.getTeamA()) ? match.getTeamB() : match.getTeamA());
            }
            if (req.leagueId() != null) {
                String lid = req.leagueId().trim();
                String normalizedNext = lid.isEmpty() ? null : lid;
                if (finalized && !Objects.equals(match.getLeagueId(), normalizedNext)) {
                    throw AppException.conflict("Match already finalized in league standings");
                }
                if (normalizedNext == null) {
                    match.setLeagueId(null);
                } else {
                    leagueService.validateLeagueExists(normalizedNext);
                    match.setLeagueId(normalizedNext);
                }
            }
            if (!isBlank(req.resultType())) {
                String rt = req.resultType().trim().toUpperCase(Locale.ROOT);
                if (!Set.of("WIN", "TIE", "DRAW", "NR").contains(rt)) {
                    throw AppException.badRequest("resultType must be WIN, TIE, DRAW, or NR");
                }
                if (!"COMPLETED".equalsIgnoreCase(match.getStatus())) {
                    throw AppException.badRequest("resultType can only be set when match status is COMPLETED");
                }
                if (finalized && !rt.equalsIgnoreCase(match.getResultType())) {
                    throw AppException.conflict("Match already finalized in league standings");
                }
                match.setResultType(rt);
            }
        }
        match.setUpdatedAt(Instant.now());
        matchRepository.save(match);
        leagueService.recordMatchResultIfEligible(match);
        statusSyncService.sync(match);

        // Score any pending partial-over predictions when completing a match mid-over
        if (!"COMPLETED".equalsIgnoreCase(prevStatus)
                && "COMPLETED".equalsIgnoreCase(match.getStatus())
                && match.getLastSeq() > 0) {
            eventPublisher.publishEvent(new InningsCompletedEvent(
                    match.getId(), match.getMatchCycle(), match.getCurrentInnings()));
        }

        eventPublisher.publishEvent(new MatchStatusUpdatedEvent(
                match.getId(), match.getStatus(), match.getTossInfo(), match.getVenue(),
                match.isSimulatorPaused(), match.getMode()));
        return matchService.toMatchDto(match);
    }

    @Transactional
    public String updateCommentary(String matchId, int seq, String rawCommentary) {
        String commentary = rawCommentary == null ? "" : rawCommentary.trim();
        if (commentary.isEmpty() || commentary.length() > 300) {
            throw AppException.badRequest("Commentary must be between 1 and 300 characters");
        }
        Ball ball = ballRepository.findByMatchIdAndSeq(matchId, seq)
                .orElseThrow(() -> AppException.notFound("Ball not found: " + matchId + " seq=" + seq));
        ball.setAiCommentary(commentary);
        ballRepository.save(ball);
        eventPublisher.publishEvent(new CommentaryUpdatedEvent(matchId, seq, commentary, "admin"));
        return commentary;
    }

    public String regenerateAiCommentary(String matchId, int seq) {
        Ball ball = ballRepository.findByMatchIdAndSeq(matchId, seq)
                .orElseThrow(() -> AppException.notFound("Ball not found: " + matchId + " seq=" + seq));
        // Run outbound LLM call outside any DB transaction
        String generated = commentaryService.generateForBall(ball, true);
        writeTx.executeWithoutResult(status -> {
            ball.setAiCommentary(generated);
            ballRepository.save(ball);
            eventPublisher.publishEvent(new CommentaryUpdatedEvent(matchId, seq, generated, "ai"));
        });
        return generated;
    }

    private String serializeSquad(List<String> squad) {
        if (squad == null || squad.isEmpty()) return null;
        List<String> cleaned = squad.stream()
                .filter(Objects::nonNull)
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
        if (cleaned.isEmpty()) return null;
        for (String name : cleaned) {
            if (name.length() > 64) {
                throw AppException.badRequest("Player name must be 64 characters or fewer");
            }
        }
        try {
            return objectMapper.writeValueAsString(cleaned);
        } catch (Exception e) {
            return null;
        }
    }

    private String serializeRoles(Map<String, String> roles) {
        if (roles == null || roles.isEmpty()) return null;
        Map<String, String> cleaned = new LinkedHashMap<>();
        Set<String> validRoles = Set.of("BATTER", "BOWLER", "ALL_ROUNDER", "WICKET_KEEPER");
        for (Map.Entry<String, String> entry : roles.entrySet()) {
            if (isBlank(entry.getKey()) || isBlank(entry.getValue())) continue;
            String role = entry.getValue().trim().toUpperCase(Locale.ROOT);
            cleaned.put(entry.getKey().trim(), validRoles.contains(role) ? role : "BATTER");
        }
        if (cleaned.isEmpty()) return null;
        for (String name : cleaned.keySet()) {
            if (name.length() > 64) {
                throw AppException.badRequest("Player name must be 64 characters or fewer");
            }
        }
        try {
            return objectMapper.writeValueAsString(cleaned);
        } catch (Exception e) {
            return null;
        }
    }

    private static String generateSlug(String teamA, String teamB) {
        String shortId = UUID.randomUUID().toString().substring(0, 6);
        String base = slugify(teamA + "-vs-" + teamB);
        if (base.length() > 50) base = base.substring(0, 50);
        return base + "-" + shortId;
    }

    private static String slugify(String raw) {
        return raw.trim().toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
    }

    private static String trimOrNull(String s, int max) {
        if (s == null || s.trim().isEmpty()) return null;
        String t = s.trim();
        return t.length() > max ? t.substring(0, max) : t;
    }

    private static boolean isBlank(String s) {
        return s == null || s.trim().isEmpty();
    }
}
