package com.krikbuzz.live.service;

import com.krikbuzz.live.dto.*;
import com.krikbuzz.live.entity.League;
import com.krikbuzz.live.entity.LeagueStanding;
import com.krikbuzz.live.entity.LeagueStandingId;
import com.krikbuzz.live.entity.Match;
import com.krikbuzz.live.exception.AppException;
import com.krikbuzz.live.realtime.BallReplayCache;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.repository.LeagueRepository;
import com.krikbuzz.live.repository.LeagueStandingRepository;
import com.krikbuzz.live.repository.MatchRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class LeagueService {
    private static final Logger log = LoggerFactory.getLogger(LeagueService.class);
    private static final Set<String> VALID_FORMATS = Set.of("T20", "ODI", "WTC", "CUSTOM");
    private static final Set<String> VALID_STATUSES = Set.of("ACTIVE", "COMPLETED");

    private final LeagueRepository leagueRepository;
    private final LeagueStandingRepository standingRepository;
    private final MatchRepository matchRepository;
    private final BallRepository ballRepository;
    private final MatchService matchService;
    private final BallReplayCache replayCache;
    private final JdbcTemplate jdbcTemplate;

    public LeagueService(
            LeagueRepository leagueRepository,
            LeagueStandingRepository standingRepository,
            MatchRepository matchRepository,
            BallRepository ballRepository,
            MatchService matchService,
            BallReplayCache replayCache,
            JdbcTemplate jdbcTemplate
    ) {
        this.leagueRepository = leagueRepository;
        this.standingRepository = standingRepository;
        this.matchRepository = matchRepository;
        this.ballRepository = ballRepository;
        this.matchService = matchService;
        this.replayCache = replayCache;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional
    public LeagueDto createLeague(CreateLeagueRequest req) {
        if (req == null || req.name() == null || req.name().trim().isEmpty()) {
            throw AppException.badRequest("League name is required");
        }
        String name = req.name().trim();
        String format = (req.format() == null || req.format().trim().isEmpty())
                ? "T20"
                : req.format().trim().toUpperCase(Locale.ROOT);
        if (!VALID_FORMATS.contains(format)) {
            throw AppException.badRequest("format must be T20, ODI, WTC, or CUSTOM");
        }

        String id;
        if (req.id() == null || req.id().trim().isEmpty()) {
            String base = slugify(name);
            if (base.length() > 57) base = base.substring(0, 57);
            id = (base.isEmpty() ? "league" : base) + "-" + UUID.randomUUID().toString().substring(0, 6);
        } else {
            id = slugify(req.id());
            if (id.isEmpty()) {
                id = "league-" + UUID.randomUUID().toString().substring(0, 6);
            }
            if (id.length() > 64) {
                throw AppException.badRequest("League id must be 64 characters or fewer");
            }
        }
        if (leagueRepository.existsById(id)) {
            throw AppException.conflict("League with id '" + id + "' already exists");
        }

        boolean isWtc = "WTC".equals(format);
        int ptsWin = req.pointsWin() != null ? req.pointsWin() : (isWtc ? 12 : 2);
        int ptsTie = req.pointsTie() != null ? req.pointsTie() : (isWtc ? 6 : 1);
        int ptsDraw = req.pointsDraw() != null ? req.pointsDraw() : (isWtc ? 4 : 0);
        int ptsNr = req.pointsNr() != null ? req.pointsNr() : (isWtc ? 4 : 1);
        if (ptsWin <= 0 || ptsTie < 0 || ptsDraw < 0 || ptsNr < 0) {
            throw AppException.badRequest("Points must be non-negative (pointsWin must be > 0)");
        }
        if (ptsTie > ptsWin || ptsDraw > ptsWin || ptsNr > ptsWin) {
            throw AppException.badRequest("Tie, draw, and NR points cannot exceed pointsWin");
        }

        League league = new League();
        league.setId(id);
        league.setName(name.length() > 120 ? name.substring(0, 120) : name);
        league.setFormat(format);
        league.setStatus("ACTIVE");
        league.setPointsWin(ptsWin);
        league.setPointsTie(ptsTie);
        league.setPointsDraw(ptsDraw);
        league.setPointsNr(ptsNr);
        league.setCreatedAt(Instant.now());
        leagueRepository.save(league);
        return toDto(league);
    }

    @Transactional(readOnly = true)
    public List<LeagueDto> getActiveLeagues() {
        Instant cutoff = Instant.now().minus(365, ChronoUnit.DAYS);
        return leagueRepository.findActiveOrRecent(cutoff).stream().map(this::toDto).toList();
    }

    @Transactional(readOnly = true)
    public LeagueDetailDto getLeagueDetail(String leagueId) {
        League league = leagueRepository.findById(leagueId)
                .orElseThrow(() -> AppException.notFound("League not found: " + leagueId));
        Instant cutoff = Instant.now().minus(365, ChronoUnit.DAYS);
        if ("COMPLETED".equalsIgnoreCase(league.getStatus())
                && league.getCompletedAt() != null
                && !league.getCompletedAt().isAfter(cutoff)) {
            throw AppException.notFound("League expired and awaiting cleanup: " + leagueId);
        }

        List<LeagueStanding> rawStandings = standingRepository.findByLeagueId(leagueId);
        rawStandings.sort(Comparator
                .comparingDouble(LeagueStanding::getPct).reversed()
                .thenComparing(Comparator.comparingInt(LeagueStanding::getPoints).reversed())
                .thenComparing(Comparator.comparingInt(LeagueStanding::getWon).reversed())
                .thenComparing(LeagueStanding::getTeamName, String.CASE_INSENSITIVE_ORDER));

        List<LeagueStandingDto> ranked = new ArrayList<>(rawStandings.size());
        for (int i = 0; i < rawStandings.size(); i++) {
            LeagueStanding s = rawStandings.get(i);
            ranked.add(new LeagueStandingDto(
                    i + 1, s.getTeamName(), s.getMatchesPlayed(), s.getWon(), s.getLost(),
                    s.getTied(), s.getDrawn(), s.getNr(), s.getPoints(), s.getPct()
            ));
        }

        List<MatchDto> matches = matchRepository.findByLeagueIdOrderByScheduledAtAscUpdatedAtDesc(leagueId)
                .stream()
                .map(matchService::toMatchDto)
                .toList();

        return new LeagueDetailDto(toDto(league), ranked, matches);
    }

    @Transactional
    public LeagueDto updateLeagueStatus(String leagueId, String rawStatus) {
        League league = leagueRepository.findByIdForUpdate(leagueId)
                .orElseThrow(() -> AppException.notFound("League not found: " + leagueId));
        if (rawStatus == null || rawStatus.trim().isEmpty()) {
            throw AppException.badRequest("status is required");
        }
        String status = rawStatus.trim().toUpperCase(Locale.ROOT);
        if (!VALID_STATUSES.contains(status)) {
            throw AppException.badRequest("status must be ACTIVE or COMPLETED");
        }
        league.setStatus(status);
        league.setCompletedAt("COMPLETED".equals(status) ? Instant.now() : null);
        leagueRepository.save(league);
        return toDto(league);
    }

    /**
     * Records a completed league match into league_standings exactly once (idempotent via counted_in_standings).
     */
    @Transactional
    public void recordMatchResultIfEligible(Match match) {
        if (match == null || match.isCountedInStandings()) return;
        if (!"COMPLETED".equalsIgnoreCase(match.getStatus())) return;
        if (match.getLeagueId() == null || match.getLeagueId().isBlank()) return;

        // Lock the parent league so concurrent match completions serialize standing updates
        League league = leagueRepository.findByIdForUpdate(match.getLeagueId()).orElse(null);
        if (league == null) return;

        String explicitType = match.getResultType() == null ? "" : match.getResultType().trim().toUpperCase(Locale.ROOT);
        int cycle = match.getMatchCycle();
        int inn1Runs = 0;
        int inn2Runs = 0;
        if (!"DRAW".equals(explicitType) && !"NR".equals(explicitType) && !"TIE".equals(explicitType)) {
            if (match.getLastSeq() <= 0
                    || ballRepository.findByMatchIdAndMatchCycleAndInningsOrderBySeqAsc(match.getId(), cycle, (short) 2).isEmpty()) {
                // Avoid recording a false TIE (0-0) or premature WIN when no second innings exists; require explicit resultType
                return;
            }
            inn1Runs = ballRepository.sumInningsRuns(match.getId(), cycle, (short) 1);
            inn2Runs = ballRepository.sumInningsRuns(match.getId(), cycle, (short) 2);
        }

        String team1 = match.resolveBattingTeam(1);
        String team2 = match.resolveBattingTeam(2);

        LeagueStanding s1 = getOrCreateStanding(league.getId(), team1);
        LeagueStanding s2 = getOrCreateStanding(league.getId(), team2);

        s1.setMatchesPlayed(s1.getMatchesPlayed() + 1);
        s2.setMatchesPlayed(s2.getMatchesPlayed() + 1);

        if ("DRAW".equals(explicitType)) {
            s1.setDrawn(s1.getDrawn() + 1);
            s2.setDrawn(s2.getDrawn() + 1);
            s1.setPoints(s1.getPoints() + league.getPointsDraw());
            s2.setPoints(s2.getPoints() + league.getPointsDraw());
        } else if ("NR".equals(explicitType)) {
            s1.setNr(s1.getNr() + 1);
            s2.setNr(s2.getNr() + 1);
            s1.setPoints(s1.getPoints() + league.getPointsNr());
            s2.setPoints(s2.getPoints() + league.getPointsNr());
        } else if ("TIE".equals(explicitType)) {
            s1.setTied(s1.getTied() + 1);
            s2.setTied(s2.getTied() + 1);
            s1.setPoints(s1.getPoints() + league.getPointsTie());
            s2.setPoints(s2.getPoints() + league.getPointsTie());
        } else {
            if (inn1Runs > inn2Runs) {
                s1.setWon(s1.getWon() + 1);
                s2.setLost(s2.getLost() + 1);
                s1.setPoints(s1.getPoints() + league.getPointsWin());
                match.setResultType("WIN");
            } else if (inn2Runs > inn1Runs) {
                s2.setWon(s2.getWon() + 1);
                s1.setLost(s1.getLost() + 1);
                s2.setPoints(s2.getPoints() + league.getPointsWin());
                match.setResultType("WIN");
            } else {
                s1.setTied(s1.getTied() + 1);
                s2.setTied(s2.getTied() + 1);
                s1.setPoints(s1.getPoints() + league.getPointsTie());
                s2.setPoints(s2.getPoints() + league.getPointsTie());
                match.setResultType("TIE");
            }
        }

        s1.setPct(calculatePct(s1.getPoints(), s1.getMatchesPlayed(), league.getPointsWin()));
        s2.setPct(calculatePct(s2.getPoints(), s2.getMatchesPlayed(), league.getPointsWin()));
        standingRepository.save(s1);
        standingRepository.save(s2);

        match.setCountedInStandings(true);
        matchRepository.save(match);
    }

    /**
     * Deletes leagues completed more than 1 year ago along with all their matches and child rows
     * to reclaim Supabase storage.
     */
    @Scheduled(cron = "0 0 3 * * *")
    @Transactional
    public int cleanupExpiredLeagues() {
        // Also prune old completed cycles of the endless 'demo' match (keeps latest 2 cycles for Supabase 500 MB free tier)
        matchRepository.findById("demo").ifPresent(demo -> {
            int minCycle = demo.getMatchCycle() - 1;
            if (minCycle > 1) {
                jdbcTemplate.update("DELETE FROM balls WHERE match_id = 'demo' AND match_cycle < ?", minCycle);
                jdbcTemplate.update("DELETE FROM predictions WHERE match_id = 'demo' AND match_cycle < ?", minCycle);
                jdbcTemplate.update("DELETE FROM innings_summaries WHERE match_id = 'demo' AND match_cycle < ?", minCycle);
            }
        });
        Instant cutoff = Instant.now().minus(365, ChronoUnit.DAYS);
        List<String> expiredIds = leagueRepository.findExpiredLeagueIds(cutoff);
        if (expiredIds.isEmpty()) {
            return 0;
        }
        int deleted = 0;
        List<String> evictedMatchIds = new ArrayList<>();
        for (String leagueId : expiredIds) {
            if (leagueRepository.findExpiredByIdForUpdate(leagueId, cutoff).isEmpty()) {
                continue;
            }
            List<String> matchIds = jdbcTemplate.queryForList(
                    "SELECT id FROM matches WHERE league_id = ?", String.class, leagueId);
            if (!matchIds.isEmpty()) {
                String placeholders = String.join(",", Collections.nCopies(matchIds.size(), "?"));
                Object[] args = matchIds.toArray();
                jdbcTemplate.update("DELETE FROM balls WHERE match_id IN (" + placeholders + ")", args);
                jdbcTemplate.update("DELETE FROM predictions WHERE match_id IN (" + placeholders + ")", args);
                jdbcTemplate.update("DELETE FROM chat_messages WHERE match_id IN (" + placeholders + ")", args);
                jdbcTemplate.update("DELETE FROM innings_summaries WHERE match_id IN (" + placeholders + ")", args);
                // Cascades upcoming_matches, live_matches, completed_matches, match_highlights
                jdbcTemplate.update("DELETE FROM matches WHERE id IN (" + placeholders + ")", args);
                evictedMatchIds.addAll(matchIds);
            }
            // Cascades league_standings
            jdbcTemplate.update("DELETE FROM leagues WHERE id = ?", leagueId);
            deleted++;
        }
        if (!evictedMatchIds.isEmpty()) {
            if (TransactionSynchronizationManager.isSynchronizationActive()) {
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        for (String matchId : evictedMatchIds) {
                            replayCache.evict(matchId);
                        }
                    }
                });
            } else {
                for (String matchId : evictedMatchIds) {
                    replayCache.evict(matchId);
                }
            }
        }
        log.info("Cleaned up {} expired league(s) completed before {}", deleted, cutoff);
        return deleted;
    }

    public void validateLeagueExists(String leagueId) {
        if (leagueId != null && !leagueId.isBlank()) {
            String trimmed = leagueId.trim();
            League league = leagueRepository.findById(trimmed)
                    .orElseThrow(() -> AppException.badRequest("League not found: " + trimmed));
            if ("COMPLETED".equalsIgnoreCase(league.getStatus())) {
                throw AppException.conflict("Cannot add matches to a completed league: " + trimmed);
            }
        }
    }

    private LeagueStanding getOrCreateStanding(String leagueId, String teamName) {
        return standingRepository.findById(new LeagueStandingId(leagueId, teamName))
                .orElseGet(() -> standingRepository.findByLeagueId(leagueId).stream()
                        .filter(s -> s.getTeamName().equalsIgnoreCase(teamName))
                        .findFirst()
                        .orElseGet(() -> new LeagueStanding(leagueId, teamName)));
    }

    private double calculatePct(int points, int matchesPlayed, int pointsWin) {
        if (matchesPlayed <= 0 || pointsWin <= 0) return 0.0;
        double pct = (points * 100.0) / (matchesPlayed * pointsWin);
        return BigDecimal.valueOf(pct).setScale(3, RoundingMode.HALF_UP).doubleValue();
    }

    private LeagueDto toDto(League l) {
        return new LeagueDto(
                l.getId(), l.getName(), l.getFormat(), l.getStatus(),
                l.getPointsWin(), l.getPointsTie(), l.getPointsDraw(), l.getPointsNr(),
                l.getCompletedAt(), l.getCreatedAt(), matchRepository.countByLeagueId(l.getId())
        );
    }

    private static String slugify(String raw) {
        return raw.trim().toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
    }
}
