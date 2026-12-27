package com.krikbuzz.live.repository;

import com.krikbuzz.live.entity.InningsSummary;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface InningsSummaryRepository extends JpaRepository<InningsSummary, Long> {
    List<InningsSummary> findByMatchIdAndMatchCycleOrderByInningsAsc(String matchId, int matchCycle);
    Optional<InningsSummary> findByMatchIdAndMatchCycleAndInnings(String matchId, int matchCycle, short innings);

    @Query("SELECT s FROM InningsSummary s WHERE s.matchId IN :matchIds " +
            "AND s.matchCycle = (SELECT m.matchCycle FROM Match m WHERE m.id = s.matchId) " +
            "ORDER BY s.matchId ASC, s.innings ASC")
    List<InningsSummary> findCurrentCycleSummariesByMatchIds(@Param("matchIds") Collection<String> matchIds);
}
