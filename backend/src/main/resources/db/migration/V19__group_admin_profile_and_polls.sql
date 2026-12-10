-- Phase 19: Group profiles, admin/anyone management mode, member roles, and chat polls

ALTER TABLE conversations
    ADD COLUMN IF NOT EXISTS avatar_key VARCHAR(255);

ALTER TABLE conversations
    ADD COLUMN IF NOT EXISTS manage_mode VARCHAR(24) NOT NULL DEFAULT 'ADMIN_ONLY';

ALTER TABLE conversations
    DROP CONSTRAINT IF EXISTS chk_conversations_manage_mode;

ALTER TABLE conversations
    ADD CONSTRAINT chk_conversations_manage_mode
        CHECK (manage_mode IN ('ADMIN_ONLY', 'ANYONE'));

ALTER TABLE conversation_members
    ADD COLUMN IF NOT EXISTS role VARCHAR(24) NOT NULL DEFAULT 'MEMBER';

ALTER TABLE conversation_members
    DROP CONSTRAINT IF EXISTS chk_conv_members_role;

ALTER TABLE conversation_members
    ADD CONSTRAINT chk_conv_members_role
        CHECK (role IN ('ADMIN', 'MEMBER'));

UPDATE conversation_members cm
SET role = 'ADMIN'
FROM conversations c
WHERE cm.conversation_id = c.id
  AND c.type = 'GROUP'
  AND c.created_by_user_id = cm.user_id;

ALTER TABLE messages
    ADD COLUMN IF NOT EXISTS message_type VARCHAR(24) NOT NULL DEFAULT 'TEXT';

ALTER TABLE messages
    DROP CONSTRAINT IF EXISTS chk_messages_type;

ALTER TABLE messages
    ADD CONSTRAINT chk_messages_type
        CHECK (message_type IN ('TEXT', 'POLL'));

CREATE TABLE IF NOT EXISTS chat_polls (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    message_id UUID NOT NULL UNIQUE REFERENCES messages(id) ON DELETE CASCADE,
    created_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    question VARCHAR(240) NOT NULL,
    allow_multiple BOOLEAN NOT NULL DEFAULT FALSE,
    closed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_polls_conv ON chat_polls (conversation_id);

CREATE TABLE IF NOT EXISTS chat_poll_options (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    poll_id UUID NOT NULL REFERENCES chat_polls(id) ON DELETE CASCADE,
    option_text VARCHAR(120) NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_chat_poll_options_poll ON chat_poll_options (poll_id, sort_order);

CREATE TABLE IF NOT EXISTS chat_poll_votes (
    poll_id UUID NOT NULL REFERENCES chat_polls(id) ON DELETE CASCADE,
    option_id UUID NOT NULL REFERENCES chat_poll_options(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (poll_id, option_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_chat_poll_votes_poll ON chat_poll_votes (poll_id);
