Issue: #10

Epic: INFRA Infrastructure · Phase: P0 (step 1) · Priority: MVP · Size: M
Persona: Mohsin (product owner)
Journey step: enabler (every journey runs on this stack)
PRD refs: BUILD-PLAN P0 step 1, PRD section 18 (OPS-01, OPS-03, OBS-02, SEC-04, SEC-09)
Owner agent: devops-engineer
Lanes: devops-engineer
Security review: no

## Story

As Mohsin, I want the shared infrastructure to start with one command on the Mac mini, with build spend visible and backups that restore, so that agents and I test against the same environment and I can see what the build costs.

## Context

BUILD-PLAN P0 step 1 and devops-engineer "Must exist by the end of P0". Runs free on the Mac mini M4 with demo data only until gate G4.

Split from INFRA-02 by SPIDR (interface), decided by Mohsin on 9 Dec 2026 (option B). INFRA-02 mixed devops work with API, worker and web work. This story, INFRA-02a, is the infrastructure only and can start now. INFRA-02b (#141) adds the api, worker and web images, `/healthz` and `/readyz`, and presigned uploads through the api, after ARCH-01a and ARCH-02a. Wording changes approved with the split:
- "One command starts everything" lists only the infrastructure services here; the apps move to INFRA-02b.
- In "Object storage is S3-compatible", "the api creates" becomes "a client creates" (a test client using an S3 SDK directly). The api path is in INFRA-02b.
- The PRIV-03 signup banner moved to TEN-01 (#13), which builds the signup page.

## Acceptance criteria

```gherkin
@INFRA-02a @api
Scenario: One command starts the infrastructure
  Given a clean clone with .env copied from .env.example
  When I run docker compose up -d
  Then Postgres 18, Valkey 9, SeaweedFS, Mailpit, Ollama and grafana/otel-lgtm (OpenTelemetry collector, Prometheus, Loki, Tempo, Grafana) are healthy within 3 minutes
  And every image is pinned to a version and digest, with a health check

@INFRA-02a @api
Scenario: Object storage is S3-compatible
  Given SeaweedFS is running
  When a client creates a presigned upload URL and uploads a 6 MB file in parts
  Then the object is stored and readable through a presigned download URL that expires

@INFRA-02a @unit
Scenario: Build spend is visible
  Given Claude Code telemetry on port 9464
  When the Prometheus inside grafana/otel-lgtm scrapes it
  Then the Grafana "Build spend" dashboard shows spend by model and agent and budget-gate can read it

@INFRA-02a @worker
Scenario: Backups can be restored
  Given the nightly encrypted pg_dump has run
  When the restore script is run against a fresh database
  Then the restored database has the same row counts as the source
```

## Definitions and values

| Term or number in a scenario | Value or link |
| --- | --- |
| Healthy within 3 minutes | every compose health check passes within 180 seconds of `docker compose up -d` on the Mac mini M4, with images already pulled (first-time pulls, such as Ollama models, are excluded and documented) |
| Pinned to a version and digest | `image: name:version@sha256:<digest>` for every service; no `latest`, no tag without digest |
| A client | a test script using an S3 SDK against SeaweedFS's S3 endpoint with credentials from the environment; no api code |
| 6 MB file in parts | S3 multipart upload with 5 MB parts (S3's minimum part size), so two parts |
| A presigned download URL that expires | the default expiry is 5 minutes (set by an environment variable); the expiry check signs a URL valid for 5 seconds and expects 403 when it is used after 10 seconds |
| Claude Code telemetry on port 9464 | Claude Code's Prometheus exporter on the Mac mini host (`OTEL_METRICS_EXPORTER=prometheus`), scraped from the container via `host.docker.internal:9464` |
| Spend by model and agent | `claude_code_cost_usage_total` (or its current name) broken down by its `model` label and by agent. If the exporter has no agent label, the dashboard shows the closest available breakdown, and the PR says what is missing (open question for Mohsin, not a fail) |
| budget-gate can read it | `curl -s 'http://localhost:9090/api/v1/query?query=sum(claude_code_cost_usage_total)'` returns a number, which is what `.claude/hooks/budget-gate.sh` runs. Port 9090 on the host stays the Prometheus inside otel-lgtm |
| Nightly encrypted pg_dump | a scheduled backup (02:00 local time) writing `pg_dump -Fc` output encrypted with `age` to a backup volume; the public key comes from the environment, the private key is never in the repo |
| Row counts | for every table in every non-system schema, `count(*)` in the restored database equals the source at backup time. The test creates its own synthetic tables and rows, because the product schema arrives with ARCH-01a |

## Checkable rules

- [ ] Setup steps documented in `docs/ops/` (checked by: review; docs-writer writes them from the PR)
- [ ] Persistent volumes for Postgres, Valkey and SeaweedFS; the whole stack fits Docker Desktop's memory on the Mac mini (8 GB today; record peak usage in the PR) (checked by: review)
- [ ] The old `infra/observability` Prometheus + Grafana compose is replaced by otel-lgtm (no duplicate ports) (checked by: review)
- [ ] Only one Prometheus runs (inside grafana/otel-lgtm); nothing else listens on port 9090 (checked by: review of docker-compose.yml)
- [ ] Only .env.example with placeholders is committed, and every service reads secrets from the environment (checked by: gitleaks in CI and review)
- [ ] Budget-gate keeps working throughout: the cut-over from the old Prometheus to otel-lgtm loses no build-spend history that budget-gate needs, or the PR says how history is carried over (checked by: review and a budget-gate run)
- [ ] `scripts/osv-check.mjs` main-module guard resolves symlinks (`pathToFileURL(realpathSync(process.argv[1])).href`), carried over from the INFRA-01 review (checked by: review)

## Work by lane

| Agent | Delivers | Makes these scenarios pass | May touch |
| --- | --- | --- | --- |
| devops-engineer | the local infrastructure stack, observability, backups | One command starts the infrastructure; Object storage is S3-compatible; Build spend is visible; Backups can be restored | `docker-compose.yml`, `docker-compose.*.yml`, `infra/**`, `.env.example`, `scripts/backup*`, `scripts/restore*`, `scripts/osv-check.mjs` (symlink fix only), root `package.json` scripts for the stack (`stack:*`), `.github/workflows/**` only to add the static compose checks to `verify`. Not test files, not `apps/**`, not `packages/**` |

## Interfaces

- `docker-compose.yml` (infrastructure services only; INFRA-02b adds api, worker and web), `infra/**` (service config, Grafana provisioning and the "Build spend" dashboard JSON, SeaweedFS S3 config, backup schedule), `.env.example`, `scripts/backup.sh` and `scripts/restore.sh`. MinIO is not used (its free edition is archived). Stack and versions: `docs/adr/0001-tech-stack.md`.
- Ports on the host: Postgres 5432, Valkey 6379, SeaweedFS S3 8333, Mailpit 8025 (UI) and 1025 (SMTP), Ollama 11434, Grafana 3001 (3000 is for web), Prometheus 9090, OTLP 4317/4318. Bound to 127.0.0.1 only.
- **Test interface** (test-engineer writes against this first): `pnpm stack:up` (compose up and wait for health, exit 0 or non-zero naming the unhealthy service), `pnpm stack:down`, `scripts/backup.sh` (one backup now, prints the file path), `scripts/restore.sh <backup file> <database URL>`. The S3 endpoint, bucket and credentials are read from `.env` (`S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PRESIGN_EXPIRES_SECONDS`).
- Tables, endpoints, socket events, ticket events: none. ADRs to read: 0001. No new ADR.

## Security and privacy

- Personal data touched: none (synthetic data only, CLAUDE.md rule 7)
- Secrets: S3 keys, the Postgres password and the backup encryption key live in `.env` only; `.env.example` has placeholders. The backup private key is never stored with the backups.
- All ports are bound to 127.0.0.1 so nothing is exposed on the LAN.

## Test approach

- @unit here is a scripted static check of `docker-compose.yml` and the dashboard JSON (pinned digests, a health check per service, only one service on 9090, ports bound to 127.0.0.1, the dashboard queries the cost metric by model). It runs inside `pnpm verify`, so CI checks it.
- @api and @worker run against the running stack on the Mac mini: `tests/infra/INFRA-02a.*` started by `pnpm test:stack`, not part of `pnpm verify` (GitHub runners are amd64 and cannot run Ollama and the full stack within time). QA (Mode 2) runs them on the Mac mini and records the output in the PR.
- Each stack test checks its positive case first, so it cannot pass vacuously: the uploaded object's bytes match; the backup file exists and is not plaintext (no `PGDMP` header) before restore; the source has rows before counts are compared.
- Fixtures and seed data: synthetic only (`@example.com`, `+44 7700 900xxx`)
- @perf: none
- @eval: none

**Non-functional links:** OPS-01, OPS-03, OBS-02, SEC-04, SEC-09
**Out of scope:** api, worker and web images, `/healthz` and `/readyz` (OBS-03), presigned uploads through the api, multi-arch publishing (all INFRA-02b); the PRIV-03 signup banner (TEN-01, #13); Cloudflare Tunnel public demo (later in P0 or P1); EU cloud move (G4)
**Depends on:** INFRA-01 (#9), merged.
**Open questions:** none blocking. If Claude Code's exporter has no per-agent label, the PR says so and the dashboard shows spend by model only (see Definitions).
**Docs impact:** `docs/ops/` setup steps (docs-writer)
**Test mapping:** One command starts the infrastructure: `tests/infra/INFRA-02a.static.test.mjs` (image, health check, port rules; `pnpm verify`) and `tests/infra/INFRA-02a.stack.test.mjs` (180 s health; `pnpm test:stack`). Object storage is S3-compatible: `INFRA-02a.stack.test.mjs` (multipart and expiry) plus the S3 variables in `INFRA-02a.static.test.mjs`. Build spend is visible: `INFRA-02a.static.test.mjs` (dashboard) and `INFRA-02a.stack.test.mjs` (budget-gate query). Backups can be restored: `INFRA-02a.stack.test.mjs`.

## Definition of Ready (orchestrator ticks before assigning)

- [x] Story follows `docs/stories/TEMPLATE.md`, with persona, goal and benefit filled in
- [x] Acceptance criteria cover happy, alternative, error and permission paths
- [x] Every scenario has the story tag, one level tag, a Given, one When and a Then
- [x] Every number, threshold and term in a scenario is in Definitions and values
- [x] Dependencies are merged or explicitly stubbed
- [x] Size is S, M or L with at most 8 scenarios; anything larger has been split
- [x] Owner agent is confirmed, and Work by lane lists every agent and path the story needs
- [x] Affected tables, endpoints, events and ADRs are named in Interfaces
- [x] Out of scope is filled in
- [x] Open questions that block it are answered, or the story is parked

