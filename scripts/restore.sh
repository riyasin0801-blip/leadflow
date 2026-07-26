#!/bin/bash
set -e

DB_NAME="leadflow_db_test"
BACKUP_DIR="/tmp/leadflow_backups"
ENCRYPTION_KEY="secure-backup-aes-key-123"

LATEST_ENC=$(ls -t ${BACKUP_DIR}/*.enc 2>/dev/null | head -n 1)

if [ -z "$LATEST_ENC" ]; then
  echo "No backups found to restore."
  exit 1
fi

DECRYPTED_FILE="${LATEST_ENC%.enc}"

openssl enc -d -aes-256-cbc -pbkdf2 -in "$LATEST_ENC" -out "$DECRYPTED_FILE" -pass pass:"$ENCRYPTION_KEY"

dropdb --if-exists "$DB_NAME"
createdb "$DB_NAME"
psql -d "$DB_NAME" -f "$DECRYPTED_FILE" > /dev/null

rm "$DECRYPTED_FILE"

echo "Restore completed successfully into test database ${DB_NAME}"
