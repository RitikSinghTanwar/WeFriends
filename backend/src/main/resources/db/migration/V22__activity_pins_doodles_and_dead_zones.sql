-- Phase 22: Expiring Activity Pins, Chat Doodles, and Privacy Dead Zones

ALTER TABLE messages
    DROP CONSTRAINT IF EXISTS chk_messages_type;

ALTER TABLE messages
    ADD CONSTRAINT chk_messages_type
        CHECK (message_type IN ('TEXT', 'POLL', 'STICKER', 'IMAGE', 'DOCUMENT', 'LOCATION', 'DOODLE', 'DELETED'));

CREATE TABLE IF NOT EXISTS status_pins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,
    title VARCHAR(140) NOT NULL,
    category VARCHAR(32) NOT NULL DEFAULT 'HANGOUT',
    location GEOGRAPHY(POINT, 4326) NOT NULL,
    area_label VARCHAR(120),
    max_participants INTEGER NOT NULL DEFAULT 6,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_status_pins_gist ON status_pins USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_status_pins_expires_at ON status_pins (expires_at);
CREATE INDEX IF NOT EXISTS idx_status_pins_creator ON status_pins (creator_id);

CREATE TABLE IF NOT EXISTS status_pin_joins (
    pin_id UUID NOT NULL REFERENCES status_pins(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (pin_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_status_pin_joins_user ON status_pin_joins (user_id);

CREATE TABLE IF NOT EXISTS location_dead_zones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    label VARCHAR(60) NOT NULL,
    center GEOGRAPHY(POINT, 4326) NOT NULL,
    radius_meters INTEGER NOT NULL DEFAULT 300 CHECK (radius_meters BETWEEN 100 AND 2000),
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_location_dead_zones_gist ON location_dead_zones USING GIST (center);
CREATE INDEX IF NOT EXISTS idx_location_dead_zones_user ON location_dead_zones (user_id, enabled);
