package com.krikbuzz.live.admin;

import com.krikbuzz.live.auth.dto.AuthPrincipal;
import com.krikbuzz.live.match.BallIngestionService;
import com.krikbuzz.live.match.dto.MatchDto;
import com.krikbuzz.live.simulator.SimulateBallRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/matches")
@PreAuthorize("hasRole('ADMIN')")
public class AdminMatchController {
    private final AdminMatchService adminMatchService;
    private final BallIngestionService ballIngestionService;

    public AdminMatchController(AdminMatchService adminMatchService, BallIngestionService ballIngestionService) {
        this.adminMatchService = adminMatchService;
        this.ballIngestionService = ballIngestionService;
    }

    @PostMapping
    public ResponseEntity<Map<String, MatchDto>> createMatch(
            @RequestBody(required = false) CreateMatchRequest request,
            @AuthenticationPrincipal AuthPrincipal principal
    ) {
        MatchDto match = adminMatchService.createMatch(request, principal);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("match", match));
    }

    @PatchMapping("/{id}")
    public Map<String, MatchDto> updateMatch(
            @PathVariable("id") String matchId,
            @RequestBody(required = false) UpdateMatchRequest request
    ) {
        return Map.of("match", adminMatchService.updateMatch(matchId, request));
    }

    @PostMapping("/{id}/balls")
    public ResponseEntity<Map<String, Object>> postBall(
            @PathVariable("id") String matchId,
            @RequestBody(required = false) SimulateBallRequest request
    ) {
        BallIngestionService.RecordBallResult result = ballIngestionService.recordBall(matchId, request);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("ball", result.ball());
        body.put("scorecard", result.scorecard());
        return ResponseEntity.status(HttpStatus.CREATED).body(body);
    }

    @PatchMapping("/{id}/balls/{seq}/commentary")
    public Map<String, Object> updateCommentary(
            @PathVariable("id") String matchId,
            @PathVariable("seq") int seq,
            @Valid @RequestBody UpdateCommentaryRequest request
    ) {
        String commentary = adminMatchService.updateCommentary(matchId, seq, request.commentary());
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("seq", seq);
        body.put("matchId", matchId);
        body.put("commentary", commentary);
        return body;
    }

    @PostMapping("/{id}/balls/{seq}/commentary/ai")
    public Map<String, Object> regenerateAiCommentary(
            @PathVariable("id") String matchId,
            @PathVariable("seq") int seq
    ) {
        String commentary = adminMatchService.regenerateAiCommentary(matchId, seq);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("seq", seq);
        body.put("matchId", matchId);
        body.put("commentary", commentary);
        return body;
    }
}
