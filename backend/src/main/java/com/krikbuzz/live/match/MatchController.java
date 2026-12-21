package com.krikbuzz.live.match;

import com.krikbuzz.live.match.dto.BallDto;
import com.krikbuzz.live.match.dto.MatchDto;
import com.krikbuzz.live.match.dto.SimulateBallRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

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
    public ResponseEntity<Map<String, BallDto>> simulateBall(
            @PathVariable("id") String matchId,
            @RequestBody(required = false) SimulateBallRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(Map.of("ball", ballIngestionService.recordBall(matchId, request)));
    }
}
