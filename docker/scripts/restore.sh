#!/bin/sh
set -eu
if [ "$#" -lt 1 ]; then
  echo "Usage: restore.sh <backup_file.sql.gz>"
  exit 1
fi
BACKUP_FILE="$1"
if [ ! -f "${BACKUP_FILE}" ]; then
  echo "Backup file not found: ${BACKUP_FILE}"
  exit 1
fi
gunzip -c "${BACKUP_FILE}" | psql -U "${POSTGRES_USER}" -d "${POSTGRES_DB:-erad_clinic}"
echo "Restore completed from ${BACKUP_FILE}"
