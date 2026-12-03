# Security Architecture & Controls — Near Me Friends (We Friends)

---

## 1. Authentication & Session Security
- **Password Hashing:** `BCryptPasswordEncoder` with cost factor `12` (`SecurityConfig`).
- **Age Gate (18+):** Enforced both in frontend Zod validation (`registerSchema`) and server-side in `AuthService.register`, rejecting minors (`< 18`) and capturing explicit `consents` rows (`TERMS`, `PRIVACY`, `AGE_18_PLUS`).
- **Cookie-Based JWT + Rotating Refresh Tokens:**
  - Access (`nmf_access`, 15 min) and refresh (`nmf_refresh`, 7 days) tokens are transported in `HttpOnly`, `SameSite=Lax` cookies (`Secure=true` in `prod` profile). Tokens are never stored in `localStorage`.
  - Refresh tokens are persisted only as SHA-256 hashes (`TokenHashService`) with token-family reuse detection; reuse revokes the entire family.
- **CSRF Protection:** `CookieCsrfTokenRepository.withHttpOnlyFalse()` + `X-XSRF-TOKEN` header validation on all state-changing endpoints (`POST`, `PUT`, `PATCH`, `DELETE`).
- **Rate Limiting:** `RateLimitService` guards authentication, password reset, and nearby discovery endpoints against brute-force and enumeration abuse.

---

## 2. Location Privacy Invariants
- **Foreground Opt-In Only:** PWA Geolocation is requested only after explicit user action (`useForegroundLocation`). Background tracking is never attempted or claimed.
- **Zero Exact Coordinate Leakage:** Exact `GEOGRAPHY(POINT, 4326)` values in `user_locations` are never serialized to other users.
  - `LocationPrivacyHelper` enforces a **500 m minimum floor** and **100 m rounding** on distance labels (`"Within ~500 m"`, `"~1.2 km away"`).
  - Map marker coordinates are deterministically jittered/snapped (`privacySafePoint`) within an hourly rotation bucket to prevent home/workplace triangulation.
- **Mandatory Backend Filtering:** PostGIS `ST_DWithin` queries and `DiscoveryService` exclude self, expired TTLs (`expires_at > NOW()`), disabled sharing, `PRIVATE` / `FRIENDS_ONLY` (for non-friends) profiles, inactive/suspended/banned users, and bi-directionally blocked users (`user_blocks`).

---

## 3. WebSocket (`/ws`) & Authorization Controls
- **Handshake Authentication:** `/ws` requires an authenticated HTTP upgrade via `JwtAuthenticationFilter` (`nmf_access` cookie) and restricts origins to `app.cors.allowed-origins`.
- **Frame-Level Authorization:** `WebSocketAuthChannelInterceptor` enforces authentication on `CONNECT` and verifies `ConversationMembershipChecker.isMember(userId, conversationId)` on every `SUBSCRIBE` (`/topic/conversations/{id}`) and `SEND` (`/app/conversations/{id}/*`) frame.
- **RBAC:** `/api/v1/admin/**` is restricted to `ROLE_ADMIN` and `ROLE_MODERATOR` at both `SecurityConfig` URL rules and `@PreAuthorize` on `AdminController`. Standard `ROLE_USER` tokens receive `403 Forbidden`.

---

## 4. Media Upload & HTTP Security
- **Image Sanitization:** `LocalMediaStorageService` validates PNG/JPEG magic bytes, enforces size and dimension bounds (`<= 6000x6000`), and re-encodes via `ImageIO` into a fresh `BufferedImage`—stripping all EXIF/GPS metadata.
- **Path Traversal Prevention:** Media keys are strictly matched against `^[a-zA-Z0-9._-]+$` and normalized inside `rootDir`. Post media keys must additionally begin with `post-{authorId}-`.
- **Security Headers & Observability:**
  - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`.
  - `CorrelationIdFilter` propagates sanitized `X-Request-Id` into SLF4J `MDC` (`correlationId`) while `application-prod.yml` disables error stacktraces and restricts `/actuator/health` details.
