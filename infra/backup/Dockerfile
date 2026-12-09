# Image of the `backup` compose service: pg_dump 18 + age + the backup scripts, built once so the container
# never needs the network at start-up. INFRA-02a, SEC-09.
FROM alpine:3.23.3@sha256:25109184c71bdad752c8312a8623239686a9a2071e8825f20acb8f2198c3f659

# Versions pinned (Renovate bumps them) so a rebuild is reproducible. postgresql18-client matches the server.
RUN apk add --no-cache postgresql18-client=18.7-r0 age=1.2.1-r15 tzdata=2026f-r0

COPY entrypoint.sh backup-run.sh /opt/backup/

# Runs as root on purpose: busybox crond must run as root to schedule jobs, and the entrypoint writes
# /etc/crontabs and /etc/backup.env. The container has no published ports and only reaches Postgres.
ENTRYPOINT ["sh", "/opt/backup/entrypoint.sh"]
