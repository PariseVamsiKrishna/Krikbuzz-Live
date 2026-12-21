CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(120) NOT NULL,
    role VARCHAR(16) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS matches (
    id VARCHAR(64) PRIMARY KEY,
    team_a VARCHAR(80) NOT NULL,
    team_b VARCHAR(80) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'LIVE',
    current_innings SMALLINT NOT NULL DEFAULT 1,
    current_over INT NOT NULL DEFAULT 1,
    match_cycle INT NOT NULL DEFAULT 1,
    last_seq INT NOT NULL DEFAULT 0,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS balls (
    id BIGSERIAL PRIMARY KEY,
    match_id VARCHAR(64) NOT NULL REFERENCES matches(id),
    match_cycle INT NOT NULL DEFAULT 1,
    seq INT NOT NULL,
    innings SMALLINT NOT NULL,
    over_number INT NOT NULL,
    ball_in_over INT NOT NULL,
    is_legal BOOLEAN NOT NULL,
    runs_batter INT NOT NULL,
    runs_extras INT NOT NULL,
    extra_type VARCHAR(16) NOT NULL DEFAULT 'NONE',
    is_wicket BOOLEAN NOT NULL DEFAULT FALSE,
    wicket_type VARCHAR(32),
    batter_name VARCHAR(64) NOT NULL,
    bowler_name VARCHAR(64) NOT NULL,
    ai_commentary TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_balls_match_seq UNIQUE (match_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_balls_match_seq ON balls(match_id, seq);
CREATE INDEX IF NOT EXISTS idx_balls_match_cycle ON balls(match_id, match_cycle, innings, seq);

CREATE TABLE IF NOT EXISTS predictions (
    id BIGSERIAL PRIMARY KEY,
    match_id VARCHAR(64) NOT NULL REFERENCES matches(id),
    match_cycle INT NOT NULL DEFAULT 1,
    user_id UUID NOT NULL REFERENCES users(id),
    innings SMALLINT NOT NULL,
    over_number INT NOT NULL,
    bucket VARCHAR(8) NOT NULL,
    points_awarded INT NOT NULL DEFAULT 0,
    scored BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_predictions_user_over UNIQUE (match_id, match_cycle, user_id, innings, over_number)
);

CREATE INDEX IF NOT EXISTS idx_predictions_lookup ON predictions(match_id, match_cycle, innings, over_number, scored);

CREATE TABLE IF NOT EXISTS chat_messages (
    id BIGSERIAL PRIMARY KEY,
    match_id VARCHAR(64) NOT NULL REFERENCES matches(id),
    user_id UUID NOT NULL REFERENCES users(id),
    user_name VARCHAR(120) NOT NULL,
    text VARCHAR(300) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_chat_match_created ON chat_messages(match_id, created_at DESC);

CREATE TABLE IF NOT EXISTS innings_summaries (
    id BIGSERIAL PRIMARY KEY,
    match_id VARCHAR(64) NOT NULL REFERENCES matches(id),
    match_cycle INT NOT NULL DEFAULT 1,
    innings SMALLINT NOT NULL,
    highlights_json TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_innings_summary UNIQUE (match_id, match_cycle, innings)
);
