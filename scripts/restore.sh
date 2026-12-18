#!/usr/bin/env bash
# Restores an age-encrypted backup (from scripts/backup.sh or the nightly job) into a FRESH, empty
# database. INFRA-02a, INFRA-04, SEC-09. Refuses the live database (POSTGRES_DB) and any database that
# already has tables, and restores in one transaction, so a failure leaves nothing half-restored.
# Roles and grants (INFRA-04): next to helpdesk-<db>-<stamp>.dump.age the backup wrote
# helpdesk-<db>-<stamp>.globals.sql.age. When that file is there, its roles are created on the target
# server first, only the ones that are missing (an existing role is never changed), and then the data is
# restored WITH its owners and grants, so helpdesk_migrator owns the tables and helpdesk_api can read them.
# Usage: scripts/restore.sh <backup file> <postgres URL, e.g. postgres://user:pass@127.0.0.1:5432/newdb>
# The private key is read from the file named by BACKUP_AGE_IDENTITY_FILE (outside the repo; `~` is
# expanded). This script does not read .env: put the variable in front of the command or export it.
# The key is passed to the backup container through the environment, written to a RAM-backed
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

# Safety 1: never restore over the live database. The live name comes from the running backup service
# (it dumps POSTGRES_DB), so this works without reading .env.
live_db=$(docker compose exec -T backup printenv PGDATABASE | tr -d '\r\n')
[ -n "$live_db" ] || { echo "restore: cannot read the live database name; is the stack up?" >&2; exit 1; }
target=${url%%\?*}
target=${target##*/}
target=$(printf '%b' "${target//%/\\x}") # undo %xx so an encoded live name cannot slip through
[ -n "$target" ] || { echo "restore: the URL has no database name" >&2; exit 1; }
if [ "$target" = "$live_db" ]; then
  echo "restore: refusing to restore into the live database '$live_db'. Create a new empty database and use that." >&2
  exit 1
fi

# The roles file sits beside the data file under the same stamp. It travels to the container in the
# environment as base64 (a few KB, still age-encrypted), because the container's stdin carries the data.
GLOBALS_B64=""
globals_file="${file%.dump.age}.globals.sql.age"
if [ "$globals_file" != "$file" ] && [ -f "$globals_file" ]; then
  GLOBALS_B64=$(base64 <"$globals_file" | tr -d '\n')
else
  echo "restore: no roles file beside the backup ($globals_file); the roles it needs must already exist on the target server" >&2
fi

RESTORE_URL=$(printf '%s' "$url" | sed -E 's#@(127\.0\.0\.1|localhost)(:[0-9]+)?/#@postgres:5432/#')
AGE_IDENTITY=$(cat "$identity")
# Safety 2 (run inside the container): the target must have no tables, views or sequences yet.
CHECK_SQL="select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast')
  and c.relkind in ('r', 'p', 'v', 'm', 'S', 'f')"
export RESTORE_URL AGE_IDENTITY CHECK_SQL GLOBALS_B64

# -T: stdin carries the encrypted file. --single-transaction: any error rolls everything back.
# --exit-on-error: a failure must be loud, not look done.
docker compose exec -T -e RESTORE_URL -e AGE_IDENTITY -e CHECK_SQL -e GLOBALS_B64 backup sh -c '
  set -eu -o pipefail
  umask 077
  used=$(psql "$RESTORE_URL" -Atqc "$CHECK_SQL")
  [ "$used" = 0 ] || { echo "restore: the target database already has $used objects; use a new, empty database" >&2; exit 1; }
  key=$(mktemp /dev/shm/age-identity.XXXXXX)
  trap "rm -f \"$key\"" EXIT
  printf "%s\n" "$AGE_IDENTITY" >"$key"
  # Roles before data, after the emptiness check above, so a refused restore creates no role. The roles
  # file only creates what is missing, in one transaction; if the data restore then fails, the roles stay
  # (they are harmless, and the next attempt skips them).
  if [ -n "${GLOBALS_B64:-}" ]; then
    printf "%s" "$GLOBALS_B64" | base64 -d | age --decrypt --identity "$key" | psql "$RESTORE_URL" -X -q -1 -v ON_ERROR_STOP=1 -f -
  fi
  # No --no-owner and no --no-privileges: owners and grants come back as they were (A1, INFRA-02a review).
  age --decrypt --identity "$key" | pg_restore --single-transaction --exit-on-error --dbname "$RESTORE_URL"
' <"$file"

echo "restore: done"
