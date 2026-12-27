package com.krikbuzz.live.service;

import com.krikbuzz.live.entity.Ball;
import com.krikbuzz.live.event.BallRecordedEvent;
import com.krikbuzz.live.event.CommentaryUpdatedEvent;
import com.krikbuzz.live.realtime.SessionRegistry;
import com.krikbuzz.live.repository.BallRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@Service
public class BallCommentaryService {
    private static final Logger log = LoggerFactory.getLogger(BallCommentaryService.class);
    private static final String SYSTEM_PROMPT =
            "You are a crisp live cricket commentator. Produce ONE energetic commentary line (max 20 words) "
                    + "describing ONLY the single delivery JSON provided. Never invent external facts or stats.";

    private final BallRepository ballRepository;
    private final SessionRegistry sessionRegistry;
    private final ApplicationEventPublisher eventPublisher;
    private final ObjectMapper objectMapper;
    private final String provider;
    private final String apiKey;
    private final String model;
    private final String baseUrl;
    private final RestClient restClient;
    private final TransactionTemplate writeTx;

    public BallCommentaryService(
            BallRepository ballRepository,
            SessionRegistry sessionRegistry,
            ApplicationEventPublisher eventPublisher,
            ObjectMapper objectMapper,
            PlatformTransactionManager txManager,
            @Value("${app.llm.provider:groq}") String provider,
            @Value("${app.llm.api-key:}") String apiKey,
            @Value("${app.llm.model:}") String model,
            @Value("${app.llm.base-url:}") String baseUrl,
            @Value("${app.llm.timeout-ms:2500}") int timeoutMs
    ) {
        this.ballRepository = ballRepository;
        this.sessionRegistry = sessionRegistry;
        this.eventPublisher = eventPublisher;
        this.objectMapper = objectMapper;
        this.writeTx = new TransactionTemplate(txManager);
        this.provider = provider == null ? "groq" : provider.trim().toLowerCase(Locale.ROOT);
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.model = resolveModel(this.provider, model);
        this.baseUrl = (baseUrl != null && !baseUrl.isBlank()) ? baseUrl.trim()
                : switch (this.provider) {
                    case "gemini" -> "https://generativelanguage.googleapis.com/v1beta/openai";
                    case "openai" -> "https://api.openai.com/v1";
                    default -> "https://api.groq.com/openai/v1";
                };
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofMillis(timeoutMs));
        factory.setReadTimeout(Duration.ofMillis(timeoutMs));
        this.restClient = RestClient.builder().requestFactory(factory).build();
    }

    static String resolveModel(String provider, String model) {
        if (model != null && !model.isBlank()) {
            return model.trim();
        }
        return switch (provider) {
            case "gemini" -> "gemini-3.5-flash-lite";
            case "openai" -> "gpt-4o-mini";
            default -> "llama-3.1-8b-instant";
        };
    }

    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onBallRecorded(BallRecordedEvent event) {
        if (!event.generateAiCommentary()) {
            return;
        }
        Optional<Ball> opt = ballRepository.findByMatchIdAndSeq(event.matchId(), event.seq());
        if (opt.isEmpty()) {
            return;
        }
        Ball ball = opt.get();
        if (ball.getAiCommentary() != null && !ball.getAiCommentary().isBlank()) {
            return;
        }
        // Save free-tier LLM quota when nobody is watching live; still attach crisp deterministic commentary
        // Runs outside any DB transaction so Hikari connections are never held during LLM calls
        boolean callLlm = !apiKey.isEmpty() && sessionRegistry.getActiveSubscriberCount(event.matchId()) > 0;
        String line = generateForBall(ball, callLlm);
        writeTx.executeWithoutResult(status -> {
            // Only persist if commentary is still blank so concurrent admin edits are never overwritten
            if (ballRepository.setAiCommentaryIfBlank(event.matchId(), event.seq(), line) == 1) {
                eventPublisher.publishEvent(new CommentaryUpdatedEvent(event.matchId(), event.seq(), line, "ai"));
            }
        });
    }

    public String generateForBall(Ball ball, boolean allowLlm) {
        if (allowLlm && !apiKey.isEmpty()) {
            try {
                Map<String, Object> facts = new LinkedHashMap<>();
                facts.put("over", (ball.getOverNumber() - 1) + "." + ball.getBallInOver());
                facts.put("batter", ball.getBatterName());
                if (ball.getNonStriker() != null) facts.put("nonStriker", ball.getNonStriker());
                facts.put("bowler", ball.getBowlerName());
                facts.put("runsBatter", ball.getRunsBatter());
                facts.put("runsExtras", ball.getRunsExtras());
                facts.put("extraType", ball.getExtraType());
                facts.put("isWicket", ball.isWicket());
                facts.put("wicketType", ball.getWicketType());
                if (ball.getPlayerOut() != null) facts.put("playerOut", ball.getPlayerOut());
                String url = baseUrl.endsWith("/chat/completions")
                        ? baseUrl
                        : (baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl) + "/chat/completions";
                Map<String, Object> body = Map.of(
                        "model", model,
                        "temperature", 0.3,
                        "max_tokens", 48,
                        "messages", List.of(
                                Map.of("role", "system", "content", SYSTEM_PROMPT),
                                Map.of("role", "user", "content", objectMapper.writeValueAsString(facts))
                        )
                );
                String raw = restClient.post()
                        .uri(url)
                        .header("Authorization", "Bearer " + apiKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(body)
                        .retrieve()
                        .body(String.class);
                if (raw != null && !raw.isBlank()) {
                    JsonNode root = objectMapper.readTree(raw);
                    String text = root.path("choices").path(0).path("message").path("content").asText("").trim();
                    if (!text.isEmpty()) {
                        return text.replaceAll("^\"|\"$", "").trim();
                    }
                }
            } catch (Exception e) {
                log.warn("AI commentary fallback for {}:{} (model={}, err={})", ball.getMatchId(), ball.getSeq(), model, e.getMessage());
            }
        }
        return fallbackTemplate(ball);
    }

    private String fallbackTemplate(Ball b) {
        if (b.isWicket()) {
            String w = b.getWicketType() == null ? "out" : b.getWicketType().replace('_', ' ').toLowerCase(Locale.ROOT);
            String outName = (b.getPlayerOut() != null && !b.getPlayerOut().isBlank()) ? b.getPlayerOut() : b.getBatterName();
            if ("RUN_OUT".equalsIgnoreCase(b.getWicketType())) {
                return "WICKET! " + outName + " is run out!";
            }
            return "WICKET! " + b.getBowlerName() + " strikes — " + outName + " dismissed (" + w + ")!";
        }
        if ("WIDE".equalsIgnoreCase(b.getExtraType())) {
            return "Wide ball from " + b.getBowlerName() + "; extra run added to the total.";
        }
        if ("NO_BALL".equalsIgnoreCase(b.getExtraType())) {
            return "No-ball by " + b.getBowlerName() + "! Free hit coming up, " + b.getTotalRuns() + " added.";
        }
        if (b.getRunsBatter() == 6) {
            return "MASSIVE SIX! " + b.getBatterName() + " launches " + b.getBowlerName() + " deep into the stands!";
        }
        if (b.getRunsBatter() == 4) {
            return "Cracking FOUR! " + b.getBatterName() + " finds the gap cleanly off " + b.getBowlerName() + ".";
        }
        if (b.getRunsBatter() == 0) {
            return "Dot ball! Tight line from " + b.getBowlerName() + ", " + b.getBatterName() + " defends solidly.";
        }
        return b.getBatterName() + " works " + b.getBowlerName() + " for "
                + b.getRunsBatter() + (b.getRunsBatter() == 1 ? " run." : " runs.");
    }
}
