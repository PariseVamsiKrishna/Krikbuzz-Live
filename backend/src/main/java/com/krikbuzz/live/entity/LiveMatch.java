package com.krikbuzz.live.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "live_matches")
public class LiveMatch {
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

    @Column(name = "batting_team", length = 64)
    private String battingTeam;

    @Column(name = "bowling_team", length = 64)
    private String bowlingTeam;

    @Column(name = "current_innings", nullable = false)
    private short currentInnings;

    @Column(name = "current_over", nullable = false)
    private int currentOver;

    @Column(nullable = false)
    private int runs;

    @Column(nullable = false)
    private int wickets;

    @Column(nullable = false, length = 16)
    private String overs;

    @Column(name = "run_rate", nullable = false)
    private double runRate;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public LiveMatch() {}

    public LiveMatch(
            String matchId, String teamA, String teamB, String venue, int oversPerInnings,
            String tossInfo, String battingTeam, String bowlingTeam, short currentInnings,
            int currentOver, int runs, int wickets, String overs, double runRate, Instant updatedAt
    ) {
        this.matchId = matchId;
        this.teamA = teamA;
        this.teamB = teamB;
        this.venue = venue;
        this.oversPerInnings = oversPerInnings;
        this.tossInfo = tossInfo;
        this.battingTeam = battingTeam;
        this.bowlingTeam = bowlingTeam;
        this.currentInnings = currentInnings;
        this.currentOver = currentOver;
        this.runs = runs;
        this.wickets = wickets;
        this.overs = overs;
        this.runRate = runRate;
        this.updatedAt = updatedAt;
    }

    public String getMatchId() { return matchId; }
    public String getTeamA() { return teamA; }
    public String getTeamB() { return teamB; }
    public String getVenue() { return venue; }
    public int getOversPerInnings() { return oversPerInnings; }
    public String getTossInfo() { return tossInfo; }
    public String getBattingTeam() { return battingTeam; }
    public String getBowlingTeam() { return bowlingTeam; }
    public short getCurrentInnings() { return currentInnings; }
    public int getCurrentOver() { return currentOver; }
    public int getRuns() { return runs; }
    public int getWickets() { return wickets; }
    public String getOvers() { return overs; }
    public double getRunRate() { return runRate; }
    public Instant getUpdatedAt() { return updatedAt; }
}
