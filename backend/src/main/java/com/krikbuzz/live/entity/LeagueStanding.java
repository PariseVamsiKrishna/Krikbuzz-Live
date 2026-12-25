package com.krikbuzz.live.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "league_standings")
@IdClass(LeagueStandingId.class)
public class LeagueStanding {
    @Id
    @Column(name = "league_id", length = 64)
    private String leagueId;

    @Id
    @Column(name = "team_name", length = 80)
    private String teamName;

    @Column(name = "matches_played", nullable = false)
    private int matchesPlayed;

    @Column(nullable = false)
    private int won;

    @Column(nullable = false)
    private int lost;

    @Column(nullable = false)
    private int tied;

    @Column(nullable = false)
    private int drawn;

    @Column(nullable = false)
    private int nr;

    @Column(nullable = false)
    private int points;

    @Column(nullable = false)
    private double pct;

    public LeagueStanding() {}

    public LeagueStanding(String leagueId, String teamName) {
        this.leagueId = leagueId;
        this.teamName = teamName;
    }

    public String getLeagueId() { return leagueId; }
    public String getTeamName() { return teamName; }
    public int getMatchesPlayed() { return matchesPlayed; }
    public void setMatchesPlayed(int matchesPlayed) { this.matchesPlayed = matchesPlayed; }
    public int getWon() { return won; }
    public void setWon(int won) { this.won = won; }
    public int getLost() { return lost; }
    public void setLost(int lost) { this.lost = lost; }
    public int getTied() { return tied; }
    public void setTied(int tied) { this.tied = tied; }
    public int getDrawn() { return drawn; }
    public void setDrawn(int drawn) { this.drawn = drawn; }
    public int getNr() { return nr; }
    public void setNr(int nr) { this.nr = nr; }
    public int getPoints() { return points; }
    public void setPoints(int points) { this.points = points; }
    public double getPct() { return pct; }
    public void setPct(double pct) { this.pct = pct; }
}
