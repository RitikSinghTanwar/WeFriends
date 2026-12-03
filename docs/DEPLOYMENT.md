# Deployment & Operations Runbook — Near Me Friends (We Friends)

---

## 1. Runtime Prerequisites
- **Backend:** Java 25 (Eclipse Temurin JDK 25), Spring Boot `4.0.10` executable JAR (`./mvnw package`)
- **Database:** PostgreSQL 17 with PostGIS 3.5+ (`CREATE EXTENSION postgis;` managed by Flyway `V1`–`V9`)
- **Frontend:** Node.js 20.19+ / 22 LTS, Next.js production server (`npm run build && npm run start`)
- **Object Storage:** S3-compatible bucket or persistent volume mounted to `MEDIA_STORAGE_DIR`

---

## 2. Production Environment Variables

### Backend (`SPRING_PROFILES_ACTIVE=prod`)
| Variable | Required | Notes |
|---|---|---|
| `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Yes | Dedicated DB user with least-privilege schema access |
| `JWT_SECRET` | Yes | >= 64-byte random secret (`prod` rejects default `dev-only-` prefix) |
| `CORS_ALLOWED_ORIGIN` | Yes | Canonical HTTPS origin (e.g. `https://app.nearmefriends.in`) |
| `AUTH_COOKIE_SECURE` | Yes | `true` in `application-prod.yml` |
| `AUTH_AUTO_VERIFY_IN_DEV` | Yes | `false` in `application-prod.yml` |
| `MEDIA_STORAGE_DIR` | Yes | Persistent volume path or S3 adapter endpoint |

### Frontend
| Variable | Required | Notes |
|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | Yes | Public HTTPS API base URL (must match backend cookie domain / CORS) |

---

## 3. Reverse Proxy & WebSocket Configuration
- Terminate TLS (`HTTPS` / `WSS`) at Nginx, Caddy, or Cloud Load Balancer.
- Forward `Upgrade` and `Connection: upgrade` headers for `/ws` WebSocket STOMP connections.
- Set `X-Forwarded-Proto https` and `X-Forwarded-For`.
- Configure commercial/self-hosted map tile URL (Protomaps / Martin / MapTiler / Stadia Maps) rather than public `tile.openstreetmap.org` before production traffic.

---

## 4. Backup & Restore Runbook
- Automated daily backups of PostgreSQL (`pg_dump -Fc`) and media storage snapshots:
  - Backup script: [backup-postgres.sh](file:///c:/Users/ritik/OneDrive/Desktop/WeFriends/infrastructure/scripts/backup-postgres.sh)
  - Restore script: [restore-postgres.sh](file:///c:/Users/ritik/OneDrive/Desktop/WeFriends/infrastructure/scripts/restore-postgres.sh)
- Verify restores periodically into a staging PostGIS instance and validate Flyway schema state (`flyway_schema_history`).
