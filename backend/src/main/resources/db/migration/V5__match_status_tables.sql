CREATE TABLE IF NOT EXISTS upcoming_matches (
    match_id VARCHAR(64) PRIMARY KEY REFERENCES matches(id) ON DELETE CASCADE,
    team_a VARCHAR(80) NOT NULL,
    team_b VARCHAR(80) NOT NULL,
    venue VARCHAR(120),
    overs_per_innings INT NOT NULL DEFAULT 5,
    scheduled_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS live_matches (
    match_id VARCHAR(64) PRIMARY KEY REFERENCES matches(id) ON DELETE CASCADE,
    team_a VARCHAR(80) NOT NULL,
    team_b VARCHAR(80) NOT NULL,
    venue VARCHAR(120),
    overs_per_innings INT NOT NULL DEFAULT 5,
    toss_info VARCHAR(160),
    batting_team VARCHAR(64),
    bowling_team VARCHAR(64),
    current_innings SMALLINT NOT NULL DEFAULT 1,
    current_over INT NOT NULL DEFAULT 1,
    runs INT NOT NULL DEFAULT 0,
    wickets INT NOT NULL DEFAULT 0,
    overs VARCHAR(16) NOT NULL DEFAULT '0.0',
    run_rate DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS completed_matches (
    match_id VARCHAR(64) PRIMARY KEY REFERENCES matches(id) ON DELETE CASCADE,
    team_a VARCHAR(80) NOT NULL,
    team_b VARCHAR(80) NOT NULL,
    venue VARCHAR(120),
    overs_per_innings INT NOT NULL DEFAULT 5,
    toss_info VARCHAR(160),
    result VARCHAR(160),
    runs INT NOT NULL DEFAULT 0,
    wickets INT NOT NULL DEFAULT 0,
    overs VARCHAR(16) NOT NULL DEFAULT '0.0',
    run_rate DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    completed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_upcoming_matches_sched ON upcoming_matches(scheduled_at, updated_at);
CREATE INDEX IF NOT EXISTS idx_live_matches_updated ON live_matches(updated_at);
CREATE INDEX IF NOT EXISTS idx_completed_matches_done ON completed_matches(completed_at);

INSERT INTO upcoming_matches (match_id, team_a, team_b, venue, overs_per_innings, scheduled_at, updated_at)
SELECT id, team_a, team_b, venue, overs_per_innings, scheduled_at, updated_at
FROM matches WHERE UPPER(status) = 'UPCOMING';

INSERT INTO live_matches (match_id, team_a, team_b, venue, overs_per_innings, toss_info, batting_team, bowling_team, current_innings, current_over, updated_at)
SELECT id, team_a, team_b, venue, overs_per_innings, toss_info, batting_team, bowling_team, current_innings, current_over, updated_at
FROM matches WHERE UPPER(status) = 'LIVE';

INSERT INTO completed_matches (match_id, team_a, team_b, venue, overs_per_innings, toss_info, completed_at)
SELECT id, team_a, team_b, venue, overs_per_innings, toss_info, updated_at
FROM matches WHERE UPPER(status) = 'COMPLETED';
