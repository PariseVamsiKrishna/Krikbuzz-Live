package com.krikbuzz.live.controller;

import com.krikbuzz.live.dto.CreatePredictionRequest;
import com.krikbuzz.live.dto.LeaderboardEntryDto;
import com.krikbuzz.live.dto.PredictionDto;
import com.krikbuzz.live.security.AuthPrincipal;
import com.krikbuzz.live.service.PredictionService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/matches/{id}")
public class PredictionController {
    private final PredictionService predictionService;

    public PredictionController(PredictionService predictionService) {
        this.predictionService = predictionService;
    }

    @PostMapping("/predictions")
    public ResponseEntity<Map<String, PredictionDto>> placePrediction(
            @PathVariable("id") String matchId,
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestBody CreatePredictionRequest request
    ) {
        PredictionDto dto = predictionService.placePrediction(matchId, principal.userId(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("prediction", dto));
    }

    @GetMapping("/predictions/me")
    public Map<String, List<PredictionDto>> getMyPredictions(
            @PathVariable("id") String matchId,
            @AuthenticationPrincipal AuthPrincipal principal
    ) {
        return Map.of("predictions", predictionService.getMyPredictions(matchId, principal.userId()));
    }

    @GetMapping("/leaderboard")
    public Map<String, List<LeaderboardEntryDto>> getLeaderboard(@PathVariable("id") String matchId) {
        return Map.of("leaderboard", predictionService.getLeaderboard(matchId));
    }
}
