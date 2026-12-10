-- Phase 18: Friend group conversations

ALTER TABLE conversations
    ADD COLUMN IF NOT EXISTS title VARCHAR(100);

ALTER TABLE conversations
    ADD COLUMN IF NOT EXISTS created_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE conversations
    DROP CONSTRAINT IF EXISTS chk_conversations_type;

ALTER TABLE conversations
    ADD CONSTRAINT chk_conversations_type
        CHECK (type IN ('DIRECT', 'GROUP'));
