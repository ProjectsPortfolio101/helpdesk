#!/bin/sh
# One backup, run inside the `backup` compose service (by cron at 02:00 and by scripts/backup.sh).
# Writes two files into /backups, both encrypted with age to the public key $BACKUP_AGE_RECIPIENT:
#   helpdesk-<db>-<stamp>.dump.age          pg_dump -Fc of $PGDATABASE, owners and privileges kept
#   helpdesk-<db>-<stamp>.globals.sql.age   the application roles (globals.sql): their attributes, hashed passwords, memberships
# then prunes files older than $BACKUP_RETENTION_DAYS and prints the container path of the .dump.age file
# (scripts/backup.sh reads that last line). Plaintext never touches disk: both outputs pipe straight into
# age, and the roles file holds password hashes, so it is encrypted exactly like the data. INFRA-02a, INFRA-04, SEC-09.
set -eu -o pipefail

case "${BACKUP_AGE_RECIPIENT:-}" in
  age1*) ;;
  *) echo "backup: BACKUP_AGE_RECIPIENT is not an age public key (age1...). Set it in .env." >&2; exit 1 ;;
esac

stamp=$(date -u +%Y%m%dT%H%M%SZ)
base="/backups/helpdesk-${PGDATABASE}-${stamp}"
final="${base}.dump.age"
globals_final="${base}.globals.sql.age"
partial="${final}.partial"
globals_partial="${globals_final}.partial"
trap 'rm -f "$partial" "$globals_partial"' EXIT

umask 077

# Roles first: a restore needs them before the data, so a backup that has data but no roles must not exist.
psql -X -At -v ON_ERROR_STOP=1 -f /opt/backup/globals.sql | age --recipient "$BACKUP_AGE_RECIPIENT" --output "$globals_partial"

# No --no-owner: the owner of every table is part of the backup (helpdesk_migrator owns them, ADR 0002).
# pg_dump keeps the grants to the app roles by default.
pg_dump --format=custom "$PGDATABASE" | age --recipient "$BACKUP_AGE_RECIPIENT" --output "$partial"

# A half-written file must never look like a backup: only finished, non-empty files get the final names.
# The roles file is renamed first, so a data file never appears without its roles file.
[ -s "$globals_partial" ] || { echo "backup: empty roles output" >&2; exit 1; }
[ -s "$partial" ] || { echo "backup: empty output" >&2; exit 1; }
mv "$globals_partial" "$globals_final"
mv "$partial" "$final"

find /backups -maxdepth 1 \( -name 'helpdesk-*.dump.age' -o -name 'helpdesk-*.globals.sql.age' \) -mtime "+${BACKUP_RETENTION_DAYS:-14}" -delete

echo "$final"
