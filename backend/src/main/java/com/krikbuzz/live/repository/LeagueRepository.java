package com.krikbuzz.live.repository;

import com.krikbuzz.live.entity.League;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface LeagueRepository extends JpaRepository<League, String> {
    @Query("SELECT l FROM League l WHERE UPPER(l.status) <> 'COMPLETED' OR l.completedAt IS NULL OR l.completedAt > :cutoff ORDER BY l.createdAt DESC")
    List<League> findActiveOrRecent(@Param("cutoff") Instant cutoff);

    @Query("SELECT l.id FROM League l WHERE UPPER(l.status) = 'COMPLETED' AND l.completedAt IS NOT NULL AND l.completedAt <= :cutoff")
    List<String> findExpiredLeagueIds(@Param("cutoff") Instant cutoff);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT l FROM League l WHERE l.id = :id")
    Optional<League> findByIdForUpdate(@Param("id") String id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT l FROM League l WHERE l.id = :id AND UPPER(l.status) = 'COMPLETED' AND l.completedAt IS NOT NULL AND l.completedAt <= :cutoff")
    Optional<League> findExpiredByIdForUpdate(@Param("id") String id, @Param("cutoff") Instant cutoff);
}
