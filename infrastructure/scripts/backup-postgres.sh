#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
CONTAINER_NAME="${POSTGRES_CONTAINER:-wefriends-postgis}"
POSTGRES_DB="${POSTGRES_DB:-nearmefriends}"
POSTGRES_USER="${POSTGRES_USER:-nearmefriends}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/nearmefriends-${TIMESTAMP}.dump"

mkdir -p "${BACKUP_DIR}"
echo "Creating PostgreSQL + PostGIS backup: ${OUT_FILE}"
docker exec -t "${CONTAINER_NAME}" pg_dump -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" -Fc > "${OUT_FILE}"
echo "Backup complete: ${OUT_FILE}"
