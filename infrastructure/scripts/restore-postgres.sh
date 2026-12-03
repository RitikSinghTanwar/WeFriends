#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 1 ]; then
  echo "Usage: $0 <backup-file.dump>"
  exit 1
fi

DUMP_FILE="$1"
CONTAINER_NAME="${POSTGRES_CONTAINER:-wefriends-postgis}"
POSTGRES_DB="${POSTGRES_DB:-nearmefriends}"
POSTGRES_USER="${POSTGRES_USER:-nearmefriends}"

if [ ! -f "${DUMP_FILE}" ]; then
  echo "Backup file not found: ${DUMP_FILE}"
  exit 1
fi

echo "Restoring ${DUMP_FILE} into ${POSTGRES_DB}..."
cat "${DUMP_FILE}" | docker exec -i "${CONTAINER_NAME}" pg_restore \
  -U "${POSTGRES_USER}" \
  -d "${POSTGRES_DB}" \
  --clean \
  --if-exists \
  --no-owner
echo "Restore complete."
