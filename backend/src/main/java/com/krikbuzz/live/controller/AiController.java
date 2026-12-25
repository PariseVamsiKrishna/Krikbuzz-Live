package com.krikbuzz.live.controller;

import com.krikbuzz.live.dto.AskRequest;
import com.krikbuzz.live.service.AskMatchService;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/matches/{id}")
public class AiController {
    private final AskMatchService askMatchService;

    public AiController(AskMatchService askMatchService) {
        this.askMatchService = askMatchService;
    }

    @PostMapping("/ask")
    public Map<String, String> askMatch(
            @PathVariable("id") String matchId,
            @RequestBody(required = false) AskRequest request
    ) {
        String answer = askMatchService.ask(matchId, request == null ? null : request.question());
        return Map.of("answer", answer);
    }
}
