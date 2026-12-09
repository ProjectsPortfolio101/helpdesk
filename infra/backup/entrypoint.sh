#!/bin/sh
# Entrypoint of the `backup` compose service: installs pg_dump 18 and age, schedules infra/backup/backup-run.sh at
# 02:00 local time (TZ), then keeps busybox crond in the foreground. INFRA-02a, SEC-09.
set -eu

# Alpine has neither pg_dump nor age. Retry because the first start may race the network coming up.
i=0
until apk add --no-cache -q postgresql18-client age tzdata; do
  i=$((i + 1))
  [ "$i" -ge 5 ] && { echo "backup: cannot install age after 5 tries" >&2; exit 1; }
  sleep 3
done

# cron jobs start with an empty environment, so the settings the job needs are written to a mode-600
# file (single-quoted, so any password characters are safe) that the crontab line sources.
env_file=/etc/backup.env
umask 077
{
  for v in PGHOST PGUSER PGPASSWORD PGDATABASE BACKUP_AGE_RECIPIENT BACKUP_RETENTION_DAYS TZ; do
    eval "val=\${$v:-}"
    printf 'export %s=%s\n' "$v" "$(printf '%s' "$val" | sed "s/'/'\\\\''/g; s/^/'/; s/\$/'/")"
  done
} >"$env_file"

mkdir -p /etc/crontabs
printf '%s\n' '0 2 * * * . /etc/backup.env && sh /opt/backup/backup-run.sh >/proc/1/fd/1 2>/proc/1/fd/2' >/etc/crontabs/root

echo "backup: age $(age --version), schedule 02:00 ${TZ:-UTC}"
exec crond -f -l 8
