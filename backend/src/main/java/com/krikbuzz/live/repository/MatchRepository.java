package com.krikbuzz.live.repository;

import com.krikbuzz.live.entity.Match;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface MatchRepository extends JpaRepository<Match, String> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT m FROM Match m WHERE m.id = :id")
    Optional<Match> findByIdForUpdate(@Param("id") String id);

    @Query("SELECT m FROM Match m WHERE UPPER(m.status) IN :statuses ORDER BY m.scheduledAt ASC NULLS LAST, m.updatedAt DESC")
    List<Match> findByStatuses(@Param("statuses") List<String> statuses);

    List<Match> findByLeagueIdOrderByScheduledAtAscUpdatedAtDesc(String leagueId);

    long countByLeagueId(String leagueId);
}
