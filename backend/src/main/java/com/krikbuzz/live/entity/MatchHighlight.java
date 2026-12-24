package com.krikbuzz.live.entity;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "match_highlights", uniqueConstraints = {
        @UniqueConstraint(name = "uq_match_highlights_ball_type", columnNames = {"match_id", "match_cycle", "seq", "highlight_type"})
})
public class MatchHighlight {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "match_id", nullable = false, length = 64)
    private String matchId;

    @Column(name = "match_cycle", nullable = false)
    private int matchCycle;

    @Column(nullable = false)
    private short innings;

    @Column(nullable = false)
    private int seq;

    @Column(name = "over_number", nullable = false)
    private int overNumber;

    @Column(name = "ball_in_over", nullable = false)
    private int ballInOver;

    @Column(name = "highlight_type", nullable = false, length = 24)
    private String highlightType;

    @Column(name = "batter_name", nullable = false, length = 64)
    private String batterName;

    @Column(name = "bowler_name", length = 64)
    private String bowlerName;

    @Column(name = "wicket_type", length = 32)
    private String wicketType;

    @Column(nullable = false)
    private int runs;

    @Column(nullable = false, length = 200)
    private String description;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    public MatchHighlight() {}

    public MatchHighlight(
            String matchId, int matchCycle, short innings, int seq, int overNumber, int ballInOver,
            String highlightType, String batterName, String bowlerName, String wicketType,
            int runs, String description, Instant createdAt
    ) {
        this.matchId = matchId;
        this.matchCycle = matchCycle;
        this.innings = innings;
        this.seq = seq;
        this.overNumber = overNumber;
        this.ballInOver = ballInOver;
        this.highlightType = highlightType;
        this.batterName = batterName;
        this.bowlerName = bowlerName;
        this.wicketType = wicketType;
        this.runs = runs;
        this.description = description;
        this.createdAt = createdAt;
    }

    public Long getId() { return id; }
    public String getMatchId() { return matchId; }
    public int getMatchCycle() { return matchCycle; }
    public short getInnings() { return innings; }
    public int getSeq() { return seq; }
    public int getOverNumber() { return overNumber; }
    public int getBallInOver() { return ballInOver; }
    public String getHighlightType() { return highlightType; }
    public String getBatterName() { return batterName; }
    public String getBowlerName() { return bowlerName; }
    public String getWicketType() { return wicketType; }
    public int getRuns() { return runs; }
    public String getDescription() { return description; }
    public Instant getCreatedAt() { return createdAt; }
}
