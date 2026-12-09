#!/usr/bin/env bash
# Takes one encrypted Postgres backup now and prints its absolute host path. INFRA-02a, SEC-09.
# Runs infra/backup/backup-run.sh inside the `backup` compose service (stack must be up), which writes
# ${BACKUP_DIR:-./.backups}/helpdesk-<db>-<UTC time>.dump.age. Needs only docker; no host pg_dump or age.
# Usage: scripts/backup.sh
set -euo pipefail
cd "$(dirname "$0")/.."

in_container=$(docker compose exec -T backup sh /opt/backup/backup-run.sh | tail -n 1)
[ -n "$in_container" ] || { echo "backup: the backup service printed no file path" >&2; exit 1; }

# Map /backups/<file> back to the host folder compose bind-mounted there, so the caller gets a real path.
container_id=$(docker compose ps -q backup)
host_dir=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/backups"}}{{.Source}}{{end}}{{end}}' "$container_id")
[ -n "$host_dir" ] || { echo "backup: cannot find the host folder mounted at /backups" >&2; exit 1; }

echo "${host_dir}/$(basename "$in_container")"
