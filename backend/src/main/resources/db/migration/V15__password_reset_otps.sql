-- V15: Password reset OTP table (6-digit codes, separate from long reset tokens)
-- Also drops the unique email constraint to allow multiple accounts per email address.

-- Allow multiple accounts per email (drop unique index, keep non-unique index for lookups)
DROP INDEX IF EXISTS uq_users_email_lower;
CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(email));

CREATE TABLE IF NOT EXISTS password_reset_otps (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    otp_hash        VARCHAR(128) NOT NULL UNIQUE,
    expires_at      TIMESTAMPTZ NOT NULL,
    used_at         TIMESTAMPTZ,
    attempt_count   INT         NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_password_reset_otps_user_id ON password_reset_otps (user_id);
