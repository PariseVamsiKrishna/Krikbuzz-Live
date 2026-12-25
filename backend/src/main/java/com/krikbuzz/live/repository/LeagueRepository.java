package com.krikbuzz.live.repository;

import com.krikbuzz.live.entity.League;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface LeagueRepository extends JpaRepository<League, String> {
    @Query("SELECT l FROM League l WHERE UPPER(l.status) <> 'COMPLETED' OR l.completedAt IS NULL OR l.completedAt > :cutoff ORDER BY l.createdAt DESC")
    List<League> findActiveOrRecent(@Param("cutoff") Instant cutoff);

    @Query("SELECT l.id FROM League l WHERE UPPER(l.status) = 'COMPLETED' AND l.completedAt IS NOT NULL AND l.completedAt <= :cutoff")
    List<String> findExpiredLeagueIds(@Param("cutoff") Instant cutoff);
}
