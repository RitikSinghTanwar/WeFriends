-- Phase 16: Ephemeral 24-hour user stories

CREATE TABLE IF NOT EXISTS user_stories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    media_key VARCHAR(255),
    caption VARCHAR(500),
    background_color VARCHAR(32),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_stories_expires_created ON user_stories (expires_at DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_stories_author_expires ON user_stories (author_id, expires_at DESC);
