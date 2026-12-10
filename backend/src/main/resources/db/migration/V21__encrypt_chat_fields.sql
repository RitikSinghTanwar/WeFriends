-- Phase 21: Widen chat message location_label and poll text columns to TEXT for AES-GCM encrypted storage

ALTER TABLE messages
    ALTER COLUMN location_label TYPE TEXT;

ALTER TABLE chat_polls
    ALTER COLUMN question TYPE TEXT;

ALTER TABLE chat_poll_options
    ALTER COLUMN option_text TYPE TEXT;
