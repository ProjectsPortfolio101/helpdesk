# ADR 0001: Tech stack and versions for the MVP

- Status: Accepted when Mohsin merges this PR (agreed in the "Agree the helpdesk tech stack" consultation, 8 Dec 2026)
- Deciders: Mohsin (product owner), with the whole team's views
- Supersedes: the stack in the first CLAUDE.md and BUILD-PLAN.md

## Context

The first stack (Node 22, Postgres 17, Redis 7, MinIO, hand-written OpenAPI) was chosen before we checked
current versions. By December 2026 Node 22 reaches end of life in April 2027, MinIO's free edition is
archived, and TypeScript 7, pnpm 12, Postgres 18 and 19, Vitest 5 and type-aware Oxlint have shipped.
We reviewed every tool in six rounds. Our constraints didn't change: a portfolio piece that can go
commercial, global SMBs, multi-tenant with Postgres RLS, a free start on the Mac mini M4 with demo data
only, UK and EU GDPR, an MVP in 8 to 12 weeks, and code written by Claude Code agents.

## Decision

| Area | Choice (version, Dec 2026) | Why | Was |
| --- | --- | --- | --- |
| Runtime | Node 26 LTS | Supported until April 2029; Node 22 ends April 2027, around launch | Node 22 |
| Language | TypeScript 7 (`tsc`, Go-native), strict | Type checks about 10x faster for agents and CI. `@typescript/typescript6` stays only as long as an ESLint plugin needs the TypeScript 6 API | TypeScript (unversioned) |
| Package manager | pnpm 12 with `minimumReleaseAge` and catalogs | Same lockfile as 11; supply-chain guard stops agents pulling packages that are only days old | pnpm |
| Monorepo | Turborepo 2.11, local cache plus the GitHub Actions cache in CI | Free; nothing leaves GitHub (no Vercel Remote Cache) | Turborepo |
| Web | One Next.js 16.5 app (App Router, React 19.3), self-hosted as a standalone Docker image | One auth model, one deploy, one patch stream; SSR help centre; the agent workspace uses client components fed by Socket.IO | Next.js |
| UI kit | Tailwind CSS 4 + shadcn/ui on Radix | Most examples and the most mileage, so agents get it right first time | not fixed |
| Client data and forms | TanStack Query, React Hook Form + Zod, the generated API client | Shares Zod schemas with the API | not fixed |
| Widget | Preact + Vite 8 (Rolldown), under 60 KB gzipped | A runtime of about 4 KB, and the same JSX as the web app | not fixed |
| i18n | next-intl in web; ICU message files in `packages/i18n`, which the widget shares through a small formatter | English only at launch, all strings externalised | `packages/i18n` |
| API style | REST (not GraphQL) on Fastify 5.12 | Public API (V1) and integrators expect REST; simpler authz, rate limits, idempotency and `If-Match` | same |
| API contract | Zod 4 schemas in `packages/api-spec` drive Fastify validation and generate the OpenAPI 3.1 document (committed; CI fails on drift) | Agents write correct Zod more reliably than long YAML; forms and API can't disagree | hand-written `openapi.yaml` |
| Realtime | Socket.IO 4.8 with the Redis Streams adapter and connection state recovery on | A short drop replays missed events; our per-chat sequence numbers stay the source of truth | classic Redis adapter |
| Auth | Better Auth 1.7 (password + TOTP for agents and admins; Google and Apple account linking for customers; organisation memberships) | Maintained, has the plugins we need, Drizzle adapter | not fixed |
| Auth fallback | Our own thin layer: Arctic (OAuth), otplib (TOTP), argon2id, sessions in Postgres | Used if the spike below fails | n/a |
| Jobs | BullMQ 6.7, with Job Schedulers for SLA and automation timers, fed by the Postgres outbox | Redis-family store is needed anyway; the outbox gives transactional enqueue | BullMQ |
| Database | PostgreSQL 18 | One year of fixes, native `uuidv7()`, async I/O, supported by managed hosts; 19 is only weeks old | Postgres 17 |
| ORM | Drizzle 1.0 RC (pinned exactly; move to 1.0 final when released) | Avoids a 0.x to 1.0 rewrite mid-MVP. RLS policies stay raw SQL in reviewed migrations | Drizzle |
| Key-value | Valkey 9 | BSD licence; what managed hosts run; works with BullMQ and Socket.IO | Redis 7 |
| Search | Postgres full-text search + `pg_trgm` | RLS applies automatically; no second copy of personal data | not fixed |
| Object storage (local) | SeaweedFS behind our storage interface | MinIO CE is archived; SeaweedFS (Apache 2.0) supports multipart and presigned uploads | MinIO |
| Email | Postmark for the MVP, then Amazon SES (behind the INT-02 adapter) | Best inbound parsing now; SES keeps data in the EU and fits AWS later | open PRD decision |
| Local email / AI | Mailpit; Ollama (model chosen after the week 8 eval) | Free local stand-ins | same |
| Observability | `grafana/otel-lgtm` (OTel collector, Prometheus/Mimir, Loki, Tempo, Grafana) on the Mac mini, plus the existing Prometheus scrape for the budget hook | Adds the log and trace storage the plan lacked | Prometheus + Grafana + collector |
| Error tracking | Sentry, EU data region (Frankfurt), on api, worker and web only | See conditions below | none |
| Unit and integration tests | Vitest 5 + Testcontainers (Postgres 18, Valkey 9) | Every run starts from a clean database with RLS on, so leak tests stay honest | Vitest + Testcontainers |
| End-to-end and a11y | Playwright 1.65 + `@axe-core/playwright`; chat tests drive agent and customer in two browser contexts | | Playwright |
| Lint | Oxlint with type-aware rules (tsgolint, on TypeScript 7) as the main linter; a slim ESLint 10 flat config only for custom rules (no hard-coded UI strings, lane boundaries) | 12 to 18x faster; no second compiler for lint | ESLint |
| Format | Prettier | | not fixed |
| Supply chain | Renovate with a minimum release age; gitleaks; `pnpm audit` + OSV; Trivy | Next.js now ships security releases monthly | partly |
| Load test | k6 (P6) | | same |
| Hosting | Docker Compose on the Mac mini + Cloudflare Tunnel until G4. The cloud host is decided at G4, likely AWS; keep images portable with nothing platform-specific | No deploys before G4; prices shift | Render or Fly.io |

### Conditions attached to the decision

- **Auth spike (before G0).** The architect proves in a spike that Better Auth can give per-tenant
  customer identities: the same email at two tenants must be two separate accounts that can't see each
  other, under RLS. If it can't, we use the fallback layer. The result is recorded as its own ADR.
- **Sentry.** EU region only; `sendDefaultPii` off; message bodies, email addresses and tokens scrubbed
  in `beforeSend`; no session replay; **never in the chat widget** (bundle budget and third-party script
  rule). Widget errors go to our own API. Sentry is listed as a sub-processor for G4.
- **Lint autofix** is off in CI; fixes are committed by an agent and reviewed like any change.
- **Pin exactly** any pre-1.0 or RC dependency (Drizzle) and record upgrades in the changelog.

## Disagreements recorded

- Node 26 vs 24: devops preferred 24 (longer in production); the 26 runway won because Docker makes it easy to switch.
- One Next.js app vs a separate workspace SPA: frontend leaned to a split; architect and security won on one auth model and one patch stream. Revisit if the workspace struggles.
- Better Auth vs our own layer: backend preferred our own layer from the start; resolved by the spike plus fallback.
- BullMQ vs a Postgres queue: architect liked transactional enqueue; the outbox gives that, and Redis is needed anyway.
- Meilisearch: product wanted it for instant suggestions; security blocked it (no RLS). Revisit only if search misses the PRD latency target.
- Postmark vs SES: privacy wanted EU-only from day one; Mohsin chose Postmark first, then SES.
- Oxlint vs ESLint: the code reviewer preferred ESLint's maturity; Oxlint won on speed and TypeScript 7, with autofix off in CI.
- Testcontainers vs the shared compose database: devops preferred simpler; security's clean-database argument won.

## Consequences

- CLAUDE.md, BUILD-PLAN.md and the agent files are updated in the same PR.
- The orchestrator must refine the P0 issues to match before starting P0 step 1: ARCH-02 (Zod contract
  generating `packages/api-spec/openapi.json` instead of a hand-written `openapi.yaml`; add the auth
  spike) and INFRA-02 (compose services: Postgres 18, Valkey 9, SeaweedFS, `otel-lgtm`; Renovate; Oxlint).
- `packages/eslint-config` becomes the shared lint config (Oxlint config plus the slim ESLint layer); the name stays for now.
- New sub-processors to document at G4: Postmark (US, SCCs) until the SES move, Sentry (EU), Anthropic.

## How it is tested

INFRA-01 and INFRA-02 acceptance tests bring the stack up from a clean clone on arm64 and amd64 with
`pnpm verify` green; ARCH-02's contract test checks the generated OpenAPI document; the auth spike has
its own cross-tenant tests.

## Sources (checked 8 Dec 2026)

[Node.js releases](https://nodejs.org/about/releases/) ·
[TypeScript 7.0](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/) ·
[pnpm releases](https://pnpm.io/blog/tags/release) · [Turborepo blog](https://turborepo.dev/blog) ·
[Next.js blog](https://nextjs.org/blog) · [shadcn CLI v4](https://ui.shadcn.com/docs/changelog/2026-03-cli-v4) ·
[Fastify LTS](https://fastify.dev/docs/latest/Reference/LTS/) ·
[Socket.IO Redis Streams adapter](https://socket.io/docs/v4/redis-streams-adapter/) ·
[BullMQ changelog](https://docs.bullmq.io/changelog) · [Better Auth changelog](https://better-auth.com/changelog) ·
[PostgreSQL 19 release](https://postgresql.org/about/news/postgresql-19-released-3449) ·
[Drizzle releases](https://orm.drizzle.team/docs/latest-releases) ·
[MinIO CE retired](https://dev.to/rosgluk/minio-ce-in-2026-retired-upstream-source-only-and-what-to-use-1k02) ·
[Grafana otel-lgtm](https://grafana.com/docs/opentelemetry/docker-lgtm.md) ·
[Postmark EU privacy](https://postmarkapp.com/euprivacy) ·
[Sentry data location](https://docs.sentry.io/organization/data-storage-location/) ·
[Vitest 5](https://v5.cn.vitest.dev/blog/vitest-5) · [ESLint 10](https://infoq.com/news/2026/04/eslint-10-release) ·
[Oxlint type-aware](https://infoq.com/news/2026/09/tsgolint-oxlint-typescript)
