# API Documentation — Near Me Friends (We Friends)

> **Base URL (Local):** `http://localhost:8080`
> **OpenAPI / Swagger UI (Dev):** `/swagger-ui.html` (`/v3/api-docs`)
> **Error Envelope:** RFC 7807 `ProblemDetail` (`GlobalExceptionHandler`)

---

## Authentication & CSRF
Cookie-authenticated mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`) require an `X-XSRF-TOKEN` header obtained via `GET /api/v1/auth/csrf`.

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/v1/health` | Public | Application health check |
| `GET` | `/api/v1/auth/csrf` | Public | Issue `XSRF-TOKEN` cookie |
| `POST` | `/api/v1/auth/register` | Public | Register 18+ adult account & capture consents |
| `POST` | `/api/v1/auth/verify-email` | Public | Verify email token |
| `POST` | `/api/v1/auth/login` | Public | Authenticate & set `HttpOnly` auth cookies |
| `POST` | `/api/v1/auth/refresh` | Cookie | Rotate refresh token & reissue access cookie |
| `POST` | `/api/v1/auth/logout` | Cookie | Revoke current refresh family & clear cookies |
| `POST` | `/api/v1/auth/forgot-password` | Public | Issue password reset token |
| `POST` | `/api/v1/auth/reset-password` | Public | Consume reset token & revoke sessions |
| `GET` | `/api/v1/auth/me` | Auth | Current authenticated user summary & roles |
| `POST` | `/api/v1/auth/deactivate` | Auth | Deactivate own account (password confirmed) |
| `DELETE` | `/api/v1/auth/account` | Auth | Anonymize & delete own account |

---

## Profiles, Interests & Media
| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/v1/interests` | Public | List active interest categories |
| `GET` | `/api/v1/users/me/interests` | Auth | Get current user's interests |
| `PUT` | `/api/v1/users/me/interests` | Auth | Replace current user's interests |
| `GET` | `/api/v1/users/me` | Auth | Get own profile + privacy settings |
| `PUT` | `/api/v1/users/me/profile` | Auth | Update own profile fields |
| `PUT` | `/api/v1/users/me/privacy` | Auth | Update visibility, friend-request, message & online policies |
| `POST` | `/api/v1/users/me/profile-photo` | Auth | Upload PNG/JPEG avatar (EXIF stripped) |
| `GET` | `/api/v1/users/{userId}` | Auth | View public/friend-gated profile |
| `GET` | `/api/v1/media/{objectKey}` | Public | Serve sanitized media asset |

---

## Location & Nearby Discovery
| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/v1/location/preferences` | Auth | Fetch sharing toggle, radius, TTL, active status |
| `PUT` | `/api/v1/location/preferences` | Auth | Update sharing preferences (clears location when disabled) |
| `PUT` | `/api/v1/location/me` | Auth | Update foreground location (`GEOGRAPHY(POINT, 4326)`) |
| `DELETE` | `/api/v1/location/me` | Auth | Immediately clear stored location |
| `GET` | `/api/v1/discovery/nearby` | Auth | Paginated nearby profile cards (coarsened distances) |
| `GET` | `/api/v1/discovery/nearby/map` | Auth | Privacy-jittered map markers + total count |
| `GET` | `/api/v1/discovery/filters` | Auth | Discovery radius min/max/default metadata |

---

## Friends & Connections
| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/v1/friends` | Auth | List active friends |
| `DELETE` | `/api/v1/friends/{friendUserId}` | Auth | Remove friend |
| `GET` | `/api/v1/friends/mutual/{targetUserId}` | Auth | List mutual friends (privacy-checked) |
| `GET` | `/api/v1/friends/status/{targetUserId}` | Auth | Relationship status (`SELF`, `FRIENDS`, `REQUEST_SENT`, `REQUEST_RECEIVED`, `NONE`) |
| `POST` | `/api/v1/friend-requests` | Auth | Send friend request |
| `GET` | `/api/v1/friend-requests/received` | Auth | List pending incoming requests |
| `GET` | `/api/v1/friend-requests/sent` | Auth | List pending outgoing requests |
| `POST` | `/api/v1/friend-requests/{requestId}/accept` | Auth | Accept friend request |
| `POST` | `/api/v1/friend-requests/{requestId}/reject` | Auth | Decline friend request |
| `DELETE` | `/api/v1/friend-requests/{requestId}` | Auth | Cancel sent friend request |

---

## Social Feed, Posts, Comments & Reactions
| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/v1/posts?scope=ALL\|FRIENDS&page=0&size=20` | Auth | Paginated personalized feed |
| `GET` | `/api/v1/posts/{postId}` | Auth | Get single post (visibility-enforced) |
| `GET` | `/api/v1/users/{userId}/posts` | Auth | Get user's visible posts |
| `POST` | `/api/v1/posts/media` | Auth | Upload post image (`<= 10 MB`, EXIF stripped) |
| `POST` | `/api/v1/posts` | Auth | Create post (`FRIENDS` or `PUBLIC`) |
| `PUT` | `/api/v1/posts/{postId}` | Auth | Edit own post |
| `DELETE` | `/api/v1/posts/{postId}` | Auth | Soft-delete own post |
| `GET` | `/api/v1/posts/{postId}/comments` | Auth | List comments on accessible post |
| `POST` | `/api/v1/posts/{postId}/comments` | Auth | Add comment |
| `DELETE` | `/api/v1/posts/{postId}/comments/{commentId}` | Auth | Delete own comment |
| `POST` | `/api/v1/posts/{postId}/reactions` | Auth | Toggle/switch reaction (`LIKE`, `LOVE`, `CELEBRATE`) |
| `DELETE` | `/api/v1/posts/{postId}/reactions` | Auth | Remove reaction |

---

## Real-Time Messaging & WebSocket STOMP (`/ws`)
| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/v1/conversations` | Auth | List 1-to-1 conversations with unread counts |
| `GET` | `/api/v1/conversations/unread-count` | Auth | Total unread messages count |
| `POST` | `/api/v1/conversations` | Auth | Start or retrieve direct conversation |
| `GET` | `/api/v1/conversations/{conversationId}/messages` | Auth | Paginated message history |
| `POST` | `/api/v1/conversations/{conversationId}/messages` | Auth | Send message (REST + STOMP broadcast) |
| `POST` | `/api/v1/conversations/{conversationId}/delivered` | Auth | Mark incoming messages delivered |
| `POST` | `/api/v1/conversations/{conversationId}/read` | Auth | Mark incoming messages read |

**STOMP Destinations (`/ws`):**
- Subscribe: `/topic/conversations/{conversationId}` (membership required), `/user/queue/conversations`, `/user/queue/notifications`
- Send: `/app/conversations/{conversationId}/send`, `/app/conversations/{conversationId}/typing`, `/app/conversations/{conversationId}/read`, `/app/conversations/{conversationId}/delivered`

---

## Notifications, Safety & Admin
| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/v1/notifications` | Auth | Paginated notifications + unread count |
| `GET` | `/api/v1/notifications/unread-count` | Auth | Unread notification count |
| `POST` | `/api/v1/notifications/{notificationId}/read` | Auth | Mark notification read |
| `POST` | `/api/v1/notifications/read-all` | Auth | Mark all notifications read |
| `GET` / `PUT` | `/api/v1/notifications/preferences` | Auth | Read/update notification preferences |
| `GET` | `/api/v1/blocks` | Auth | List blocked users |
| `POST` / `DELETE` | `/api/v1/blocks/{targetUserId}` | Auth | Block / unblock user |
| `POST` | `/api/v1/reports` | Auth | Report `USER`, `POST`, `COMMENT`, or `MESSAGE` |
| `GET` | `/api/v1/reports/me` | Auth | List reports filed by current user |
| `GET` | `/api/v1/admin/stats` | `ADMIN`/`MOD` | Platform moderation & user counts |
| `GET` | `/api/v1/admin/users` | `ADMIN`/`MOD` | Search users by query/status |
| `POST` | `/api/v1/admin/users/{userId}/status` | `ADMIN`/`MOD` | `WARN`, `SUSPEND`, `BAN`, `RESTORE` |
| `GET` | `/api/v1/admin/reports` | `ADMIN`/`MOD` | Filter report queue |
| `POST` | `/api/v1/admin/reports/{reportId}/review` | `ADMIN`/`MOD` | Update status & apply enforcement action |
| `GET` / `POST` / `PATCH` | `/api/v1/admin/interests*` | `ADMIN`/`MOD` | Manage interest catalog |
| `GET` | `/api/v1/admin/audit-logs` | `ADMIN`/`MOD` | View immutable admin audit log |
