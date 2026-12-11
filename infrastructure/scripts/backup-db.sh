#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups/postgres}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
CONTAINER_NAME="${POSTGRES_CONTAINER:-televault-postgres}"
DB_USER="${POSTGRES_USER:-televault}"
DB_NAME="${POSTGRES_DB:-televault}"

mkdir -p "${BACKUP_DIR}"
TIMESTAMP="$(date -u +%Y%m%d_%H%M%S)"
OUT_FILE="${BACKUP_DIR}/televault_${TIMESTAMP}.sql.gz"

echo "Backing up PostgreSQL database '${DB_NAME}' from container '${CONTAINER_NAME}'..."
docker exec "${CONTAINER_NAME}" pg_dump -U "${DB_USER}" -d "${DB_NAME}" --no-owner --clean --if-exists | gzip -9 > "${OUT_FILE}"

echo "Backup created: ${OUT_FILE}"

# Prune backups older than RETENTION_DAYS
find "${BACKUP_DIR}" -name "televault_*.sql.gz" -type f -mtime +"${RETENTION_DAYS}" -delete
echo "Pruned backups older than ${RETENTION_DAYS} days."
