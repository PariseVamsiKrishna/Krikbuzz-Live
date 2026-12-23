package com.krikbuzz.live.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "completed_matches")
public class CompletedMatch {
    @Id
    @Column(name = "match_id", length = 64)
    private String matchId;

    @Column(name = "team_a", nullable = false, length = 80)
    private String teamA;

    @Column(name = "team_b", nullable = false, length = 80)
    private String teamB;

    @Column(length = 120)
    private String venue;

    @Column(name = "overs_per_innings", nullable = false)
    private int oversPerInnings;

    @Column(name = "toss_info", length = 160)
    private String tossInfo;

    @Column(length = 160)
    private String result;

    @Column(nullable = false)
    private int runs;

    @Column(nullable = false)
    private int wickets;

    @Column(nullable = false, length = 16)
    private String overs;

    @Column(name = "run_rate", nullable = false)
    private double runRate;

    @Column(name = "completed_at", nullable = false)
    private Instant completedAt;

    public CompletedMatch() {}

    public CompletedMatch(
            String matchId, String teamA, String teamB, String venue, int oversPerInnings,
            String tossInfo, String result, int runs, int wickets, String overs, double runRate, Instant completedAt
    ) {
        this.matchId = matchId;
        this.teamA = teamA;
        this.teamB = teamB;
        this.venue = venue;
        this.oversPerInnings = oversPerInnings;
        this.tossInfo = tossInfo;
        this.result = result;
        this.runs = runs;
        this.wickets = wickets;
        this.overs = overs;
        this.runRate = runRate;
        this.completedAt = completedAt;
    }

    public String getMatchId() { return matchId; }
    public String getTeamA() { return teamA; }
    public String getTeamB() { return teamB; }
    public String getVenue() { return venue; }
    public int getOversPerInnings() { return oversPerInnings; }
    public String getTossInfo() { return tossInfo; }
    public String getResult() { return result; }
    public int getRuns() { return runs; }
    public int getWickets() { return wickets; }
    public String getOvers() { return overs; }
    public double getRunRate() { return runRate; }
    public Instant getCompletedAt() { return completedAt; }
}
