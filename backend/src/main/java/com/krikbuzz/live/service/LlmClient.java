package com.krikbuzz.live.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@Component
public class LlmClient {
    private static final Logger log = LoggerFactory.getLogger(LlmClient.class);

    private final ObjectMapper objectMapper;
    private final String apiKey;
    private final String model;
    private final String endpoint;
    private final RestClient restClient;

    public LlmClient(
            ObjectMapper objectMapper,
            @Value("${app.llm.provider:groq}") String provider,
            @Value("${app.llm.api-key:}") String apiKey,
            @Value("${app.llm.model:}") String model,
            @Value("${app.llm.base-url:}") String baseUrl,
            @Value("${app.llm.timeout-ms:2500}") int timeoutMs
    ) {
        this.objectMapper = objectMapper;
        String prov = provider == null ? "groq" : provider.trim().toLowerCase(Locale.ROOT);
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.model = BallCommentaryService.resolveModel(prov, model);
        String resolvedBase = (baseUrl != null && !baseUrl.isBlank()) ? baseUrl.trim()
                : switch (prov) {
                    case "gemini" -> "https://generativelanguage.googleapis.com/v1beta/openai";
                    case "openai" -> "https://api.openai.com/v1";
                    default -> "https://api.groq.com/openai/v1";
                };
        this.endpoint = resolvedBase.endsWith("/chat/completions")
                ? resolvedBase
                : (resolvedBase.endsWith("/") ? resolvedBase.substring(0, resolvedBase.length() - 1) : resolvedBase)
                        + "/chat/completions";
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofMillis(timeoutMs));
        factory.setReadTimeout(Duration.ofMillis(timeoutMs));
        this.restClient = RestClient.builder().requestFactory(factory).build();
        log.info("LLM client initialized: provider={}, model={}, configured={}", prov, this.model, !this.apiKey.isEmpty());
    }

    public boolean isConfigured() {
        return !apiKey.isEmpty();
    }

    public Optional<String> complete(String systemPrompt, String userContent, double temperature, int maxTokens) {
        if (apiKey.isEmpty()) {
            return Optional.empty();
        }
        try {
            Map<String, Object> body = Map.of(
                    "model", model,
                    "temperature", temperature,
                    "max_tokens", maxTokens,
                    "messages", List.of(
                            Map.of("role", "system", "content", systemPrompt),
                            Map.of("role", "user", "content", userContent)
                    )
            );
            String raw = restClient.post()
                    .uri(endpoint)
                    .header("Authorization", "Bearer " + apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(String.class);
            if (raw != null && !raw.isBlank()) {
                JsonNode root = objectMapper.readTree(raw);
                String text = root.path("choices").path(0).path("message").path("content").asText("").trim();
                if (!text.isEmpty()) {
                    return Optional.of(text);
                }
            }
        } catch (Exception e) {
            log.warn("LLM call failed (provider={}, model={}, falling back deterministically): {}", endpoint, model, e.getMessage());
        }
        return Optional.empty();
    }
}
