-- Phase 23: Mystery Sketch Match and "Doodle Me" Avatar Makeovers

ALTER TABLE notifications DROP CONSTRAINT IF EXISTS chk_notifications_type;
ALTER TABLE notifications ADD CONSTRAINT chk_notifications_type CHECK (
    type IN (
        'FRIEND_REQUEST',
        'FRIEND_ACCEPTED',
        'DIRECT_MESSAGE',
        'POST_COMMENT',
        'POST_LIKE',
        'PROFILE_LIKE',
        'AVATAR_MAKEOVER',
        'MYSTERY_SKETCH_REVEAL'
    )
);

CREATE TABLE IF NOT EXISTS mystery_sketch_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    player_a_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    player_b_id UUID REFERENCES users(id) ON DELETE CASCADE,
    prompt VARCHAR(180) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'WAITING',
    strokes_json TEXT NOT NULL DEFAULT '{"width":360,"height":240,"strokes":[]}',
    player_a_reveal BOOLEAN,
    player_b_reveal BOOLEAN,
    conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,
    radius_km INTEGER NOT NULL DEFAULT 25,
    drawing_ends_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_mystery_sketch_status CHECK (status IN ('WAITING', 'DRAWING', 'VOTING', 'REVEALED', 'PASSED', 'EXPIRED')),
    CONSTRAINT chk_mystery_sketch_not_self CHECK (player_b_id IS NULL OR player_a_id <> player_b_id)
);

CREATE INDEX IF NOT EXISTS idx_mystery_sketch_status_expires
    ON mystery_sketch_sessions (status, expires_at);

CREATE INDEX IF NOT EXISTS idx_mystery_sketch_players_created
    ON mystery_sketch_sessions (player_a_id, player_b_id, created_at DESC);

CREATE TABLE IF NOT EXISTS avatar_makeovers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    target_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    artist_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    strokes_json TEXT NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_avatar_makeover_status CHECK (status IN ('PENDING', 'ACTIVE', 'DISMISSED', 'EXPIRED')),
    CONSTRAINT chk_avatar_makeover_not_self CHECK (target_user_id <> artist_user_id)
);

CREATE INDEX IF NOT EXISTS idx_avatar_makeovers_target_status
    ON avatar_makeovers (target_user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_avatar_makeovers_active_expires
    ON avatar_makeovers (status, expires_at);
