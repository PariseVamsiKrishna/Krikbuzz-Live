package com.krikbuzz.live.repository;

import com.krikbuzz.live.entity.Ball;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface BallRepository extends JpaRepository<Ball, Long> {

    List<Ball> findByMatchIdAndSeqGreaterThanOrderBySeqAsc(String matchId, int since);

    List<Ball> findTop500ByMatchIdOrderBySeqDesc(String matchId);

    List<Ball> findTop10ByMatchIdAndMatchCycleOrderBySeqDesc(String matchId, int matchCycle);

    long countByMatchId(String matchId);

    Optional<Ball> findByMatchIdAndSeq(String matchId, int seq);

    List<Ball> findByMatchIdAndMatchCycleAndInningsOrderBySeqAsc(String matchId, int matchCycle, short innings);

    @Query("SELECT b FROM Ball b WHERE b.matchId IN :matchIds " +
            "AND b.matchCycle = (SELECT m.matchCycle FROM Match m WHERE m.id = b.matchId) " +
            "ORDER BY b.matchId ASC, b.seq ASC")
    List<Ball> findCurrentCycleBallsByMatchIds(@Param("matchIds") Collection<String> matchIds);

    @Query("SELECT COALESCE(SUM(b.runsBatter + b.runsExtras), 0) FROM Ball b " +
            "WHERE b.matchId = :matchId AND b.matchCycle = :cycle AND b.innings = :innings")
    int sumInningsRuns(@Param("matchId") String matchId, @Param("cycle") int cycle, @Param("innings") short innings);

    @Query("SELECT COALESCE(SUM(b.runsBatter + b.runsExtras), 0), " +
            "COALESCE(SUM(CASE WHEN b.isWicket = true THEN 1 ELSE 0 END), 0), " +
            "COALESCE(SUM(CASE WHEN b.isLegal = true THEN 1 ELSE 0 END), 0) " +
            "FROM Ball b WHERE b.matchId = :matchId AND b.matchCycle = :cycle AND b.innings = :innings AND b.seq <= :maxSeq")
    Object[] sumStateUpToSeq(@Param("matchId") String matchId, @Param("cycle") int cycle, @Param("innings") short innings, @Param("maxSeq") int maxSeq);

    @Modifying
    @Query("UPDATE Ball b SET b.aiCommentary = :commentary " +
            "WHERE b.matchId = :matchId AND b.seq = :seq " +
            "AND (b.aiCommentary IS NULL OR TRIM(b.aiCommentary) = '')")
    int setAiCommentaryIfBlank(@Param("matchId") String matchId, @Param("seq") int seq, @Param("commentary") String commentary);
}
