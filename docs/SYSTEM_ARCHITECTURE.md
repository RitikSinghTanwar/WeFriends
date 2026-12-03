# System Architecture — Near Me Friends (We Friends)

> **Status:** Target Architecture Specification (Repository currently empty; modules below will be scaffolded incrementally phase by phase.)

---

## 1. Architectural Style: Modular Monolith

Near Me Friends adopts a **Modular Monolith** architecture for the MVP:
- **Single deployable Spring Boot 4.0.10 (Java 25) backend** divided into cohesive, domain-bounded packages with strict internal boundaries.
- **Single Next.js (App Router, React, TypeScript) PWA frontend** communicating over HTTPS REST (`/api/v1/**`) and authenticated WebSockets (`/ws`).
- **PostgreSQL 17 + PostGIS** as the single relational and geospatial source of truth, versioned via **Flyway**.
- **S3-compatible object storage** (local MinIO or filesystem-backed S3 adapter in dev; managed S3-compatible storage in production) for media uploads — never storing large binaries in PostgreSQL.
- **Redis** deferred until a verified scaling/coordination requirement exists (e.g., distributed rate limiting, WebSocket broker scaling, or hot discovery cache).

This avoids premature microservices overhead while preserving clean module seams for future extraction if load demands it.

---

## 2. High-Level System Diagram

```
+-------------------------------------------------------------------+
|                   Client Browsers / Installed PWA                 |
|  Next.js + React + TypeScript + Tailwind + shadcn/ui + Zustand    |
|  TanStack Query | MapLibre GL JS (OSM tiles) | WebSocket Client   |
+------------------------------+------------------------------------+
                               | HTTPS (REST /api/v1) & WSS (/ws)
                               v
+-------------------------------------------------------------------+
|             Spring Boot 4.0.10 Modular Monolith (Java 25)         |
|  Spring Security | Validation | Web MVC | Spring WebSocket/STOMP  |
|                                                                   |
|  Modules:                                                         |
|   auth · user · profile · interest · location · discovery         |
|   friendship · feed · post · comment · reaction · chat            |
|   notification · safety · moderation · admin · audit              |
+------------------+-----------------------------+------------------+
                   | JDBC / Hibernate Spatial    | S3 SDK / Local
                   v                             v
+----------------------------------+   +----------------------------+
|   PostgreSQL 17 + PostGIS        |   | S3-Compatible Storage      |
|   GEOGRAPHY(POINT, 4326) + GIST  |   | (Avatars, Post Media)      |
|   Flyway Schema Migrations       |   +----------------------------+
+----------------------------------+
```

---

## 3. Target Repository Layout (Monorepo)

```text
WeFriends/
├── frontend/                  # Next.js PWA (App Router, TypeScript, Tailwind, shadcn/ui)
│   ├── public/                # PWA icons, manifest, service worker
│   └── src/
│       ├── app/               # Public, authenticated, and admin routes
│       ├── components/        # Reusable UI primitives & design system components
│       ├── features/          # Feature-sliced UI logic (discovery, chat, feed, etc.)
│       ├── hooks/             # Custom React hooks (geolocation, websocket, auth)
│       ├── lib/               # API client, query client, validators, utils
│       ├── services/          # Typed REST/WS service wrappers
│       ├── store/             # Zustand client UI state
│       ├── types/             # Shared TypeScript contracts
│       └── styles/            # Global CSS & design tokens
├── backend/                   # Java 25 + Spring Boot 4.0.10 + Maven
│   ├── src/main/java/com/nearmefriends/api/
│   │   ├── config/            # Security, CORS, OpenAPI, WebSocket, Storage config
│   │   ├── common/            # Base entities, ApiResponse/ProblemDetail, exceptions, pagination
│   │   ├── security/          # JWT/Cookie auth filters, rate limiting, UserPrincipal
│   │   ├── auth/              # Registration, login, verification, password reset, refresh
│   │   ├── user/              # Core user account, roles, lifecycle (deactivate/delete)
│   │   ├── profile/           # Public/private profile projections, photos, visibility
│   │   ├── interest/          # Interest catalog & user interest associations
│   │   ├── location/          # Foreground location updates, expiry, sharing preferences
│   │   ├── discovery/         # PostGIS nearby search, privacy-safe projection, filters
│   │   ├── friendship/        # Friend requests, friendships, mutuals
│   │   ├── feed/              # Personalized feed assembly & visibility filtering
│   │   ├── post/              # Posts & post media
│   │   ├── comment/           # Post comments
│   │   ├── reaction/          # Likes / reactions
│   │   ├── chat/              # Conversations, messages, WebSocket STOMP handlers
│   │   ├── notification/      # In-app notifications & preferences
│   │   ├── safety/            # Blocks, reports, privacy settings, consents
│   │   ├── moderation/        # Report triage & moderation actions
│   │   └── admin/             # Admin endpoints, stats, audit log queries
│   └── src/main/resources/
│       ├── db/migration/      # Incremental Flyway SQL scripts (V1__..., V2__...)
│       └── application*.yml
├── infrastructure/
│   ├── docker/                # Dockerfiles, local Postgres/PostGIS init, MinIO setup
│   └── scripts/               # Local dev/bootstrap scripts
├── docs/                      # Architecture, PRD, DB schema, API, Security, Roadmap
├── .github/workflows/         # CI pipelines (Maven test, Next.js lint/build, Playwright)
└── docker-compose.yml         # Local Postgres+PostGIS, MinIO (S3), optional Redis
```

> Modules and directories will be created **incrementally per phase**—no empty placeholder classes upfront.

---

## 4. Backend Module Boundaries & Rules

1. **DTO Isolation:** Controllers never accept or return JPA `@Entity` objects. Every module exposes request/response Java `record` DTOs validated with Jakarta Bean Validation.
2. **Cross-Module Communication:** Modules interact through public service interfaces or Spring Application Events (e.g., `FriendRequestAcceptedEvent` triggering `notification` creation) rather than cross-module repository imports.
3. **Centralized Error Handling:** `@RestControllerAdvice` returns consistent RFC 7807 `ProblemDetail` (or standardized JSON error envelope) without leaking stack traces or sensitive fields.
4. **Database Access:** PostgreSQL + PostGIS via Spring Data JPA + Hibernate Spatial (or native spatial queries with named parameters for `ST_DWithin` / `ST_Distance`). Pagination enforced on all list endpoints; N+1 queries prevented via fetch joins / entity graphs / projection queries.

---

## 5. Privacy-Safe Location & Discovery Architecture

Because nearby discovery is the core feature—and the highest privacy risk—location handling follows strict architectural invariants:

1. **Explicit Foreground Consent Only (PWA):**
   - Browser Geolocation API is invoked only after user action/opt-in and never runs covertly.
   - Records carry `updated_at` and `expires_at` (TTL, e.g., 30–60 minutes by default when active, cleared immediately on toggle off or `DELETE /api/v1/location/me`).
2. **No Exact Coordinate Leakage:**
   - Exact coordinates are stored only in `user_locations.location` (`GEOGRAPHY(POINT, 4326)`) and **never serialized** in any API response to other users.
   - Discovery responses return:
     - **Coarsened/rounded distance** (e.g., rounded to nearest 100m–500m, or `"< 500 m"` minimum threshold to prevent triangulation).
     - **Privacy-safe map pin coordinates:** Snapped to a coarse spatial grid or deterministically/session-jittered within a privacy radius (e.g., 250m–500m) so pins cluster naturally on the map without revealing a user's street address or allowing multi-query trilateration.
3. **Hard Backend Filtering:**
   - Every PostGIS `ST_DWithin` query unconditionally excludes:
     - Self (`user_id != currentUserId`)
     - Expired locations (`expires_at > NOW()`)
     - Disabled/paused sharing (`is_sharing_enabled = true`)
     - Blocked relationships in **either direction** (`user_blocks`)
     - Suspended/banned/deleted/unverified accounts
     - Profiles whose `profile_visibility` disallows discovery
4. **Anti-Enumeration & Rate Limiting:**
   - Rate-limit `GET /api/v1/discovery/nearby` and `GET /api/v1/discovery/nearby/map`.
   - Cap maximum radius and maximum results per page.

---

## 6. Authentication, Session & WebSocket Security

- **Password Storage:** `BCryptPasswordEncoder` (strength >= 12) or Argon2id.
- **Session / Token Strategy:**
  - Short-lived JWT Access Token + Rotating Refresh Token delivered via **`HttpOnly`, `Secure`, `SameSite=Lax` (or `Strict`) cookies** so tokens are never exposed to `localStorage` (XSS protection).
  - CSRF protection enabled via Spring Security `CookieCsrfTokenRepository` for cookie-authenticated state-changing endpoints.
- **WebSocket Authorization (`/ws`):**
  - STOMP over WebSocket authenticated during the HTTP upgrade handshake via the `HttpOnly` auth cookie.
  - Channel interceptor enforces topic-level authorization on `SUBSCRIBE` and `SEND` frames: only verified members of `conversation_id` may subscribe to or publish into that conversation.

---

## 7. Maps & Tile Provider Strategy

- **Frontend Map Engine:** MapLibre GL JS (open-source, BSD-3-Clause, no vendor lock-in).
- **Tile & Geocoding Strategy:**
  - **Local Development:** OpenFreeMap / OpenStreetMap-compatible vector or raster style (respecting OSM tile usage policy and attribution `© OpenStreetMap contributors`).
  - **Important Constraint:** Public `tile.openstreetmap.org` servers prohibit heavy/commercial app usage and bulk scraping.
  - **Production Options:** Self-hosted Protomaps / Martin vector tiles on S3/CDN, or MapTiler / Stadia Maps commercial tier once approved for production traffic. Documented attribution is mandatory in the map footer.

---

## 8. Media & Object Storage Architecture

- **Dev:** Local MinIO container in `docker-compose.yml` (S3-compatible API on port 9000) so dev matches production S3 behavior without paid cloud costs.
- **Upload Security:**
  - Strict allowlist on MIME type & magic bytes (`image/jpeg`, `image/png`, `image/webp`).
  - Max file size limits (e.g., 5 MB profile photos, 10 MB post images).
  - Re-encode/strip EXIF metadata (especially GPS EXIF tags embedded in smartphone photos!) before serving.
  - Store only object keys/URLs in PostgreSQL.

---

## 9. Observability & Testing Architecture

- **Health & Metrics:** Spring Boot Actuator (`/actuator/health`, restricted sensitive endpoints).
- **Structured Logging:** JSON/structured logs with correlation IDs; strict redaction of passwords, tokens, emails (where sensitive), and GPS coordinates.
- **Testing Stack:**
  - Backend: JUnit 5, Mockito, Spring Boot Test + **Testcontainers** (PostgreSQL + PostGIS) for real spatial query & Flyway verification.
  - Frontend: Vitest/React Testing Library for critical hooks/forms + **Playwright** for end-to-end flows and responsive PWA verification.

