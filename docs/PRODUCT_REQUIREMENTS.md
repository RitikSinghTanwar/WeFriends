# Product Requirements Document (PRD) — Near Me Friends (We Friends)

> **Status:** Planning / Pre-Phase 0 (Repository is currently empty; no application code has been written yet.)
> **Initial Launch Market:** India (architected for future international expansion, localization, and multi-timezone support)
> **Target Audience (MVP):** Verified adults aged **18+** only

---

## 1. Product Vision & Naming

- **Brand / Workspace Name:** We Friends
- **Product Name:** Near Me Friends
- **Tagline:** *"Discover People. Build Connections. Find Your Community."*
- **Core Value Proposition:** A privacy-first, location-based social networking Progressive Web Application (PWA) that enables adults to discover nearby people with shared interests via an interactive map or profile cards, establish mutual friendships, share updates in a social feed, and chat in real time.

> [!NOTE]
> **Open Clarification:** Both **We Friends** (repository/brand name) and **Near Me Friends** (product title in UI mockups) appear in the specification. Confirm the canonical customer-facing brand vs. legal entity naming before finalizing public pages and PWA manifest metadata.

---

## 2. Platform & PWA Requirements

### 2.1 Supported Platforms
- Desktop browsers (Windows, macOS, Linux)
- Android mobile browsers (installable PWA)
- iPhone/iOS Safari & mobile browsers (subject to Apple iOS PWA push/storage/geolocation constraints)
- Tablet browsers

### 2.2 Core Platform Capabilities
- Mobile-first, responsive layout with desktop-adapted map & navigation shell (aligned with the lavender/violet visual design direction in the reference mockups).
- Installable PWA (`manifest.webmanifest` + Service Worker for offline-friendly app shell).
- Real-time messaging and in-app notifications via authenticated WebSockets.
- Browser Push Notifications only after the core in-app notification system is complete and supported by the client platform.

### 2.3 Explicit Location Limitation (PWA)
- A browser-based PWA **cannot** reliably track a user's location continuously when the browser is closed or suspended.
- Location updates occur **only while the application is active** and after explicit user opt-in.
- The UI must clearly communicate this limitation and never claim continuous background tracking in the PWA.
- The backend location ingestion API (`PUT /api/v1/location/me`) and preferences model must remain decoupled from the web client so future native Android/iOS apps can integrate explicit background location updates.

---

## 3. MVP Scope & Functional Modules

### Module 1: Authentication, Age Gate & Onboarding
- Registration collecting full name, email, password, date of birth (18+ validation enforced server-side), basic profile info, and explicit policy consents.
- Email verification, login, logout, refresh token rotation, forgot/reset password, session management, account deactivation, and account deletion.
- Security controls: BCrypt (or Argon2id) password hashing, HTTP-only Secure cookie-based token transport (with CSRF protection) or documented secure token strategy, rate limiting on auth/reset endpoints, brute-force protection, and no secrets/tokens in logs.

### Module 2: User Profile
- Fields: profile photo, cover image, display name/full name, short bio, age visibility preference, city/general area, interests, hobbies, languages, optional profession/education/social links, profile visibility settings, account creation date.
- Actions: view/edit profile, upload profile image (validated type/size to S3-compatible storage), add/remove interests, view mutual connections & shared interests.

### Module 3: Interests & Hobbies
- Curated categories (e.g., Technology, Programming, Gaming, Movies, Music, Sports, Travel, Photography, Fitness, Reading, Business, Startups, Food, Art) managed by admins.
- Multi-select user interests used as a matching/ranking factor in discovery and Explore views.

### Module 4: Nearby People Discovery (Core Feature)
- **Map View (MapLibre GL JS + OpenStreetMap-compatible tiles):**
  - User's approximate area indicator, privacy-safe nearby markers (custom avatar pins with name & age if permitted), marker clustering, zoom/pan controls, radius selector, nearby count, profile preview card/sheet on marker click, loading/error/empty states.
  - Floating `"Nearby: On/Off"` toggle, search bar (`Search people, interests...`), filter drawer, and summary widgets (`Nearby Friend`, `Shared Interests Nearby`).
- **Profile Card View:**
  - Cards displaying avatar, display name, permitted age, approximate distance (e.g., `~1.2 km away`), shared/top interests, short bio, connection status, `View Profile`, and `Connect` action.
- **Filters:** Distance radius, interests, language, age range, optional voluntary availability.
- **Non-negotiable Privacy Controls:**
  - Never expose exact GPS coordinates or precise home/workplace locations.
  - Display approximate distances and privacy-safe/jittered/grid-snapped map positions.
  - Exclude blocked users, private/hidden profiles, users with sharing disabled, and expired location records.
  - Rate limit and anti-triangulation/anti-enumeration protections on discovery queries.

### Module 5: Friends & Connections
- Send, accept, reject, and cancel friend requests; remove friends; view incoming requests, sent requests, friends list, and mutual friends.
- Enforce uniqueness (no duplicate pending requests) and block checks (blocked users cannot send/accept requests).

### Module 6: Social Feed & Content
- Text and image posts (video deferred to post-MVP).
- Create, edit (own), delete (own), like/react, comment, delete own comment, report post, cursor/page pagination.
- Visibility strictly enforced on the backend based on friendship/privacy rules.

### Module 7: Real-Time Private Messaging
- 1-to-1 conversations, conversation list, real-time send/receive via Spring WebSocket (STOMP/WebSocket), timestamps, delivered/read states, typing indicators, privacy-gated online status, unread counts, history pagination, block/report actions inside chat.
- Every WebSocket handshake, topic subscription, and message send must enforce server-side authentication and conversation membership authorization.

### Module 8: Notifications
- In-app notifications for friend requests, acceptances, new messages, comments, and likes.
- Unread badge count, mark single/all as read, notification preferences.

### Module 9: Privacy, Safety & Legal Readiness (India Launch)
- Block/unblock user, report user/post/message, location sharing controls, profile visibility, messaging permissions, consent audit trail, account deactivation & deletion.
- Designed with awareness of India's **Digital Personal Data Protection Act, 2023 (DPDPA)**, **DPDP Rules, 2025**, and **IT Act** intermediary obligations (grievance/reporting workflows, purpose limitation, consent records, retention & erasure policies). Formal legal review is required before public launch.

### Module 10: Admin & Moderation Dashboard
- Strictly role-protected (`/admin`, `/api/v1/admin/**`).
- User search/management, report queue (accounts, posts, messages where operationally/legally appropriate), suspend/ban/restore actions, interest catalog management, moderation stats, system health, and immutable administrative audit logs.

---

## 4. UI/UX & Navigation Structure

Based on the approved specification and reference mockups:
- **Public Routes:** `/`, `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, `/privacy`, `/terms`
- **Authenticated Primary Navigation (5-item mobile bottom pill / desktop navigation):**
  1. **Discover** (`/discover` — Interactive Map + Nearby Cards + Filters + `Nearby: On/Off`)
  2. **Feed** (`/feed` — Social posts, likes, comments) & **Explore** (`/explore` — Interest-based discovery/communities)
  3. **Chats** (`/chats` — Conversation list & real-time 1:1 messaging)
  4. **Friends** (`/friends` — Friends list, incoming/sent requests, mutuals)
  5. **Profile** (`/profile` — Own profile, interests, posts, and **Settings** `/settings`)
- **Additional Authenticated Routes:** `/notifications`, `/users/[id]`, `/admin/**`

---

## 5. Out of Scope for Initial MVP

- Continuous native background location tracking (requires future native Android/iOS apps)
- Minors (<18) and parental-consent workflows
- Group chats, voice/video calls, public local events, business profiles
- Kafka, Kubernetes, Elasticsearch, microservices split, or paid SaaS dependencies without approval
- AI matching/moderation assistants and monetization/subscriptions

---

## 6. MVP Success Criteria

An adult user (18+) can end-to-end: register with age verification → verify email → log in securely → set up profile & interests → grant explicit foreground location consent → toggle discovery on/off → discover nearby users on map & profile cards without exposing exact coordinates → connect via friend requests → post/like/comment in feed → chat in real time with authorized friends → receive notifications → block/report users → manage privacy & delete their account.

