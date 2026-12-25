package com.krikbuzz.live.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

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

    @Column(name = "overs_per_innings", nullable = false)
    private int oversPerInnings = 5;

    @Column(name = "batting_team", length = 64)
    private String battingTeam;

    @Column(name = "bowling_team", length = 64)
    private String bowlingTeam;

    @Column(nullable = false, length = 16)
    private String mode = "SIMULATED";

    @Column(name = "simulator_paused", nullable = false)
    private boolean simulatorPaused = false;

    @Column(name = "team_a_squad", columnDefinition = "TEXT")
    private String teamASquad;

    @Column(name = "team_b_squad", columnDefinition = "TEXT")
    private String teamBSquad;

    @Column(name = "team_a_roles", columnDefinition = "TEXT")
    private String teamARoles;

    @Column(name = "team_b_roles", columnDefinition = "TEXT")
    private String teamBRoles;

    @Column(name = "scheduled_at")
    private Instant scheduledAt;

    @Column(name = "toss_info", length = 160)
    private String tossInfo;

    @Column(length = 120)
    private String venue;

    @Column(name = "created_by")
    private UUID createdBy;

    @Column(name = "league_id", length = 64)
    private String leagueId;

    @Column(name = "result_type", length = 16)
    private String resultType;

    @Column(name = "counted_in_standings", nullable = false)
    private boolean countedInStandings = false;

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
    public void setId(String id) { this.id = id; }
    public String getTeamA() { return teamA; }
    public void setTeamA(String teamA) { this.teamA = teamA; }
    public String getTeamB() { return teamB; }
    public void setTeamB(String teamB) { this.teamB = teamB; }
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
    public int getOversPerInnings() { return oversPerInnings; }
    public void setOversPerInnings(int oversPerInnings) { this.oversPerInnings = oversPerInnings; }
    public String getBattingTeam() { return battingTeam; }
    public void setBattingTeam(String battingTeam) { this.battingTeam = battingTeam; }
    public String getBowlingTeam() { return bowlingTeam; }
    public void setBowlingTeam(String bowlingTeam) { this.bowlingTeam = bowlingTeam; }
    public String getMode() { return mode; }
    public void setMode(String mode) { this.mode = mode; }
    public boolean isSimulatorPaused() { return simulatorPaused; }
    public void setSimulatorPaused(boolean simulatorPaused) { this.simulatorPaused = simulatorPaused; }
    public String getTeamASquad() { return teamASquad; }
    public void setTeamASquad(String teamASquad) { this.teamASquad = teamASquad; }
    public String getTeamBSquad() { return teamBSquad; }
    public void setTeamBSquad(String teamBSquad) { this.teamBSquad = teamBSquad; }
    public String getTeamARoles() { return teamARoles; }
    public void setTeamARoles(String teamARoles) { this.teamARoles = teamARoles; }
    public String getTeamBRoles() { return teamBRoles; }
    public void setTeamBRoles(String teamBRoles) { this.teamBRoles = teamBRoles; }
    public Instant getScheduledAt() { return scheduledAt; }
    public void setScheduledAt(Instant scheduledAt) { this.scheduledAt = scheduledAt; }
    public String getTossInfo() { return tossInfo; }
    public void setTossInfo(String tossInfo) { this.tossInfo = tossInfo; }
    public String getVenue() { return venue; }
    public void setVenue(String venue) { this.venue = venue; }
    public UUID getCreatedBy() { return createdBy; }
    public void setCreatedBy(UUID createdBy) { this.createdBy = createdBy; }
    public String getLeagueId() { return leagueId; }
    public void setLeagueId(String leagueId) { this.leagueId = leagueId; }
    public String getResultType() { return resultType; }
    public void setResultType(String resultType) { this.resultType = resultType; }
    public boolean isCountedInStandings() { return countedInStandings; }
    public void setCountedInStandings(boolean countedInStandings) { this.countedInStandings = countedInStandings; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }

    public String resolveBattingTeam(int innings) {
        String first = (battingTeam != null && !battingTeam.isBlank()) ? battingTeam : teamA;
        String second = (bowlingTeam != null && !bowlingTeam.isBlank()) ? bowlingTeam : teamB;
        return innings == 1 ? first : second;
    }

    public String resolveBowlingTeam(int innings) {
        String first = (battingTeam != null && !battingTeam.isBlank()) ? battingTeam : teamA;
        String second = (bowlingTeam != null && !bowlingTeam.isBlank()) ? bowlingTeam : teamB;
        return innings == 1 ? second : first;
    }
}
