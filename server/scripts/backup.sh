#!/bin/bash
set -e

DB_NAME="leadflow_db"
BACKUP_DIR="/tmp/leadflow_backups"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="${BACKUP_DIR}/leadflow_${TIMESTAMP}.sql"
ENCRYPTED_FILE="${BACKUP_FILE}.enc"
ENCRYPTION_KEY="secure-backup-aes-key-123"

mkdir -p "$BACKUP_DIR"

pg_dump -d "$DB_NAME" -F p -f "$BACKUP_FILE"
openssl enc -aes-256-cbc -salt -pbkdf2 -in "$BACKUP_FILE" -out "$ENCRYPTED_FILE" -pass pass:"$ENCRYPTION_KEY"
rm "$BACKUP_FILE"

echo "Backup completed successfully: ${ENCRYPTED_FILE}"
