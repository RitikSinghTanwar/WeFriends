-- Phase 14: Unique username per user
ALTER TABLE users ADD COLUMN IF NOT EXISTS username VARCHAR(30);

-- Backfill existing users with a username derived from their email local-part + short id suffix
UPDATE users
SET username = LOWER(REGEXP_REPLACE(SPLIT_PART(email, '@', 1), '[^a-z0-9_]', '', 'g'))
           || '_' || SUBSTRING(REPLACE(id::text, '-', ''), 1, 6)
WHERE username IS NULL;

-- Now enforce NOT NULL and unique
ALTER TABLE users ALTER COLUMN username SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_username ON users (LOWER(username));
