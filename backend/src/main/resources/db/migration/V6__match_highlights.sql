CREATE TABLE IF NOT EXISTS match_highlights (
    id BIGSERIAL PRIMARY KEY,
    match_id VARCHAR(64) NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    match_cycle INT NOT NULL DEFAULT 1,
    innings SMALLINT NOT NULL,
    seq INT NOT NULL,
    over_number INT NOT NULL,
    ball_in_over INT NOT NULL,
    highlight_type VARCHAR(24) NOT NULL,
    batter_name VARCHAR(64) NOT NULL,
    bowler_name VARCHAR(64),
    wicket_type VARCHAR(32),
    runs INT NOT NULL DEFAULT 0,
    description VARCHAR(200) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_match_highlights_ball_type UNIQUE (match_id, match_cycle, seq, highlight_type)
);

CREATE INDEX IF NOT EXISTS idx_match_highlights_lookup
    ON match_highlights(match_id, match_cycle, innings, seq);
