-- Phase 11: Add gender field to user_profiles for guided onboarding & profile setup
ALTER TABLE user_profiles
    ADD COLUMN IF NOT EXISTS gender VARCHAR(40);
