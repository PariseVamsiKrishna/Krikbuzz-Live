package com.krikbuzz.live.service;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class LlmModelResolutionTest {

    @Test
    void selectsDefaultModelPerProviderAndRespectsOverride() {
        assertEquals("gemini-3.5-flash-lite", BallCommentaryService.resolveModel("gemini", ""));
        assertEquals("gemini-3.5-flash-lite", BallCommentaryService.resolveModel("gemini", null));
        assertEquals("gpt-4o-mini", BallCommentaryService.resolveModel("openai", "  "));
        assertEquals("llama-3.1-8b-instant", BallCommentaryService.resolveModel("groq", ""));
        assertEquals("custom-model-v1", BallCommentaryService.resolveModel("gemini", "custom-model-v1"));
    }
}
