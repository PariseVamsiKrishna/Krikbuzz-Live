package com.krikbuzz.live.repository;

import com.krikbuzz.live.entity.MatchHighlight;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MatchHighlightRepository extends JpaRepository<MatchHighlight, Long> {
    List<MatchHighlight> findByMatchIdAndMatchCycleOrderBySeqAsc(String matchId, int matchCycle);
}
