package com.krikbuzz.live.controller;

import com.krikbuzz.live.dto.BallDto;
import com.krikbuzz.live.dto.MatchDto;
import com.krikbuzz.live.dto.SimulateBallRequest;
import com.krikbuzz.live.entity.Ball;
import com.krikbuzz.live.service.BallIngestionService;
import com.krikbuzz.live.service.MatchService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/matches")
public class MatchController {
    private final MatchService matchService;
    private final BallIngestionService ballIngestionService;

    public MatchController(MatchService matchService, BallIngestionService ballIngestionService) {
        this.matchService = matchService;
        this.ballIngestionService = ballIngestionService;
    }

    @GetMapping
    public Map<String, List<MatchDto>> listMatches() {
        return Map.of("matches", matchService.getAllMatches());
    }

    @GetMapping("/{id}/balls")
    public Map<String, List<BallDto>> getBalls(
            @PathVariable("id") String matchId,
            @RequestParam(name = "since", defaultValue = "0") int since
    ) {
        return Map.of("balls", matchService.getBallsSince(matchId, since));
    }

    @PostMapping("/{id}/simulate")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> simulateBall(
            @PathVariable("id") String matchId,
            @RequestBody(required = false) SimulateBallRequest request
    ) {
        BallIngestionService.RecordBallResult result = ballIngestionService.recordBall(matchId, request);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("ball", result.ball());
        body.put("scorecard", result.scorecard());
        return ResponseEntity.status(HttpStatus.CREATED).body(body);
    }
}
