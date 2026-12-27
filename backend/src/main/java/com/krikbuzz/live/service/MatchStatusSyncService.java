package com.krikbuzz.live.service;

import com.krikbuzz.live.dto.MatchDto;
import com.krikbuzz.live.dto.ScorecardDto;
import com.krikbuzz.live.entity.CompletedMatch;
import com.krikbuzz.live.entity.LiveMatch;
import com.krikbuzz.live.entity.Match;
import com.krikbuzz.live.entity.UpcomingMatch;
import com.krikbuzz.live.exception.AppException;
import com.krikbuzz.live.repository.CompletedMatchRepository;
import com.krikbuzz.live.repository.LiveMatchRepository;
import com.krikbuzz.live.repository.MatchRepository;
import com.krikbuzz.live.repository.UpcomingMatchRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class MatchStatusSyncService {
    private final MatchRepository matchRepository;
    private final UpcomingMatchRepository upcomingRepo;
    private final LiveMatchRepository liveRepo;
    private final CompletedMatchRepository completedRepo;
    private final MatchService matchService;

    public MatchStatusSyncService(
            MatchRepository matchRepository,
            UpcomingMatchRepository upcomingRepo,
            LiveMatchRepository liveRepo,
            CompletedMatchRepository completedRepo,
            MatchService matchService
    ) {
        this.matchRepository = matchRepository;
        this.upcomingRepo = upcomingRepo;
        this.liveRepo = liveRepo;
        this.completedRepo = completedRepo;
        this.matchService = matchService;
    }

    @Transactional
    public void sync(Match match) {
        String id = match.getId();
        String status = (match.getStatus() == null ? "LIVE" : match.getStatus()).trim().toUpperCase(Locale.ROOT);
        Instant now = match.getUpdatedAt() != null ? match.getUpdatedAt() : Instant.now();

        if ("UPCOMING".equals(status)) {
            liveRepo.deleteById(id);
            completedRepo.deleteById(id);
            upcomingRepo.save(new UpcomingMatch(
                    id, match.getTeamA(), match.getTeamB(), match.getVenue(),
                    match.getOversPerInnings(), match.getScheduledAt(), now
            ));
            return;
        }

        MatchDto dto = matchService.toMatchDto(match);
        ScorecardDto sc = dto.scorecard();

        if ("COMPLETED".equals(status)) {
            upcomingRepo.deleteById(id);
            liveRepo.deleteById(id);
            Instant completedAt = completedRepo.findById(id)
                    .map(CompletedMatch::getCompletedAt)
                    .orElse(now);
            ScorecardDto completedSc = sc;
            if (sc.innings() == 2 && sc.legalBalls() == 0 && sc.runs() == 0 && sc.wickets() == 0) {
                completedSc = matchService.getMatchFullStats(id).innings().stream()
                        .findFirst()
                        .map(i -> i.scorecard())
                        .orElse(sc);
            }
            completedRepo.save(new CompletedMatch(
                    id, match.getTeamA(), match.getTeamB(), match.getVenue(),
                    match.getOversPerInnings(), match.getTossInfo(), dto.result(),
                    completedSc.runs(), completedSc.wickets(), completedSc.overs(), completedSc.runRate(), completedAt
            ));
            return;
        }

        // Default: LIVE
        upcomingRepo.deleteById(id);
        completedRepo.deleteById(id);
        liveRepo.save(new LiveMatch(
                id, match.getTeamA(), match.getTeamB(), match.getVenue(),
                match.getOversPerInnings(), match.getTossInfo(),
                dto.battingTeam(), dto.bowlingTeam(),
                match.getCurrentInnings(), match.getCurrentOver(),
                sc.runs(), sc.wickets(), sc.overs(), sc.runRate(), now
        ));
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getCategoryPage(String rawCategory, int page, int size) {
        String category = rawCategory == null ? "" : rawCategory.trim().toLowerCase(Locale.ROOT);
        int safePage = Math.max(0, page);
        int safeSize = Math.min(50, Math.max(1, size));
        Pageable pageable = PageRequest.of(safePage, safeSize);

        List<String> ids;
        long totalElements;
        int totalPages;
        boolean hasNext;
        boolean hasPrev;

        switch (category) {
            case "upcoming" -> {
                Page<UpcomingMatch> p = upcomingRepo.findAllOrdered(pageable);
                ids = p.getContent().stream().map(UpcomingMatch::getMatchId).toList();
                totalElements = p.getTotalElements();
                totalPages = p.getTotalPages();
                hasNext = p.hasNext();
                hasPrev = p.hasPrevious();
            }
            case "live" -> {
                Page<LiveMatch> p = liveRepo.findAllByOrderByUpdatedAtDescMatchIdAsc(pageable);
                ids = p.getContent().stream().map(LiveMatch::getMatchId).toList();
                totalElements = p.getTotalElements();
                totalPages = p.getTotalPages();
                hasNext = p.hasNext();
                hasPrev = p.hasPrevious();
            }
            case "completed" -> {
                Page<CompletedMatch> p = completedRepo.findAllByOrderByCompletedAtDescMatchIdAsc(pageable);
                ids = p.getContent().stream().map(CompletedMatch::getMatchId).toList();
                totalElements = p.getTotalElements();
                totalPages = p.getTotalPages();
                hasNext = p.hasNext();
                hasPrev = p.hasPrevious();
            }
            default -> throw AppException.badRequest("category must be upcoming, live, or completed");
        }

        Map<String, Match> byId = ids.isEmpty()
                ? Map.of()
                : matchRepository.findAllById(ids).stream()
                        .collect(Collectors.toMap(Match::getId, Function.identity()));
        List<Match> orderedMatches = ids.stream()
                .map(byId::get)
                .filter(Objects::nonNull)
                .toList();
        List<MatchDto> matches = matchService.toMatchDtos(orderedMatches);

        Map<String, Long> counts = new LinkedHashMap<>();
        counts.put("live", liveRepo.count());
        counts.put("upcoming", upcomingRepo.count());
        counts.put("completed", completedRepo.count());

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("category", category);
        body.put("matches", matches);
        body.put("page", safePage);
        body.put("size", safeSize);
        body.put("totalElements", totalElements);
        body.put("totalPages", totalPages);
        body.put("hasNext", hasNext);
        body.put("hasPrev", hasPrev);
        body.put("counts", counts);
        return body;
    }
}
