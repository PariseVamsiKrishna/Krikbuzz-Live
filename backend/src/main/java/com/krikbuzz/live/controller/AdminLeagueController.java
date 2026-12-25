package com.krikbuzz.live.controller;

import com.krikbuzz.live.dto.CreateLeagueRequest;
import com.krikbuzz.live.dto.LeagueDto;
import com.krikbuzz.live.dto.UpdateLeagueRequest;
import com.krikbuzz.live.service.LeagueService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/admin/leagues")
@PreAuthorize("hasRole('ADMIN')")
public class AdminLeagueController {
    private final LeagueService leagueService;

    public AdminLeagueController(LeagueService leagueService) {
        this.leagueService = leagueService;
    }

    @PostMapping
    public ResponseEntity<Map<String, LeagueDto>> createLeague(@RequestBody(required = false) CreateLeagueRequest request) {
        LeagueDto created = leagueService.createLeague(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("league", created));
    }

    @PatchMapping("/{id}")
    public Map<String, LeagueDto> updateLeague(
            @PathVariable("id") String leagueId,
            @RequestBody(required = false) UpdateLeagueRequest request
    ) {
        return Map.of("league", leagueService.updateLeagueStatus(leagueId, request != null ? request.status() : null));
    }
}
