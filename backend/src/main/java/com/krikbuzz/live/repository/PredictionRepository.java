package com.krikbuzz.live.repository;

import com.krikbuzz.live.entity.Prediction;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface PredictionRepository extends JpaRepository<Prediction, Long> {

    List<Prediction> findByMatchIdAndMatchCycleAndUserIdOrderByInningsAscOverNumberAsc(
            String matchId, int matchCycle, UUID userId);

    List<Prediction> findByMatchIdAndMatchCycleAndInningsAndOverNumberAndScoredFalse(
            String matchId, int matchCycle, short innings, int overNumber);

    List<Prediction> findByMatchIdAndMatchCycleAndInningsAndScoredFalse(
            String matchId, int matchCycle, short innings);

    @Query("SELECT p.userId, u.name, SUM(p.pointsAwarded), " +
            "SUM(CASE WHEN p.pointsAwarded = 10 THEN 1 ELSE 0 END), COUNT(p) " +
            "FROM Prediction p, User u " +
            "WHERE u.id = p.userId AND p.matchId = :matchId AND p.matchCycle = :cycle AND p.scored = true " +
            "GROUP BY p.userId, u.name " +
            "ORDER BY SUM(p.pointsAwarded) DESC, SUM(CASE WHEN p.pointsAwarded = 10 THEN 1 ELSE 0 END) DESC, u.name ASC")
    List<Object[]> aggregateLeaderboard(
            @Param("matchId") String matchId,
            @Param("cycle") int cycle,
            Pageable pageable);
}
