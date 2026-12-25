package com.krikbuzz.live.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "leagues")
public class League {
    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(nullable = false, length = 24)
    private String format = "T20";

    @Column(nullable = false, length = 24)
    private String status = "ACTIVE";

    @Column(name = "points_win", nullable = false)
    private int pointsWin = 2;

    @Column(name = "points_tie", nullable = false)
    private int pointsTie = 1;

    @Column(name = "points_draw", nullable = false)
    private int pointsDraw = 0;

    @Column(name = "points_nr", nullable = false)
    private int pointsNr = 1;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    public League() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getFormat() { return format; }
    public void setFormat(String format) { this.format = format; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public int getPointsWin() { return pointsWin; }
    public void setPointsWin(int pointsWin) { this.pointsWin = pointsWin; }
    public int getPointsTie() { return pointsTie; }
    public void setPointsTie(int pointsTie) { this.pointsTie = pointsTie; }
    public int getPointsDraw() { return pointsDraw; }
    public void setPointsDraw(int pointsDraw) { this.pointsDraw = pointsDraw; }
    public int getPointsNr() { return pointsNr; }
    public void setPointsNr(int pointsNr) { this.pointsNr = pointsNr; }
    public Instant getCompletedAt() { return completedAt; }
    public void setCompletedAt(Instant completedAt) { this.completedAt = completedAt; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
