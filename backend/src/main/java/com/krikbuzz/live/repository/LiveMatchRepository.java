package com.krikbuzz.live.repository;

import com.krikbuzz.live.entity.LiveMatch;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LiveMatchRepository extends JpaRepository<LiveMatch, String> {
    Page<LiveMatch> findAllByOrderByUpdatedAtDescMatchIdAsc(Pageable pageable);
}
