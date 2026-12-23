package com.krikbuzz.live.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "upcoming_matches")
public class UpcomingMatch {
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

    @Column(name = "scheduled_at")
    private Instant scheduledAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public UpcomingMatch() {}

    public UpcomingMatch(String matchId, String teamA, String teamB, String venue, int oversPerInnings, Instant scheduledAt, Instant updatedAt) {
        this.matchId = matchId;
        this.teamA = teamA;
        this.teamB = teamB;
        this.venue = venue;
        this.oversPerInnings = oversPerInnings;
        this.scheduledAt = scheduledAt;
        this.updatedAt = updatedAt;
    }

    public String getMatchId() { return matchId; }
    public String getTeamA() { return teamA; }
    public String getTeamB() { return teamB; }
    public String getVenue() { return venue; }
    public int getOversPerInnings() { return oversPerInnings; }
    public Instant getScheduledAt() { return scheduledAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
