package com.krikbuzz.live.repository;

import com.krikbuzz.live.entity.UpcomingMatch;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface UpcomingMatchRepository extends JpaRepository<UpcomingMatch, String> {
    @Query("SELECT u FROM UpcomingMatch u ORDER BY u.scheduledAt ASC NULLS LAST, u.updatedAt DESC, u.matchId ASC")
    Page<UpcomingMatch> findAllOrdered(Pageable pageable);
}
