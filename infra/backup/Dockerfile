# Image of the `backup` compose service: pg_dump 18 + age + the backup scripts, built once so the container
# never needs the network at start-up. INFRA-02a, SEC-09.
FROM alpine:3.25.0@sha256:69447917796609cfd4bc55d0e4989e311549510ca3c5ee4eb768e25dce5f78bc

# Versions pinned (Renovate bumps them) so a rebuild is reproducible. postgresql18-client matches the server.
RUN apk add --no-cache postgresql18-client=18.7-r0 age=1.2.1-r15 tzdata=2026f-r0

COPY entrypoint.sh backup-run.sh globals.sql /opt/backup/

# Runs as root on purpose: busybox crond must run as root to schedule jobs, and the entrypoint writes
# /etc/crontabs and /etc/backup.env. The container has no published ports and only reaches Postgres.
ENTRYPOINT ["sh", "/opt/backup/entrypoint.sh"]
