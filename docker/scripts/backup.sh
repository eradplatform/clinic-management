#!/bin/sh
set -eu
TIMESTAMP=$(date -u +"%Y-%m-%dT%H-%M-%SZ")
OUT_FILE="/backups/erad_clinic_${TIMESTAMP}.sql.gz"
pg_dump -U "${POSTGRES_USER}" -d "${POSTGRES_DB:-erad_clinic}" --no-owner --no-acl | gzip > "${OUT_FILE}"
echo "Backup created: ${OUT_FILE}"
