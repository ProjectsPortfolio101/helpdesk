# infra

Config for the local stack in `docker-compose.yml` (INFRA-02a). Setup steps for people live in
`docs/ops/` (docs-writer); this file says what each folder is for.

| Path | What |
| --- | --- |
| `otel-lgtm/prometheus.yaml` | Replaces the Prometheus config inside `grafana/otel-lgtm`. The only Prometheus in the stack, on host port 9090. Scrapes Claude Code on the host (`host.docker.internal:9464`) for `budget-gate`. |
| `otel-lgtm/dashboards.yaml` | Grafana provider that loads `grafana/dashboards/*.json` |
| `grafana/dashboards/build-spend.json` | "Build spend" dashboard (INFRA-05). A build artefact: git-ignored, never edited by hand, never committed. The `spend-dashboard` compose service regenerates it from `docs/phase.json`, `.claude/budget.json` and `BUILD-PLAN.md` every 15 seconds (writing only on a change), and `pnpm verify` regenerates it before its tests, so an edit to those files never fails a check and needs no command. `pnpm spend-dashboard` writes it once by hand; `pnpm spend-dashboard:check` compares it with the inputs. Phase links at the top set the time range. |
| `grafana/build-spend-p0-1280px.png` | Full-page screenshot of the dashboard at 1280 px with real P0 data (taken from a throwaway Grafana against the live Prometheus; no identity labels shown) |
| `backup/` | Nightly encrypted `pg_dump` (02:00 in `BACKUP_TZ`), run by the `backup` service, with a second encrypted file for the application roles and their grants (`globals.sql`, INFRA-04). `scripts/backup.sh` and `scripts/restore.sh` call into it. |

Persistent named volumes: `postgres-data`, `valkey-data` (AOF on), `seaweedfs-data`, `ollama-data`,
`lgtm-data` (Prometheus, Loki, Tempo, Grafana). Only Postgres has a scheduled backup; Valkey and
SeaweedFS rely on their volumes until a backup story is scheduled.

Grafana is `http://localhost:3001`. Anonymous visitors are Viewers, so the "Build spend" dashboard opens
without signing in; to change anything sign in as user `admin` with `GRAFANA_ADMIN_PASSWORD`.

## Build spend dashboard: known limits

- The open phase's "Spend" (Phases table, phase matrices) counts the dashboard time range, so keep the range on that phase. The links at the top do this, and the default range is the current phase. Closed phases are fixed and equal the budget gate to the cent.
- Forecast, "Budget runs out on" and the open row's Forecast read n/a until the phase has two days of data.
- Claude Code records pull requests, commits and active time without an agent name, so "Dollars per pull request" and "Dollars per commit" are for all agents together, and the Agents table shows n/a in "Active hours" and "Dollars per pull request" for agents with no named series. In the project-level ratios the agent, model and effort filters change the spend side only.
- The Fable cap panels ignore the agent, model and effort filters on purpose: the cap is for the whole project.
- The agent filter lists the 13 agents known today (names and colours are fixed in `scripts/spend-dashboard/generate.mjs`); a new agent file appears under "All" but is not separately selectable until it is added there.
- "Top 20 sessions" start time is the first sample inside the selected range, so a session begun before the range shows a later start.
- `BUILD-PLAN.md` (planned weeks) is mounted into the `spend-dashboard` service as one file. If an edit replaces the file (most editors do), the container keeps reading the old copy and the dashboard goes stale silently: the health check re-renders from the same old copy, so it stays healthy and shows nothing wrong. After editing the planned weeks, run `docker compose restart spend-dashboard`. `docs/phase.json` and `.claude/budget.json` are read through folders and need nothing.
- The `spend-dashboard` service runs as `HOST_UID:HOST_GID` (default `1000:1000`, never root) because it writes into the dashboards folder. On Docker Desktop for Mac any value works. On Linux the folder keeps its host owner, so put your own ids in `.env` (`HOST_UID=` from `id -u`, `HOST_GID=` from `id -g`) or the service logs `EACCES` and the dashboard is not written. This was checked on macOS (default 1000 and the real uid 501, both healthy and writing the file) and, for Linux permission rules, with a container whose output folder is owned by uid 2000: uid 1000 fails with `EACCES`, uid 2000 writes. It has not been run on a Linux host with a bind mount.
