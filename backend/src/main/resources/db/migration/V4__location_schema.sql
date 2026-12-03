-- Phase 4: Location Infrastructure (PostGIS GEOGRAPHY(POINT, 4326) + GIST Index)

CREATE TABLE IF NOT EXISTS user_locations (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    location GEOGRAPHY(POINT, 4326) NOT NULL,
    accuracy_meters INTEGER,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_locations_gist ON user_locations USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_user_locations_expires_at ON user_locations (expires_at);

CREATE TABLE IF NOT EXISTS location_sharing_preferences (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    is_sharing_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    default_radius_km INTEGER NOT NULL DEFAULT 10,
    precision_mode VARCHAR(32) NOT NULL DEFAULT 'APPROXIMATE',
    ttl_minutes INTEGER NOT NULL DEFAULT 60,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_location_radius_range CHECK (default_radius_km BETWEEN 1 AND 50),
    CONSTRAINT chk_location_ttl_range CHECK (ttl_minutes BETWEEN 15 AND 240),
    CONSTRAINT chk_location_precision_mode CHECK (precision_mode IN ('APPROXIMATE', 'CITY_ONLY'))
);

