package com.krikbuzz.live;

import com.krikbuzz.live.config.DataSeeder;
import com.krikbuzz.live.entity.Ball;
import com.krikbuzz.live.entity.Match;
import com.krikbuzz.live.repository.BallRepository;
import com.krikbuzz.live.repository.MatchRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:match_endpoints_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1",
        "app.match.seed-sample-balls=true",
        "app.simulator.enabled=false",
        "app.redis.enabled=false"
})
class MatchEndpointsTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private DataSeeder dataSeeder;

    @Autowired
    private MatchRepository matchRepository;

    @Autowired
    private BallRepository ballRepository;

    @Test
    void seededDemoMatchAndBallsArePublicAndIdempotentOnRestart() throws Exception {
        // Re-running seeder simulates restart and must not duplicate match or balls
        dataSeeder.run(null);
        assertEquals(1, matchRepository.findById("demo").stream().count());
        assertEquals(6, ballRepository.countByMatchId("demo"));

        mockMvc.perform(get("/api/matches"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.matches[?(@.id=='demo')].teamA").value("India"))
                .andExpect(jsonPath("$.matches[?(@.id=='demo')].teamB").value("Australia"))
                .andExpect(jsonPath("$.matches[?(@.id=='demo')].status").value("LIVE"))
                .andExpect(jsonPath("$.matches[?(@.id=='demo')].score.runs").value(15))
                .andExpect(jsonPath("$.matches[?(@.id=='demo')].score.wickets").value(1))
                .andExpect(jsonPath("$.matches[?(@.id=='demo')].score.overs").value("0.4"))
                .andExpect(jsonPath("$.matches[?(@.id=='demo')].score.runRate").value(22.5));

        MvcResult res = mockMvc.perform(get("/api/matches/demo/balls"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode balls = objectMapper.readTree(res.getResponse().getContentAsString()).get("balls");
        assertEquals(6, balls.size());

        // Ascending order 1..6 and ball field contract
        for (int i = 0; i < 6; i++) {
            JsonNode b = balls.get(i);
            assertEquals("ball", b.get("type").asText());
            assertEquals(i + 1, b.get("seq").asInt());
            assertEquals("demo", b.get("matchId").asText());
            assertEquals(1, b.get("innings").asInt());
            assertTrue(b.has("over") && b.has("ballInOver") && b.has("batter") && b.has("nonStriker")
                    && b.has("bowler") && b.has("runsBatter") && b.has("runsExtra") && b.has("extraType")
                    && b.has("isWicket") && b.has("wicketType") && b.has("playerOut") && b.has("score")
                    && b.has("commentary"));
        }

        // WIDE (seq 2) and NO_BALL (seq 4) do not increment legal overs
        assertEquals("0.1", balls.get(0).get("score").get("overs").asText());
        assertEquals("WIDE", balls.get(1).get("extraType").asText());
        assertEquals(1, balls.get(1).get("runsExtra").asInt());
        assertEquals("0.1", balls.get(1).get("score").get("overs").asText());
        assertEquals(5, balls.get(1).get("score").get("runs").asInt());
        assertTrue(balls.get(2).get("commentary").isNull());
        assertEquals("0.2", balls.get(2).get("score").get("overs").asText());
        assertEquals("NO_BALL", balls.get(3).get("extraType").asText());
        assertEquals("0.2", balls.get(3).get("score").get("overs").asText());
        assertEquals(9, balls.get(3).get("score").get("runs").asInt());
        assertTrue(balls.get(4).get("isWicket").asBoolean());
        assertEquals("S. Gill", balls.get(4).get("playerOut").asText());
        assertEquals("0.3", balls.get(4).get("score").get("overs").asText());
        assertEquals(22.5, balls.get(5).get("score").get("runRate").asDouble());
    }

    @Test
    void sinceFilteringReturnsStrictlyGreaterInAscendingOrderAndEmptyWhenCaughtUp() throws Exception {
        MvcResult res = mockMvc.perform(get("/api/matches/demo/balls").param("since", "3"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode balls = objectMapper.readTree(res.getResponse().getContentAsString()).get("balls");
        assertEquals(3, balls.size());
        assertEquals(4, balls.get(0).get("seq").asInt());
        assertEquals(5, balls.get(1).get("seq").asInt());
        assertEquals(6, balls.get(2).get("seq").asInt());
        // Cumulative score reflects balls 1..3 baseline
        assertEquals(9, balls.get(0).get("score").get("runs").asInt());
        assertEquals("0.2", balls.get(0).get("score").get("overs").asText());
        assertEquals(27.0, balls.get(0).get("score").get("runRate").asDouble());
        assertEquals(1, balls.get(1).get("score").get("wickets").asInt());
        assertEquals("0.3", balls.get(1).get("score").get("overs").asText());

        mockMvc.perform(get("/api/matches/demo/balls").param("since", "6"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.balls.length()").value(0));

        mockMvc.perform(get("/api/matches/demo/balls").param("since", "99"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.balls.length()").value(0));

        mockMvc.perform(get("/api/matches/demo/balls").param("since", "-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.balls.length()").value(6));
    }

    @Test
    void unknownMatchReturns404() throws Exception {
        mockMvc.perform(get("/api/matches/does-not-exist/balls"))
                .andExpect(status().isNotFound());

        mockMvc.perform(get("/api/matches/does-not-exist/balls").param("since", "2"))
                .andExpect(status().isNotFound());

        mockMvc.perform(get("/"))
                .andExpect(status().isNotFound());
    }

    @Test
    void emptyMatchReturnsZeroRunRateAndEmptyBalls() throws Exception {
        matchRepository.save(new Match("empty-match", "England", "New Zealand", "LIVE", (short) 1, 1, 1, 0, Instant.now()));
        try {
            mockMvc.perform(get("/api/matches"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.matches[?(@.id=='empty-match')].score.runs").value(0))
                    .andExpect(jsonPath("$.matches[?(@.id=='empty-match')].score.wickets").value(0))
                    .andExpect(jsonPath("$.matches[?(@.id=='empty-match')].score.overs").value("0.0"))
                    .andExpect(jsonPath("$.matches[?(@.id=='empty-match')].score.runRate").value(0.0));

            mockMvc.perform(get("/api/matches/empty-match/balls"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.balls.length()").value(0));
        } finally {
            matchRepository.deleteById("empty-match");
        }
    }

    @Test
    void duplicateMatchIdAndSeqViolatesUniqueConstraint() {
        Ball dup = new Ball();
        dup.setMatchId("demo");
        dup.setMatchCycle(1);
        dup.setSeq(1);
        dup.setInnings((short) 1);
        dup.setOverNumber(1);
        dup.setBallInOver(1);
        dup.setLegal(true);
        dup.setRunsBatter(0);
        dup.setRunsExtras(0);
        dup.setExtraType("NONE");
        dup.setWicket(false);
        dup.setBatterName("R. Sharma");
        dup.setBowlerName("M. Starc");
        dup.setCreatedAt(Instant.now());

        assertThrows(DataIntegrityViolationException.class, () -> ballRepository.saveAndFlush(dup));
    }
}
