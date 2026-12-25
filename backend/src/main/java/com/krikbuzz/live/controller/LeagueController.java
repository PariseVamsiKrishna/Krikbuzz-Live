package com.krikbuzz.live.controller;

import com.krikbuzz.live.dto.LeagueDetailDto;
import com.krikbuzz.live.dto.LeagueDto;
import com.krikbuzz.live.service.LeagueService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/leagues")
public class LeagueController {
    private final LeagueService leagueService;

    public LeagueController(LeagueService leagueService) {
        this.leagueService = leagueService;
    }

    @GetMapping
    public Map<String, List<LeagueDto>> listLeagues() {
        return Map.of("leagues", leagueService.getActiveLeagues());
    }

    @GetMapping("/{id}")
    public LeagueDetailDto getLeague(@PathVariable("id") String leagueId) {
        return leagueService.getLeagueDetail(leagueId);
    }
}
