# infra

Config for the local stack in `docker-compose.yml` (INFRA-02a). Setup steps for people live in
`docs/ops/` (docs-writer); this file says what each folder is for.

| Path | What |
| --- | --- |
| `otel-lgtm/prometheus.yaml` | Replaces the Prometheus config inside `grafana/otel-lgtm`. The only Prometheus in the stack, on host port 9090. Scrapes Claude Code on the host (`host.docker.internal:9464`) for `budget-gate`. |
| `otel-lgtm/dashboards.yaml` | Grafana provider that loads `grafana/dashboards/*.json` |
| `grafana/dashboards/build-spend.json` | "Build spend" dashboard (INFRA-05), generated: do not edit by hand. Regenerate with `pnpm spend-dashboard` after `docs/phase.json` or `.claude/budget.json` change; `pnpm spend-dashboard:check` (and `pnpm verify`) fails on drift. Phase links at the top set the time range; the `phase` variable picks the budget. Time range must match the phase for headline figures to match the budget gate. |
| `grafana/build-spend-p0-1280px.png` | Full-page screenshot of the dashboard at 1280 px with real P0 data (taken from a throwaway Grafana against the live Prometheus; no identity labels shown) |
| `backup/` | Nightly encrypted `pg_dump` (02:00 in `BACKUP_TZ`), run by the `backup` service. `scripts/backup.sh` and `scripts/restore.sh` call into it. |

Persistent named volumes: `postgres-data`, `valkey-data` (AOF on), `seaweedfs-data`, `ollama-data`,
`lgtm-data` (Prometheus, Loki, Tempo, Grafana). Only Postgres has a scheduled backup; Valkey and
SeaweedFS rely on their volumes until a backup story is scheduled.

Grafana is `http://localhost:3001`. Anonymous visitors are Viewers, so the "Build spend" dashboard opens
without signing in; to change anything sign in as user `admin` with `GRAFANA_ADMIN_PASSWORD`.
