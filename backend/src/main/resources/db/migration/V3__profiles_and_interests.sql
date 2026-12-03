-- Phase 3: User Profiles, Privacy Settings, and Interests

CREATE TABLE IF NOT EXISTS user_profiles (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    display_name VARCHAR(100) NOT NULL,
    bio VARCHAR(500),
    avatar_key VARCHAR(255),
    cover_key VARCHAR(255),
    city VARCHAR(100),
    area_label VARCHAR(120),
    languages JSONB NOT NULL DEFAULT '[]'::jsonb,
    profession VARCHAR(120),
    education VARCHAR(120),
    social_links JSONB NOT NULL DEFAULT '{}'::jsonb,
    show_age BOOLEAN NOT NULL DEFAULT TRUE,
    availability_status VARCHAR(32),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS privacy_settings (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    profile_visibility VARCHAR(32) NOT NULL DEFAULT 'PUBLIC_NEARBY',
    discoverable BOOLEAN NOT NULL DEFAULT TRUE,
    friend_request_policy VARCHAR(32) NOT NULL DEFAULT 'EVERYONE',
    message_policy VARCHAR(32) NOT NULL DEFAULT 'FRIENDS_ONLY',
    show_online_status BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_privacy_profile_visibility CHECK (
        profile_visibility IN ('PUBLIC_NEARBY', 'FRIENDS_ONLY', 'PRIVATE')
    ),
    CONSTRAINT chk_privacy_friend_request_policy CHECK (
        friend_request_policy IN ('EVERYONE', 'FRIENDS_OF_FRIENDS', 'NOBODY')
    ),
    CONSTRAINT chk_privacy_message_policy CHECK (
        message_policy IN ('EVERYONE', 'FRIENDS_ONLY', 'NOBODY')
    )
);

CREATE TABLE IF NOT EXISTS interests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(80) NOT NULL UNIQUE,
    category VARCHAR(64) NOT NULL,
    icon VARCHAR(64),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_interests (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    interest_id UUID NOT NULL REFERENCES interests(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, interest_id)
);

CREATE INDEX IF NOT EXISTS idx_user_interests_interest_id ON user_interests (interest_id);

INSERT INTO interests (slug, name, category, icon) VALUES
    ('technology', 'Technology', 'Tech & Innovation', 'Cpu'),
    ('programming', 'Programming', 'Tech & Innovation', 'Code'),
    ('startups', 'Startups', 'Business & Career', 'Rocket'),
    ('business', 'Business', 'Business & Career', 'Briefcase'),
    ('photography', 'Photography', 'Creative Arts', 'Camera'),
    ('music', 'Music', 'Creative Arts', 'Music'),
    ('art', 'Art', 'Creative Arts', 'Palette'),
    ('movies', 'Movies', 'Entertainment', 'Film'),
    ('gaming', 'Gaming', 'Entertainment', 'Gamepad2'),
    ('reading', 'Reading', 'Culture & Learning', 'BookOpen'),
    ('travel', 'Travel', 'Outdoors & Lifestyle', 'Compass'),
    ('trekking', 'Trekking', 'Outdoors & Lifestyle', 'Mountain'),
    ('sports', 'Sports', 'Health & Sports', 'Trophy'),
    ('fitness', 'Fitness', 'Health & Sports', 'Dumbbell'),
    ('food', 'Food', 'Food & Social', 'Utensils'),
    ('coffee', 'Coffee', 'Food & Social', 'Coffee')
ON CONFLICT (slug) DO NOTHING;

