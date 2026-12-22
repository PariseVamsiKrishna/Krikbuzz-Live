package com.krikbuzz.live.entity;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "balls", uniqueConstraints = {
        @UniqueConstraint(name = "uq_balls_match_seq", columnNames = {"match_id", "seq"})
})
public class Ball {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "match_id", nullable = false, length = 64)
    private String matchId;

    @Column(name = "match_cycle", nullable = false)
    private int matchCycle;

    @Column(nullable = false)
    private int seq;

    @Column(nullable = false)
    private short innings;

    @Column(name = "over_number", nullable = false)
    private int overNumber;

    @Column(name = "ball_in_over", nullable = false)
    private int ballInOver;

    @Column(name = "is_legal", nullable = false)
    private boolean isLegal;

    @Column(name = "runs_batter", nullable = false)
    private int runsBatter;

    @Column(name = "runs_extras", nullable = false)
    private int runsExtras;

    @Column(name = "extra_type", nullable = false, length = 16)
    private String extraType;

    @Column(name = "is_wicket", nullable = false)
    private boolean isWicket;

    @Column(name = "wicket_type", length = 32)
    private String wicketType;

    @Column(name = "batter_name", nullable = false, length = 64)
    private String batterName;

    @Column(name = "non_striker", length = 64)
    private String nonStriker;

    @Column(name = "player_out", length = 64)
    private String playerOut;

    @Column(name = "bowler_name", nullable = false, length = 64)
    private String bowlerName;

    @Column(name = "ai_commentary", columnDefinition = "TEXT")
    private String aiCommentary;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    public Ball() {}

    public Long getId() { return id; }
    public String getMatchId() { return matchId; }
    public void setMatchId(String matchId) { this.matchId = matchId; }
    public int getMatchCycle() { return matchCycle; }
    public void setMatchCycle(int matchCycle) { this.matchCycle = matchCycle; }
    public int getSeq() { return seq; }
    public void setSeq(int seq) { this.seq = seq; }
    public short getInnings() { return innings; }
    public void setInnings(short innings) { this.innings = innings; }
    public int getOverNumber() { return overNumber; }
    public void setOverNumber(int overNumber) { this.overNumber = overNumber; }
    public int getBallInOver() { return ballInOver; }
    public void setBallInOver(int ballInOver) { this.ballInOver = ballInOver; }
    public boolean isLegal() { return isLegal; }
    public void setLegal(boolean legal) { isLegal = legal; }
    public int getRunsBatter() { return runsBatter; }
    public void setRunsBatter(int runsBatter) { this.runsBatter = runsBatter; }
    public int getRunsExtras() { return runsExtras; }
    public void setRunsExtras(int runsExtras) { this.runsExtras = runsExtras; }
    public String getExtraType() { return extraType; }
    public void setExtraType(String extraType) { this.extraType = extraType; }
    public boolean isWicket() { return isWicket; }
    public void setWicket(boolean wicket) { isWicket = wicket; }
    public String getWicketType() { return wicketType; }
    public void setWicketType(String wicketType) { this.wicketType = wicketType; }
    public String getBatterName() { return batterName; }
    public void setBatterName(String batterName) { this.batterName = batterName; }
    public String getNonStriker() { return nonStriker; }
    public void setNonStriker(String nonStriker) { this.nonStriker = nonStriker; }
    public String getPlayerOut() { return playerOut; }
    public void setPlayerOut(String playerOut) { this.playerOut = playerOut; }
    public String getBowlerName() { return bowlerName; }
    public void setBowlerName(String bowlerName) { this.bowlerName = bowlerName; }
    public String getAiCommentary() { return aiCommentary; }
    public void setAiCommentary(String aiCommentary) { this.aiCommentary = aiCommentary; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public int getTotalRuns() { return runsBatter + runsExtras; }
}
