ALTER TABLE conversations
    ADD COLUMN IF NOT EXISTS request_status VARCHAR(24) NOT NULL DEFAULT 'ACCEPTED';

ALTER TABLE conversations
    ADD COLUMN IF NOT EXISTS requested_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE conversations
    DROP CONSTRAINT IF EXISTS chk_conversations_request_status;

ALTER TABLE conversations
    ADD CONSTRAINT chk_conversations_request_status
        CHECK (request_status IN ('ACCEPTED', 'PENDING', 'REJECTED'));

-- Convert any pre-existing empty non-friend conversations into a fresh pending request state
UPDATE conversations c
SET request_status = 'PENDING'
WHERE c.last_message_at IS NULL
  AND c.request_status = 'ACCEPTED'
  AND c.requested_by_user_id IS NULL
  AND EXISTS (
      SELECT 1
      FROM conversation_members m1
      JOIN conversation_members m2 ON m2.conversation_id = m1.conversation_id AND m2.user_id <> m1.user_id
      WHERE m1.conversation_id = c.id
        AND NOT EXISTS (
            SELECT 1 FROM friendships f
            WHERE (f.user_low_id = m1.user_id AND f.user_high_id = m2.user_id)
               OR (f.user_low_id = m2.user_id AND f.user_high_id = m1.user_id)
        )
  );
