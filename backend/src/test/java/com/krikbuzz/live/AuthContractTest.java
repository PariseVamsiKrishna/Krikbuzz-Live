package com.krikbuzz.live;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthContractTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void healthEndpointReturnsOk() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ok"));
    }

    @Test
    void authRolesAndSimulateAndMatchReplayContract() throws Exception {
        String email = "fan-" + UUID.randomUUID() + "@test.com";
        String signupBody = """
                { "email": "%s", "password": "password123", "name": "Test Fan", "role": "admin" }
                """.formatted(email);

        // Signup always forces "fan" role
        MvcResult signupRes = mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupBody))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.role").value("fan"))
                .andExpect(jsonPath("$.user.email").value(email))
                .andReturn();
        String fanToken = objectMapper.readTree(signupRes.getResponse().getContentAsString()).get("token").asText();
        assertFalse(fanToken.isBlank());

        // Duplicate signup -> 409 Conflict
        mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupBody))
                .andExpect(status().isConflict());

        // Bad login -> 401 Unauthorized
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "email": "%s", "password": "wrong" }
                                """.formatted(email)))
                .andExpect(status().isUnauthorized());

        // Unauthenticated /simulate -> 401
        mockMvc.perform(post("/api/matches/demo/simulate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());

        // Fan /simulate -> 403 Forbidden
        mockMvc.perform(post("/api/matches/demo/simulate")
                        .header("Authorization", "Bearer " + fanToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());

        // Seeded admin login -> 200 OK
        MvcResult adminLogin = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "email": "admin@krikbuzz.live", "password": "AdminPassword123!" }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.role").value("admin"))
                .andReturn();
        String adminToken = objectMapper.readTree(adminLogin.getResponse().getContentAsString()).get("token").asText();
        assertEquals(3, adminToken.split("\\.").length);

        // Admin records two balls: 4 (legal) and WIDE (illegal)
        MvcResult b1 = mockMvc.perform(post("/api/matches/demo/simulate")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "runsBatter": 4, "extraType": "NONE", "isWicket": false }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.ball.runsBatter").value(4))
                .andExpect(jsonPath("$.ball.isLegal").value(true))
                .andReturn();
        int seq1 = objectMapper.readTree(b1.getResponse().getContentAsString()).get("ball").get("seq").asInt();

        MvcResult b2 = mockMvc.perform(post("/api/matches/demo/simulate")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "runsBatter": 0, "extraType": "WIDE", "isWicket": false }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.ball.isLegal").value(false))
                .andExpect(jsonPath("$.ball.runsExtras").value(1))
                .andReturn();
        int seq2 = objectMapper.readTree(b2.getResponse().getContentAsString()).get("ball").get("seq").asInt();
        assertEquals(seq1 + 1, seq2);

        // Public GET /api/matches returns demo match
        mockMvc.perform(get("/api/matches"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.matches[0].id").value("demo"))
                .andExpect(jsonPath("$.matches[0].scorecard.runs").value(5))
                .andExpect(jsonPath("$.matches[0].scorecard.overs").value("0.1"));

        // Public GET /api/matches/demo/balls?since=<seq1> returns strictly seq > seq1 with cumulative snapshot
        MvcResult sinceRes = mockMvc.perform(get("/api/matches/demo/balls").param("since", String.valueOf(seq1)))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode balls = objectMapper.readTree(sinceRes.getResponse().getContentAsString()).get("balls");
        assertEquals(1, balls.size());
        assertEquals(seq2, balls.get(0).get("seq").asInt());
        assertEquals(5, balls.get(0).get("scorecard").get("runs").asInt());
        assertEquals("0.1", balls.get(0).get("scorecard").get("overs").asText());
    }
}
