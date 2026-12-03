-- Phase 12: Discover profile likes/dislikes and real-time profile like notifications

ALTER TABLE notifications DROP CONSTRAINT IF EXISTS chk_notifications_type;
ALTER TABLE notifications ADD CONSTRAINT chk_notifications_type CHECK (
    type IN (
        'FRIEND_REQUEST',
        'FRIEND_ACCEPTED',
        'DIRECT_MESSAGE',
        'POST_COMMENT',
        'POST_LIKE',
        'PROFILE_LIKE'
    )
);

CREATE TABLE IF NOT EXISTS profile_reactions (
    actor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reaction VARCHAR(16) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (actor_id, target_user_id),
    CONSTRAINT chk_profile_reactions_not_self CHECK (actor_id <> target_user_id),
    CONSTRAINT chk_profile_reactions_type CHECK (reaction IN ('LIKE', 'DISLIKE'))
);

CREATE INDEX IF NOT EXISTS idx_profile_reactions_target ON profile_reactions (target_user_id, reaction);
