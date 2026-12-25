package com.krikbuzz.live.entity;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "innings_summaries", uniqueConstraints = {
        @UniqueConstraint(name = "uq_innings_summary", columnNames = {"match_id", "match_cycle", "innings"})
})
public class InningsSummary {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "match_id", nullable = false, length = 64)
    private String matchId;

    @Column(name = "match_cycle", nullable = false)
    private int matchCycle;

    @Column(nullable = false)
    private short innings;

    @Column(name = "highlights_json", nullable = false, columnDefinition = "TEXT")
    private String highlightsJson;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    public InningsSummary() {}

    public InningsSummary(String matchId, int matchCycle, short innings, String highlightsJson, Instant createdAt) {
        this.matchId = matchId;
        this.matchCycle = matchCycle;
        this.innings = innings;
        this.highlightsJson = highlightsJson;
        this.createdAt = createdAt;
    }

    public Long getId() { return id; }
    public String getMatchId() { return matchId; }
    public int getMatchCycle() { return matchCycle; }
    public short getInnings() { return innings; }
    public String getHighlightsJson() { return highlightsJson; }
    public Instant getCreatedAt() { return createdAt; }
}
