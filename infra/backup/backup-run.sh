#!/bin/sh
# One backup, run inside the `backup` compose service (by cron at 02:00 and by scripts/backup.sh).
# Writes `pg_dump -Fc` of $PGDATABASE, encrypted with age to the public key $BACKUP_AGE_RECIPIENT, into
# /backups, prunes files older than $BACKUP_RETENTION_DAYS and prints the container path of the new file.
# Plaintext never touches disk: pg_dump pipes straight into age. INFRA-02a, SEC-09.
set -eu -o pipefail

case "${BACKUP_AGE_RECIPIENT:-}" in
  age1*) ;;
  *) echo "backup: BACKUP_AGE_RECIPIENT is not an age public key (age1...). Set it in .env." >&2; exit 1 ;;
esac

stamp=$(date -u +%Y%m%dT%H%M%SZ)
final="/backups/helpdesk-${PGDATABASE}-${stamp}.dump.age"
partial="${final}.partial"
trap 'rm -f "$partial"' EXIT

umask 077
pg_dump --format=custom --no-owner "$PGDATABASE" | age --recipient "$BACKUP_AGE_RECIPIENT" --output "$partial"

# A half-written file must never look like a backup: only a finished, non-empty file gets the final name.
[ -s "$partial" ] || { echo "backup: empty output" >&2; exit 1; }
mv "$partial" "$final"

find /backups -maxdepth 1 -name 'helpdesk-*.dump.age' -mtime "+${BACKUP_RETENTION_DAYS:-14}" -delete

echo "$final"
