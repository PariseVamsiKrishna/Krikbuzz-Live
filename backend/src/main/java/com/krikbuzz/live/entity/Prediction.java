package com.krikbuzz.live.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "predictions", uniqueConstraints = {
        @UniqueConstraint(name = "uq_predictions_user_over", columnNames = {"match_id", "match_cycle", "user_id", "innings", "over_number"})
})
public class Prediction {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "match_id", nullable = false, length = 64)
    private String matchId;

    @Column(name = "match_cycle", nullable = false)
    private int matchCycle;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(nullable = false)
    private short innings;

    @Column(name = "over_number", nullable = false)
    private int overNumber;

    @Column(nullable = false, length = 8)
    private String bucket;

    @Column(name = "points_awarded", nullable = false)
    private int pointsAwarded;

    @Column(nullable = false)
    private boolean scored;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    public Prediction() {}

    public Prediction(
            String matchId, int matchCycle, UUID userId, short innings,
            int overNumber, String bucket, Instant createdAt
    ) {
        this.matchId = matchId;
        this.matchCycle = matchCycle;
        this.userId = userId;
        this.innings = innings;
        this.overNumber = overNumber;
        this.bucket = bucket;
        this.pointsAwarded = 0;
        this.scored = false;
        this.createdAt = createdAt;
    }

    public Long getId() { return id; }
    public String getMatchId() { return matchId; }
    public int getMatchCycle() { return matchCycle; }
    public UUID getUserId() { return userId; }
    public short getInnings() { return innings; }
    public int getOverNumber() { return overNumber; }
    public String getBucket() { return bucket; }
    public int getPointsAwarded() { return pointsAwarded; }
    public boolean isScored() { return scored; }
    public Instant getCreatedAt() { return createdAt; }

    public void setPointsAwarded(int pointsAwarded) { this.pointsAwarded = pointsAwarded; }
    public void setScored(boolean scored) { this.scored = scored; }
}
