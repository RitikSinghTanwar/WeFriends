-- Phase 10: Persistent media storage (survives container restarts) & chat message replies

CREATE TABLE IF NOT EXISTS stored_media (
    object_key VARCHAR(255) PRIMARY KEY,
    content_type VARCHAR(64) NOT NULL,
    data BYTEA NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE messages
    ADD COLUMN IF NOT EXISTS reply_to_message_id UUID REFERENCES messages(id) ON DELETE SET NULL;
