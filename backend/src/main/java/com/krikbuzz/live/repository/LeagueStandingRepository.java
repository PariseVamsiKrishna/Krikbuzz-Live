package com.krikbuzz.live.repository;

import com.krikbuzz.live.entity.LeagueStanding;
import com.krikbuzz.live.entity.LeagueStandingId;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LeagueStandingRepository extends JpaRepository<LeagueStanding, LeagueStandingId> {
    List<LeagueStanding> findByLeagueId(String leagueId);
}
