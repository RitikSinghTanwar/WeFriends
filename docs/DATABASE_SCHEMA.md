# Database Schema Design — Near Me Friends (We Friends)

> **Database Engine:** PostgreSQL 17 + PostGIS
> **Schema Management:** Flyway (incremental migrations implemented module-by-module)
> **Status:** Design Blueprint (No Flyway migrations have been created yet.)

---

## 1. Design Conventions & Invariants

- **Primary Keys:** `UUID` (e.g., `gen_random_uuid()`) for user-facing entities to prevent sequential ID enumeration; `BIGINT` / `UUID` for high-volume join/log tables where appropriate.
- **Timestamps:** All tables include `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()` and (where mutable) `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`.
- **Geospatial Type:** `GEOGRAPHY(POINT, 4326)` with `GIST` spatial index for accurate earth-surface distance queries (`ST_DWithin`, `ST_Distance`).
- **Privacy & Retention:**
  - `user_locations` stores **only the latest active point per user** (no historical location trail table).
  - Location records include `expires_at` and are purged/ignored once expired or disabled.
  - Explicit `consents` and `privacy_settings` tables track user permissions for DPDPA/privacy readiness.
- **Incremental Flyway Strategy:** Do **not** create all 30 tables in `V1`. Create migrations per development phase as each backend module is implemented.

---

## 2. Entity-Relationship Overview

```mermaid
erDiagram
    users ||--|| user_profiles : has
    users ||--o{ user_roles : assigned
    users ||--o{ refresh_tokens : owns
    users ||--o{ email_verifications : verifies
    users ||--o{ password_reset_tokens : resets
    users ||--o{ consents : records
    users ||--|| privacy_settings : configures
    users ||--o| user_locations : shares_current
    users ||--|| location_sharing_preferences : controls

    users ||--o{ user_interests : selects
    interests ||--o{ user_interests : tagged_in

    users ||--o{ friend_requests : sends_or_receives
    users ||--o{ friendships : connected_via
    users ||--o{ follows : follows

    users ||--o{ posts : authors
    posts ||--o{ post_media : contains
    posts ||--o{ comments : has
    posts ||--o{ post_reactions : receives

    conversations ||--o{ conversation_members : includes
    users ||--o{ conversation_members : participates
    conversations ||--o{ messages : stores
    messages ||--o{ message_attachments : attaches

    users ||--o{ notifications : receives
    users ||--|| notification_preferences : sets
    users ||--o{ device_tokens : registers

    users ||--o{ user_blocks : blocks_or_blocked
    users ||--o{ reports : files
    users ||--o{ moderation_actions : subject_of
    users ||--o{ audit_logs : actor
```

---

## 3. Planned Flyway Migration Phases & Logical Tables

### Migration Phase A — Extensions & Foundation (`V1`)
- Enable PostgreSQL extensions:
  - `CREATE EXTENSION IF NOT EXISTS postgis;`
  - `CREATE EXTENSION IF NOT EXISTS pgcrypto;` (if needed alongside PostgreSQL 17 built-in `gen_random_uuid()`)

### Migration Phase B — Authentication & Users (Module 1)
1. **`users`**
   - `id UUID PK`, `email VARCHAR(255) UNIQUE NOT NULL`, `password_hash VARCHAR(255) NOT NULL`, `date_of_birth DATE NOT NULL` (18+ enforced in app + check), `status VARCHAR(32) NOT NULL` (`PENDING_VERIFICATION`, `ACTIVE`, `DEACTIVATED`, `SUSPENDED`, `BANNED`, `DELETED`), `email_verified_at TIMESTAMPTZ`, `deleted_at TIMESTAMPTZ`, `created_at`, `updated_at`
   - Indexes: `UNIQUE(LOWER(email))`, `idx_users_status`
2. **`user_roles`**
   - `id UUID PK`, `user_id UUID FK -> users(id) ON DELETE CASCADE`, `role VARCHAR(32) NOT NULL` (`ROLE_USER`, `ROLE_MODERATOR`, `ROLE_ADMIN`), `created_at`
   - Constraint: `UNIQUE(user_id, role)`
3. **`refresh_tokens`**
   - `id UUID PK`, `user_id UUID FK -> users(id) ON DELETE CASCADE`, `token_hash VARCHAR(255) UNIQUE NOT NULL`, `family_id UUID NOT NULL`, `expires_at TIMESTAMPTZ NOT NULL`, `revoked_at TIMESTAMPTZ`, `user_agent VARCHAR(512)`, `ip_address INET`, `created_at`
   - Indexes: `idx_refresh_tokens_user_id`, `idx_refresh_tokens_expires_at`
4. **`email_verifications`**
   - `id UUID PK`, `user_id UUID FK -> users(id) ON DELETE CASCADE`, `token_hash VARCHAR(255) UNIQUE NOT NULL`, `expires_at TIMESTAMPTZ NOT NULL`, `verified_at TIMESTAMPTZ`, `created_at`
5. **`password_reset_tokens`**
   - `id UUID PK`, `user_id UUID FK -> users(id) ON DELETE CASCADE`, `token_hash VARCHAR(255) UNIQUE NOT NULL`, `expires_at TIMESTAMPTZ NOT NULL`, `used_at TIMESTAMPTZ`, `created_at`
6. **`consents`** (created early so registration records policy acceptance)
   - `id UUID PK`, `user_id UUID FK -> users(id) ON DELETE CASCADE`, `consent_type VARCHAR(64) NOT NULL` (`TERMS`, `PRIVACY_POLICY`, `AGE_18_PLUS`, `LOCATION_SHARING`), `policy_version VARCHAR(32) NOT NULL`, `granted BOOLEAN NOT NULL`, `granted_at TIMESTAMPTZ NOT NULL`, `revoked_at TIMESTAMPTZ`, `ip_address INET`

### Migration Phase C — Profiles, Privacy Settings & Interests (Modules 2 & 3)
7. **`user_profiles`**
   - `user_id UUID PK FK -> users(id) ON DELETE CASCADE`, `display_name VARCHAR(100) NOT NULL`, `bio VARCHAR(500)`, `avatar_key VARCHAR(512)`, `cover_key VARCHAR(512)`, `city VARCHAR(100)`, `area_label VARCHAR(120)`, `languages TEXT[]`, `profession VARCHAR(120)`, `education VARCHAR(120)`, `social_links JSONB`, `show_age BOOLEAN NOT NULL DEFAULT TRUE`, `availability_status VARCHAR(32)`, `created_at`, `updated_at`
8. **`privacy_settings`**
   - `user_id UUID PK FK -> users(id) ON DELETE CASCADE`, `profile_visibility VARCHAR(32) NOT NULL DEFAULT 'PUBLIC_NEARBY'` (`PUBLIC_NEARBY`, `FRIENDS_ONLY`, `PRIVATE`), `discoverable BOOLEAN NOT NULL DEFAULT TRUE`, `friend_request_policy VARCHAR(32) NOT NULL DEFAULT 'EVERYONE'`, `message_policy VARCHAR(32) NOT NULL DEFAULT 'FRIENDS_ONLY'`, `show_online_status BOOLEAN NOT NULL DEFAULT TRUE`, `updated_at`
9. **`interests`**
   - `id UUID PK`, `slug VARCHAR(64) UNIQUE NOT NULL`, `name VARCHAR(80) UNIQUE NOT NULL`, `category VARCHAR(64)`, `icon VARCHAR(64)`, `is_active BOOLEAN NOT NULL DEFAULT TRUE`, `created_at`
10. **`user_interests`**
    - `user_id UUID FK -> users(id) ON DELETE CASCADE`, `interest_id UUID FK -> interests(id) ON DELETE CASCADE`, `created_at`
    - Composite PK: `(user_id, interest_id)`
    - Index: `idx_user_interests_interest_id`

### Migration Phase D — Location & Discovery (Modules 4 & 5)
11. **`user_locations`**
    - `user_id UUID PK FK -> users(id) ON DELETE CASCADE`, `location GEOGRAPHY(POINT, 4326) NOT NULL`, `accuracy_meters INTEGER`, `updated_at TIMESTAMPTZ NOT NULL`, `expires_at TIMESTAMPTZ NOT NULL`
    - Spatial Index: `CREATE INDEX idx_user_locations_gist ON user_locations USING GIST (location);`
    - TTL Index: `idx_user_locations_expires_at`
12. **`location_sharing_preferences`**
    - `user_id UUID PK FK -> users(id) ON DELETE CASCADE`, `is_sharing_enabled BOOLEAN NOT NULL DEFAULT FALSE`, `default_radius_km INTEGER NOT NULL DEFAULT 10`, `precision_mode VARCHAR(32) NOT NULL DEFAULT 'APPROXIMATE'`, `ttl_minutes INTEGER NOT NULL DEFAULT 60`, `updated_at`

### Migration Phase E — Friendships & Connections (Module 6)
13. **`friend_requests`**
    - `id UUID PK`, `sender_id UUID FK -> users(id) ON DELETE CASCADE`, `receiver_id UUID FK -> users(id) ON DELETE CASCADE`, `status VARCHAR(24) NOT NULL` (`PENDING`, `ACCEPTED`, `REJECTED`, `CANCELLED`), `created_at`, `updated_at`
    - Constraints: `CHECK (sender_id <> receiver_id)`
    - Partial Unique Index: `UNIQUE(LEAST(sender_id, receiver_id), GREATEST(sender_id, receiver_id)) WHERE status = 'PENDING'` (prevents duplicate or simultaneous opposite pending requests)
14. **`friendships`**
    - `id UUID PK`, `user_low_id UUID FK -> users(id) ON DELETE CASCADE`, `user_high_id UUID FK -> users(id) ON DELETE CASCADE`, `created_at`
    - Constraints: `CHECK (user_low_id < user_high_id)`, `UNIQUE(user_low_id, user_high_id)` (guarantees symmetric, duplicate-free friendships)
    - Indexes: `idx_friendships_low`, `idx_friendships_high`
15. **`follows`** *(optional/future asymmetric follow support; deferred unless needed)*
    - `follower_id UUID`, `following_id UUID`, `created_at`, PK `(follower_id, following_id)`

### Migration Phase F — Social Feed (Module 7)
16. **`posts`**
    - `id UUID PK`, `author_id UUID FK -> users(id) ON DELETE CASCADE`, `content TEXT`, `visibility VARCHAR(24) NOT NULL DEFAULT 'FRIENDS'` (`FRIENDS`, `PUBLIC`), `is_deleted BOOLEAN NOT NULL DEFAULT FALSE`, `created_at`, `updated_at`
    - Indexes: `idx_posts_author_created (author_id, created_at DESC)`
17. **`post_media`**
    - `id UUID PK`, `post_id UUID FK -> posts(id) ON DELETE CASCADE`, `object_key VARCHAR(512) NOT NULL`, `media_type VARCHAR(24) NOT NULL`, `width INTEGER`, `height INTEGER`, `sort_order INTEGER NOT NULL DEFAULT 0`, `created_at`
18. **`comments`**
    - `id UUID PK`, `post_id UUID FK -> posts(id) ON DELETE CASCADE`, `author_id UUID FK -> users(id) ON DELETE CASCADE`, `body VARCHAR(1000) NOT NULL`, `is_deleted BOOLEAN NOT NULL DEFAULT FALSE`, `created_at`, `updated_at`
    - Index: `idx_comments_post_created (post_id, created_at ASC)`
19. **`post_reactions`**
    - `id UUID PK`, `post_id UUID FK -> posts(id) ON DELETE CASCADE`, `user_id UUID FK -> users(id) ON DELETE CASCADE`, `reaction_type VARCHAR(24) NOT NULL DEFAULT 'LIKE'`, `created_at`
    - Constraint: `UNIQUE(post_id, user_id)`

### Migration Phase G — Real-Time Messaging (Module 8)
20. **`conversations`**
    - `id UUID PK`, `type VARCHAR(24) NOT NULL DEFAULT 'DIRECT'`, `direct_pair_key VARCHAR(100) UNIQUE` (`min(u1,u2):max(u1,u2)` for 1-to-1 uniqueness), `last_message_at TIMESTAMPTZ`, `created_at`, `updated_at`
21. **`conversation_members`**
    - `conversation_id UUID FK -> conversations(id) ON DELETE CASCADE`, `user_id UUID FK -> users(id) ON DELETE CASCADE`, `last_read_at TIMESTAMPTZ`, `joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
    - Composite PK: `(conversation_id, user_id)`
    - Index: `idx_conv_members_user (user_id)`
22. **`messages`**
    - `id UUID PK`, `conversation_id UUID FK -> conversations(id) ON DELETE CASCADE`, `sender_id UUID FK -> users(id) ON DELETE CASCADE`, `body TEXT NOT NULL`, `status VARCHAR(24) NOT NULL DEFAULT 'SENT'` (`SENT`, `DELIVERED`, `READ`), `delivered_at TIMESTAMPTZ`, `read_at TIMESTAMPTZ`, `created_at`
    - Index: `idx_messages_conv_created (conversation_id, created_at DESC)`
23. **`message_attachments`** *(schema reserved for post-MVP image/file messaging)*
    - `id UUID PK`, `message_id UUID FK -> messages(id) ON DELETE CASCADE`, `object_key VARCHAR(512) NOT NULL`, `mime_type VARCHAR(100)`, `size_bytes BIGINT`, `created_at`

### Migration Phase H — Notifications (Module 9)
24. **`notifications`**
    - `id UUID PK`, `recipient_id UUID FK -> users(id) ON DELETE CASCADE`, `actor_id UUID FK -> users(id) ON DELETE SET NULL`, `type VARCHAR(48) NOT NULL`, `reference_type VARCHAR(32)`, `reference_id UUID`, `payload JSONB`, `is_read BOOLEAN NOT NULL DEFAULT FALSE`, `read_at TIMESTAMPTZ`, `created_at`
    - Index: `idx_notifications_recipient_unread (recipient_id, is_read, created_at DESC)`
25. **`notification_preferences`**
    - `user_id UUID PK FK -> users(id) ON DELETE CASCADE`, `friend_requests BOOLEAN NOT NULL DEFAULT TRUE`, `messages BOOLEAN NOT NULL DEFAULT TRUE`, `post_activity BOOLEAN NOT NULL DEFAULT TRUE`, `push_enabled BOOLEAN NOT NULL DEFAULT FALSE`, `updated_at`
26. **`device_tokens`** *(added when browser push notifications are implemented)*
    - `id UUID PK`, `user_id UUID FK -> users(id) ON DELETE CASCADE`, `platform VARCHAR(24) NOT NULL`, `subscription_endpoint TEXT UNIQUE NOT NULL`, `p256dh VARCHAR(255)`, `auth_secret VARCHAR(255)`, `created_at`

### Migration Phase I — Safety, Moderation & Administration (Module 10)
27. **`user_blocks`**
    - `blocker_id UUID FK -> users(id) ON DELETE CASCADE`, `blocked_id UUID FK -> users(id) ON DELETE CASCADE`, `created_at`
    - Composite PK: `(blocker_id, blocked_id)`, `CHECK (blocker_id <> blocked_id)`
    - Reverse Index: `idx_user_blocks_blocked (blocked_id)`
28. **`reports`**
    - `id UUID PK`, `reporter_id UUID FK -> users(id) ON DELETE CASCADE`, `target_type VARCHAR(24) NOT NULL` (`USER`, `POST`, `COMMENT`, `MESSAGE`), `target_id UUID NOT NULL`, `reason VARCHAR(64) NOT NULL`, `details VARCHAR(1000)`, `status VARCHAR(24) NOT NULL DEFAULT 'OPEN'` (`OPEN`, `UNDER_REVIEW`, `RESOLVED`, `DISMISSED`), `reviewed_by UUID FK -> users(id)`, `reviewed_at TIMESTAMPTZ`, `created_at`
29. **`moderation_actions`**
    - `id UUID PK`, `report_id UUID FK -> reports(id) ON DELETE SET NULL`, `target_user_id UUID FK -> users(id) ON DELETE CASCADE`, `admin_id UUID FK -> users(id) ON DELETE RESTRICT`, `action_type VARCHAR(32) NOT NULL` (`WARN`, `SUSPEND`, `BAN`, `RESTORE`, `REMOVE_CONTENT`), `reason VARCHAR(500) NOT NULL`, `expires_at TIMESTAMPTZ`, `created_at`
30. **`audit_logs`**
    - `id UUID PK`, `actor_id UUID`, `actor_role VARCHAR(32)`, `action VARCHAR(64) NOT NULL`, `entity_type VARCHAR(48)`, `entity_id UUID`, `metadata JSONB`, `ip_address INET`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
    - Append-only index: `idx_audit_logs_created (created_at DESC)`

