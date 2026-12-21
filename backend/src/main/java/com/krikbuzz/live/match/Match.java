package com.krikbuzz.live.match;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "matches")
public class Match {
    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "team_a", nullable = false, length = 80)
    private String teamA;

    @Column(name = "team_b", nullable = false, length = 80)
    private String teamB;

    @Column(nullable = false, length = 24)
    private String status;

    @Column(name = "current_innings", nullable = false)
    private short currentInnings;

    @Column(name = "current_over", nullable = false)
    private int currentOver;

    @Column(name = "match_cycle", nullable = false)
    private int matchCycle;

    @Column(name = "last_seq", nullable = false)
    private int lastSeq;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public Match() {}

    public Match(String id, String teamA, String teamB, String status, short currentInnings, int currentOver, int matchCycle, int lastSeq, Instant updatedAt) {
        this.id = id;
        this.teamA = teamA;
        this.teamB = teamB;
        this.status = status;
        this.currentInnings = currentInnings;
        this.currentOver = currentOver;
        this.matchCycle = matchCycle;
        this.lastSeq = lastSeq;
        this.updatedAt = updatedAt;
    }

    public String getId() { return id; }
    public String getTeamA() { return teamA; }
    public String getTeamB() { return teamB; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public short getCurrentInnings() { return currentInnings; }
    public void setCurrentInnings(short currentInnings) { this.currentInnings = currentInnings; }
    public int getCurrentOver() { return currentOver; }
    public void setCurrentOver(int currentOver) { this.currentOver = currentOver; }
    public int getMatchCycle() { return matchCycle; }
    public void setMatchCycle(int matchCycle) { this.matchCycle = matchCycle; }
    public int getLastSeq() { return lastSeq; }
    public void setLastSeq(int lastSeq) { this.lastSeq = lastSeq; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
