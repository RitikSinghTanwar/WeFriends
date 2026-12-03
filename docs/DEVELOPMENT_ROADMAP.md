# Development Roadmap — Near Me Friends (We Friends)

> **Current State:** Pre-Phase 0 (Documentation initialized; workspace contains no application code yet.)
> **Execution Rule:** Build strictly one phase/feature at a time, verify tests and endpoints before advancing, and never mark an item complete without observed passing checks.

---

## Current Environment & Prerequisite Audit

| Requirement | Expected | Observed State | Action Required |
|---|---|---|---|
| Git | Installed & initialized | `git version 2.46.0.windows.1` (`.git` initialized) | Done |
| Node.js & npm | LTS Node + npm | `node v20.15.0`, `npm 10.7.0` | Ready (`npm` warns Node `20.19+`/`22+` recommended for ESLint 10) |
| Java JDK | Java 25 | `OpenJDK 25.0.5.1+2` (Eclipse Temurin) installed & verified | Done |
| Maven | Maven / `./mvnw` | Maven Wrapper (`backend/mvnw.cmd`) generated & verified | Done |
| Docker Desktop | Docker + Compose | **Missing** (`docker` & `wsl` not installed on this machine) | User action: install WSL2 + Docker Desktop (requires admin/reboot) |

---

## Phase Breakdown & Checklists

### Phase 0 — Project Foundation (In Progress — Awaiting Docker Desktop for Live DB Check)
- [x] Install and verify Java 25 and Maven Wrapper (`backend/mvnw.cmd`)
- [ ] Install and verify Docker Desktop + WSL2
- [x] Initialize Git repository, `.gitignore`, `.env.example`, and `README.md`
- [x] Create `docker-compose.yml` (PostgreSQL 17 + PostGIS, MinIO local S3-compatible storage)
- [x] Scaffold `backend/` (Java 25, Spring Boot 4.0.10, Web MVC, Security, JPA, Flyway, Actuator, OpenAPI, Testcontainers)
- [x] Create `V1__enable_extensions.sql` Flyway migration (`postgis`)
- [x] Scaffold `frontend/` (Next.js 16.5.0, TypeScript, Tailwind CSS 4, Lucide, TanStack Query, Zustand, Zod)
- [x] Configure CORS, health check (`/actuator/health` & `/api/v1/health`), and pass `HealthControllerTest` + frontend lint/typecheck/build
- [ ] Start `docker compose up -d`, run `NearMeFriendsApiApplicationTests` (Testcontainers PostGIS + Flyway `V1`), and verify live frontend ↔ backend round-trip
- **Exit Gate:** Backend boots against PostGIS container, Flyway `V1` succeeds, frontend starts and displays live backend health status, unit/smoke test passes.

### Phase 1 — UI Foundation & Design System (Completed & Verified)
- [x] Define lavender/violet design tokens, typography, spacing, and mobile-first responsive shell
- [x] Build public landing page, login/register screens (UI shell with React Hook Form + Zod 18+ validation), forgot-password, verify-email, privacy & terms placeholders
- [x] Build authenticated 5-tab navigation shell (`Discover`, `Feed`, `Chats`, `Friends`, `Profile`) + side drawer (`Explore`, `Notifications`, `Settings`) matching desktop & mobile mockups
- [x] Build reusable `ProfileCard`, `/discover` map & card preview layout, loading skeletons, empty states, error state, modal, and toast notifications (explicitly labeled as Phase 1 UI preview / mock data until backend phases land)
- **Exit Gate:** Typecheck, lint, and production `next build` passed (`16` routes). *(Playwright responsive layout tests will be added when E2E harness is configured.)*

### Phase 2 — Authentication, Age Verification (18+) & Sessions (Code & Unit/Security Tests Complete — Awaiting Live PostgreSQL/Docker Run)
- [x] Flyway migration `V2__auth_schema.sql` for `users`, `user_roles`, `refresh_tokens`, `email_verifications`, `password_reset_tokens`, `consents`
- [x] Implement `/api/v1/auth/*` (register with server-side 18+ age gate, verify email, login, refresh rotation with reuse detection, logout, forgot/reset password, `/me`, deactivate, delete)
- [x] Configure `HttpOnly` cookies (`nmf_access`, `nmf_refresh`), `CookieCsrfTokenRepository`, `BCryptPasswordEncoder(12)`, SHA-256 token hashing, and `RateLimitService`
- [x] Connect frontend auth forms (React Hook Form + Zod), CSRF-aware `apiFetch`, `useCurrentUser`, and account lifecycle actions in `/settings`
- [x] JUnit + Mockito + MockMvc security tests (`AuthServiceTest`, `AuthControllerTest`, `HealthControllerTest` — `19/19` passing)
- [ ] Run Testcontainers / live PostgreSQL Flyway `V1` + `V2` integration tests once Docker Desktop or local PostGIS database is provisioned

### Phase 3 — User Profiles, Interests & Media Storage (Code & Unit/Security Tests Complete — Awaiting Live PostgreSQL/MinIO Run)
- [x] Flyway migration `V3__profiles_and_interests.sql` for `user_profiles`, `privacy_settings`, `interests`, `user_interests` + seeded 16 initial interest categories
- [x] Implement `MediaStorageService` (`LocalMediaStorageService` + `/api/v1/media/{key}`) with magic-byte PNG/JPEG validation, `ImageIO` re-encoding to strip EXIF/GPS metadata, and path-traversal guards (MinIO/S3 adapter swaps behind `MediaStorageService`)
- [x] Implement `/api/v1/users/me*`, `/api/v1/users/{userId}`, `/api/v1/interests` with server-side `ProfileVisibility`, `showAge`, block/friend policy hooks, and shared-interest calculation
- [x] Build Profile, Edit Profile modal, Photo Upload, Interest Picker, Explore live catalog, Privacy Settings UI, and `/users/[id]` public profile view
- [x] Backend unit & MockMvc tests (`LocalMediaStorageServiceTest`, `ProfileServiceTest`, `ProfileControllerTest` — `34/34` total backend tests passing)
- [ ] Run Testcontainers / live PostgreSQL Flyway `V1`–`V3` integration tests and MinIO S3 adapter wiring once Docker Desktop or local PostGIS database is provisioned

### Phase 4 — Location Infrastructure (Privacy-First PostGIS) (Code & Unit/Security Tests Complete — Awaiting Live PostgreSQL/Docker Run)
- [x] Flyway migration `V4__location_schema.sql` for `user_locations` (`GEOGRAPHY(POINT, 4326)` + `GIST` index) and `location_sharing_preferences`
- [x] Implement `PUT /api/v1/location/me`, `DELETE /api/v1/location/me`, `PUT /api/v1/location/preferences`
- [x] Implement query-time location expiration and explicit browser Geolocation hook (`useForegroundLocation`, foreground only, transparent PWA disclaimer)
- [ ] Run PostGIS spatial query Testcontainers tests once Docker Desktop or local PostGIS database is provisioned

### Phase 5 — Nearby Discovery (Map & Profile Cards) (Code & Unit/Security Tests Complete — Awaiting Live PostgreSQL/Docker & E2E Run)
- [x] Implement `GET /api/v1/discovery/nearby`, `/nearby/map`, `/filters` with grid-snapped/jittered map pins, rounded distances, rate limiting, and anti-enumeration bounds
- [x] Integrate MapLibre GL JS + OpenStreetMap-compatible tiles (`NearbyMap`) with attribution, search, and filters
- [x] Connect Discovery Map View, Profile Card View, and Explore-by-Interest view (`LocationServiceTest`, `LocationPrivacyHelperTest`, `DiscoveryServiceTest`, `LocationAndDiscoveryControllerTest`)
- [ ] Run live PostGIS spatial accuracy integration tests and Playwright discovery E2E tests once Docker/E2E harness is provisioned

### Phase 6 — Friends & Connections (Code & Unit/Security Tests Complete — Awaiting Live PostgreSQL/Docker Run)
- [x] Flyway migration `V5__friendship_schema.sql` for `friend_requests`, `friendships`
- [x] Implement `/api/v1/friend-requests*` and `/api/v1/friends*` (including mutual friends and `/friends/status/{targetUserId}`)
- [x] Enforce duplicate prevention, state transitions, privacy/block checks, and build Friends UI (`/friends`, `/discover` connect flow, `/users/[id]` relationship actions & mutuals)
- [x] Backend unit & MockMvc tests (`FriendshipServiceTest`, `FriendshipControllerTest` — `53/53` non-Docker backend tests passing) + frontend typecheck, lint, and production build
- [ ] Run Testcontainers / live PostgreSQL Flyway `V1`–`V6` integration tests once Docker Desktop or local PostGIS database is provisioned

### Phase 7 — Social Feed, Posts, Comments & Reactions (Code & Unit/Security Tests Complete — Awaiting Live PostgreSQL/Docker Run)
- [x] Flyway migration `V6__social_feed_schema.sql` for `posts`, `post_media`, `comments`, `post_reactions`
- [x] Implement `/api/v1/posts*` (`post`, `comment`, `reaction`, `feed` modules), `/api/v1/posts/media` EXIF-stripped image upload, `/api/v1/users/{userId}/posts`, and backend visibility/friendship/block enforcement
- [x] Build Social Feed UI (`/feed`, `PostCard`, image uploads, comments, likes, edit/delete, reporting hook, and user profile posts)
- [x] Backend authorization & MockMvc tests (`PostAndFeedServiceTest`, `CommentAndReactionServiceTest`, `SocialFeedControllerTest` — `64/64` non-Docker backend tests passing) + frontend typecheck, lint, and production build
- [ ] Run Testcontainers / live PostgreSQL Flyway `V1`–`V6` integration tests once Docker Desktop or local PostGIS database is provisioned

### Phase 8 — Real-Time Messaging (Code & Unit/WebSocket Security Tests Complete — Awaiting Live PostgreSQL/Docker Run)
- [x] Flyway migration `V7__chat_schema.sql` for `conversations`, `conversation_members`, `messages`
- [x] Implement `/api/v1/conversations*` (1-to-1 start/list, paginated messages, unread counts, delivery/read receipts), `WebSocketConfig` (`/ws`), `WebSocketPresenceService`, and `ChatWebSocketController` STOMP handlers
- [x] Enforce subscription & send membership authorization on backend (`WebSocketAuthChannelInterceptor` + `ChatMembershipChecker`) and build Chats UI (`/chats`, `@stomp/stompjs` live hook, typing indicators, delivery/read receipts, unread badge in `AppShell`, and `Message` buttons on Friends & Profile)
- [x] Backend unit, MockMvc & WebSocket authorization tests (`WebSocketAuthChannelInterceptorTest`, `ChatServiceTest`, `ChatControllerTest` — `71/71` non-Docker backend tests passing) + frontend typecheck, lint, and production build
- [ ] Run Testcontainers / live PostgreSQL Flyway `V1`–`V7` integration tests once Docker Desktop or local PostGIS database is provisioned

### Phase 9 — Notifications & PWA Polish (Code & Unit/Security Tests Complete — Awaiting Live PostgreSQL/Docker Run)
- [x] Flyway migration `V8__notifications_schema.sql` for `notifications`, `notification_preferences`
- [x] Implement event-driven in-app notifications (`/api/v1/notifications*`), `NotificationEventListener` for all `SocialEvents`, preference filtering, and real-time STOMP delivery (`/user/queue/notifications`)
- [x] Build Notifications UI (`/notifications`), notification preferences in `/settings`, live unread bell badge (`AppShell`), and PWA polish (`manifest.webmanifest`, `icon-192.png`, `icon-512.png`, `sw.js`)
- [x] Backend unit & MockMvc tests (`NotificationServiceTest`, `NotificationControllerTest` — `76/76` non-Docker backend tests passing) + frontend typecheck, lint, and production build
- [ ] Run Testcontainers / live PostgreSQL Flyway `V1`–`V8` integration tests and browser Lighthouse PWA installability check once Docker/live environment is running

### Phase 10 — Safety, Moderation & Admin Dashboard (Code & RBAC/Safety Tests Complete — Awaiting Live PostgreSQL/Docker Run)
- [x] Flyway migration `V9__safety_moderation_admin.sql` for `user_blocks`, `reports`, `moderation_actions`, `audit_logs`
- [x] Implement blocking (`SafetyController`, `SafetyBlockLookup`, `DiscoveryRepository` SQL filter, `FriendshipBlockListener`), reporting, account status moderation + token revocation (`AuthModerationListener`, `PostModerationListener`, `CommentModerationListener`), and RBAC-protected `/api/v1/admin/**` workflows
- [x] Build safety UI (`ReportModal`, block/report on profile/feed/chat, Blocked Users in `/settings`) and protected Admin Dashboard (`/admin`: stats, report triage, user search & suspend/ban/restore, interest catalog management, audit logs)
- [x] Backend RBAC & safety tests (`SafetyServiceTest`, `AdminAndModerationServiceTest`, `AdminAndSafetyControllerTest` — `83/83` non-Docker backend tests passing) + frontend typecheck, lint, and production build
- [ ] Run Testcontainers / live PostgreSQL Flyway `V1`–`V9` integration tests once Docker Desktop or local PostGIS database is provisioned

### Phase 11 — Quality, Security & Pre-Launch Readiness (Harness, Observability & Docs Complete — Awaiting Docker/E2E & Legal Sign-Off)
- [x] Configure GitHub Actions CI (`.github/workflows/ci.yml`), Vitest unit suite (`5/5` passing), Playwright E2E smoke suite (`frontend/e2e/smoke.spec.ts`), and `85/85` non-Docker backend unit/security/RBAC tests
- [x] Implement `CorrelationIdFilter` (`X-Request-Id` / SLF4J `MDC`), `application-prod.yml` structured logging, HTTP security headers (`SecurityConfig`), and PostgreSQL backup/restore scripts (`infrastructure/scripts/`)
- [x] Author `docs/SECURITY.md`, `docs/API_DOCUMENTATION.md`, `docs/DEPLOYMENT.md`, and `docs/COMPLIANCE_INDIA_LAUNCH.md`
- [ ] Execute full Testcontainers PostGIS integration suite, Playwright Chromium E2E run, `npm audit`/OWASP check, and Lighthouse mobile/PWA audit in a Docker + browser environment
- [ ] Complete formal legal & privacy counsel sign-off for India launch (DPDPA 2023 / DPDP Rules 2025 / IT Act / Grievance Officer publication)

