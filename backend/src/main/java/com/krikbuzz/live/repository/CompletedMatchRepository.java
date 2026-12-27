package com.krikbuzz.live.repository;

import com.krikbuzz.live.entity.CompletedMatch;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CompletedMatchRepository extends JpaRepository<CompletedMatch, String> {
    Page<CompletedMatch> findAllByOrderByCompletedAtDescMatchIdAsc(Pageable pageable);
}
