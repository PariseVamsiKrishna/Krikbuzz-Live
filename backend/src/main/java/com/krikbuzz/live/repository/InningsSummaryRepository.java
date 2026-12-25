package com.krikbuzz.live.repository;

import com.krikbuzz.live.entity.InningsSummary;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface InningsSummaryRepository extends JpaRepository<InningsSummary, Long> {
    List<InningsSummary> findByMatchIdAndMatchCycleOrderByInningsAsc(String matchId, int matchCycle);
    Optional<InningsSummary> findByMatchIdAndMatchCycleAndInnings(String matchId, int matchCycle, short innings);
}
