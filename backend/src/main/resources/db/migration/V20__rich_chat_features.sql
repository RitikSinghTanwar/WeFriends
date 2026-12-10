-- Phase 20: Chat stickers, photo/document attachments (<5MB), view-once photos, live location sharing, and message deletion

ALTER TABLE messages
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS deleted_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS sticker_provider VARCHAR(32),
    ADD COLUMN IF NOT EXISTS sticker_id VARCHAR(160),
    ADD COLUMN IF NOT EXISTS sticker_url TEXT,
    ADD COLUMN IF NOT EXISTS sticker_animated BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS media_key VARCHAR(255),
    ADD COLUMN IF NOT EXISTS media_name VARCHAR(255),
    ADD COLUMN IF NOT EXISTS media_mime_type VARCHAR(120),
    ADD COLUMN IF NOT EXISTS media_size_bytes BIGINT,
    ADD COLUMN IF NOT EXISTS view_once BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS viewed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS viewed_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS location_lat DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS location_lng DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS location_label VARCHAR(160),
    ADD COLUMN IF NOT EXISTS location_expires_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS location_updated_at TIMESTAMPTZ;

ALTER TABLE messages
    DROP CONSTRAINT IF EXISTS chk_messages_type;

ALTER TABLE messages
    ADD CONSTRAINT chk_messages_type
        CHECK (message_type IN ('TEXT', 'POLL', 'STICKER', 'IMAGE', 'DOCUMENT', 'LOCATION', 'DELETED'));
