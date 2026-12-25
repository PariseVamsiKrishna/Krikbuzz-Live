package com.krikbuzz.live.entity;

import java.io.Serializable;
import java.util.Objects;

public class LeagueStandingId implements Serializable {
    private String leagueId;
    private String teamName;

    public LeagueStandingId() {}

    public LeagueStandingId(String leagueId, String teamName) {
        this.leagueId = leagueId;
        this.teamName = teamName;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof LeagueStandingId that)) return false;
        return Objects.equals(leagueId, that.leagueId) && Objects.equals(teamName, that.teamName);
    }

    @Override
    public int hashCode() {
        return Objects.hash(leagueId, teamName);
    }
}
