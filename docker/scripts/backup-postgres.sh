#!/usr/bin/env bash
# Automated PostgreSQL Backup Script (Guide Section 14)
# Usage: ./docker/scripts/backup-postgres.sh [output_dir]

set -euo pipefail

BACKUP_DIR="${1:-./backups}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DB_NAME="${POSTGRES_DB:-veritranscript}"
DB_USER="${POSTGRES_USER:-veritranscript_user}"
OUT_FILE="${BACKUP_DIR}/veritranscript_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"

docker compose exec -T db pg_dump -U "${DB_USER}" -d "${DB_NAME}" --clean --if-exists | gzip > "${OUT_FILE}"
sha256sum "${OUT_FILE}" > "${OUT_FILE}.sha256"

echo "Backup written to ${OUT_FILE}"
