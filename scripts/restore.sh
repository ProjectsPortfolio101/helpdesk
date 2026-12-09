#!/usr/bin/env bash
# Restores an age-encrypted backup (from scripts/backup.sh or the nightly job) into a FRESH, empty
# database. INFRA-02a, SEC-09.
# Usage: scripts/restore.sh <backup file> <postgres URL, e.g. postgres://user:pass@127.0.0.1:5432/newdb>
# The private key is read from the file named by BACKUP_AGE_IDENTITY_FILE (outside the repo; `~` is
# expanded). It is passed to the backup container through the environment, written to a RAM-backed
# file for the length of the restore and removed. It is never stored with the backups.
# The restore runs inside the compose network, so 127.0.0.1 or localhost in the URL is rewritten to the
# `postgres` service; any other host is used as given.
set -euo pipefail
cd "$(dirname "$0")/.."

[ "$#" -eq 2 ] || { echo "usage: $0 <backup file> <database URL>" >&2; exit 2; }
file=$1
url=$2

[ -f "$file" ] || { echo "restore: no such backup file: $file" >&2; exit 1; }
identity=${BACKUP_AGE_IDENTITY_FILE:-}
identity=${identity/#\~/$HOME}
[ -n "$identity" ] && [ -f "$identity" ] || {
  echo "restore: set BACKUP_AGE_IDENTITY_FILE to the age private key file (outside the repo)" >&2
  exit 1
}

RESTORE_URL=$(printf '%s' "$url" | sed -E 's#@(127\.0\.0\.1|localhost)(:[0-9]+)?/#@postgres:5432/#')
AGE_IDENTITY=$(cat "$identity")
export RESTORE_URL AGE_IDENTITY

# -T: stdin carries the encrypted file. --exit-on-error: a partial restore must fail loudly, not look done.
docker compose exec -T -e RESTORE_URL -e AGE_IDENTITY backup sh -c '
  set -eu -o pipefail
  umask 077
  key=$(mktemp /dev/shm/age-identity.XXXXXX)
  trap "rm -f \"$key\"" EXIT
  printf "%s\n" "$AGE_IDENTITY" >"$key"
  age --decrypt --identity "$key" | pg_restore --no-owner --no-privileges --exit-on-error --dbname "$RESTORE_URL"
' <"$file"

echo "restore: done"
