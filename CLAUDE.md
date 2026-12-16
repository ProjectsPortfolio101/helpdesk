# Helpdesk + Live Chat: rules for every Claude session in this repo

This file is read by the orchestrator and by every sub-agent. It is short on purpose: the product
detail lives in `docs/prd/PRD.md`, the story format in `docs/stories/TEMPLATE.md`.
Only Mohsin edits `.claude/**`, `.github/CODEOWNERS`, `scripts/merge-gate.sh`, budget amounts
(`.claude/budget.json`) and gate sign-offs (`docs/gates/*-SIGNED.md`). The orchestrator proposes
changes to this file and `BUILD-PLAN.md` in a `meta/*` PR that Mohsin approves; no other agent
edits them.

## What we are building

A multi-tenant Zendesk-style helpdesk with live chat, email, web form and portal, knowledge base,
rule engine, SLAs and AI agent-assist, for SMBs with 2 to 25 agents. Portfolio piece built to go
commercial. MVP in 8 to 12 weeks, phases P0 to P6 (`BUILD-PLAN.md`).

Source of truth, in this order: the story file you were given, `docs/prd/PRD.md`, accepted ADRs in
`docs/adr/`, this file. If they disagree, stop and report the conflict to the orchestrator.

## Stack (do not add to it without an ADR)

Versions and reasons: `docs/adr/0001-tech-stack.md`. TypeScript 7 strict everywhere, pnpm 12 workspaces
(`minimumReleaseAge` on) + Turborepo 2.11, Node 26 LTS. Runnable things live in
`apps/`, shared code and tooling in `packages/`; every workspace has its own `package.json` named
`@helpdesk/<folder>`, exposes entry points via `exports` (no barrel files), and extends
`@helpdesk/typescript-config` (no root `tsconfig.json`). Commit `pnpm-lock.yaml`.

| Path | What | Owner agent |
| --- | --- | --- |
| `apps/api` | Fastify 5 REST API + Socket.IO 4.8 (Redis Streams adapter, connection state recovery) | backend-dev, realtime-dev (`src/realtime/**`) |
| `apps/worker` | BullMQ 6 workers (Job Schedulers): email, rules, automations, SLA, webhooks, AI, retention | backend-dev |
| `apps/web` | Next.js 16 (one app, standalone image): agent app, admin, customer portal, help centre (SSR); Tailwind 4 + shadcn/ui (Radix) | frontend-dev |
| `apps/widget` | Chat widget (Preact + Vite), iframe bundle under 60 KB gzipped | frontend-dev (UI), realtime-dev (client socket) |
| `packages/api-spec` | Zod 4 schemas: source for Fastify validation, the generated OpenAPI 3.1 document (committed) and the client | backend-dev |
| `packages/domain` | Pure domain logic: ticket lifecycle, events, permissions | backend-dev |
| `packages/services` | Use cases and repositories shared by api and worker (tenant transaction, events, outbox) | backend-dev (`src/chat/**` realtime-dev, `src/ai/**` ai-engineer) |
| `packages/db` | Drizzle schema, migrations, RLS policies, seeds | backend-dev (RLS changes need security review) |
| `packages/rules` | Condition/action engine for views, triggers, automations, macros | backend-dev |
| `packages/realtime` | Room auth, message sequencing, presence, routing | realtime-dev |
| `packages/email` | Provider adapter (`sendEmail`, `parseInbound`, `verifyWebhook`) | backend-dev |
| `packages/ai` | LLM gateway, redaction, prompts, budget | ai-engineer |
| `packages/ui`, `packages/i18n` | Shared components; ICU message files (next-intl in web), English only | frontend-dev |
| `e2e/` (workspace `@helpdesk/e2e`), `**/*.test.ts`, `**/*.feature` | Tests | test-engineer (devs may add unit tests) |
| `packages/testing` | Shared test helpers: Testcontainers, factories, two-tenant leak helper, socket clients | test-engineer |
| `evals/` (workspace `@helpdesk/evals`) | AI evaluation set and runner | ai-engineer |
| `packages/typescript-config`, `packages/eslint-config` | Shared tooling config (Oxlint type-aware + slim ESLint 10 for custom rules, Prettier) | devops-engineer |
| `infra/`, `docker-compose*.yml`, `.github/workflows/` | Docker, CI, Cloudflare Tunnel, observability | devops-engineer |
| `docs/adr/`, `docs/architecture/` | Decisions and diagrams | architect |
| `docs/design/**` | Screen specs, mockups, design-system proposals, glossary and design decisions log (DESIGN.md and theme.css change only after Mohsin approves a proposal) | product-designer |
| Competitor and market research (`docs/planning/research/`, committed on `plan/<phase>` by the orchestrator; public) | Dated, sourced findings for product decisions | product-researcher |
| GitHub Issues, milestones, the "Helpdesk build" board | The backlog: one issue per story | orchestrator |
| `docs/backlog/README.md`, `docs/phase.json`, `docs/gates/<gate>.md`, `docs/planning/**` | Planning (on `plan/<phase>`) | orchestrator |
| `docs/stories/<ID>.md` | Story file (copy of the issue body), committed on the story branch | test-engineer |
| `docs/guides/`, `docs/ops/`, `CHANGELOG.md` | Guides and release notes | docs-writer |
| `docs/prd/`, `docs/research/` | Approved PRD and research. The repo copy is the only master: changed only by a PR Mohsin approves (the orchestrator proposes them on `prd/<topic>` branches); no copy is kept in Claude Docs | Mohsin |

Postgres 18 + Drizzle 1.0 (pinned) with full-text search + `pg_trgm`, Valkey 9, Better Auth (TOTP,
Google/Apple linking), SeaweedFS for files locally, Mailpit locally and Postmark (then Amazon SES) for
email, Ollama for AI locally, `grafana/otel-lgtm` + Prometheus for observability, Sentry (EU region,
no PII, never in the widget) for errors. Tests: Vitest 5 + Testcontainers, Playwright + axe. Everything runs with `docker compose up` on the Mac
mini M4 (arm64) and on Linux amd64.

## Non-negotiable rules

1. **One story, one branch, one PR.** Branch `story/<ID>-<slug>` (for example `story/CHT-05a-message-ordering`).
   Never commit to `main`. Never push to `main`. Never force-push. Never use `--no-verify`.
2. **Test first.** Each Gherkin scenario becomes a test tagged with the story ID
   (`describe('@CHT-05 ...')` or a Playwright `@CHT-05` tag) that fails before the code exists.
3. **Green before review.** `pnpm verify` (lint, typecheck, unit, integration, affected e2e, a11y)
   must pass locally before a PR leaves draft. CI must be green before merge.
4. **Tenant isolation is the first requirement.** Every table has `tenant_id` and an RLS policy.
   The API sets `app.tenant_id` per transaction and never connects as a role that bypasses RLS.
   Every story that touches tenant data includes a cross-tenant leak test.
5. **Security review** by the security-reviewer agent for any change under: `packages/db/**/rls*`,
   `packages/db/migrations/**`, `apps/api/src/auth/**`, `apps/api/src/plugins/**`, `apps/api/src/realtime/**`,
   `apps/api/src/routes/inbound/**`, `packages/realtime/**`, `packages/services/src/{chat,privacy}/**`,
   uploads, webhooks, `packages/email/**`, `packages/ai/**`, privacy (PRV) code, or anything that reads or
   writes personal data. Those PRs get the `security` label, and CODEOWNERS requires Mohsin's approval
   (gate G2) before merge.
6. **No secrets in the repo.** Never read, print or commit `.env` or any other `.env*` file, keys or
   tokens. The one exception is `.env.example`: agents write and commit it, with placeholders only.
   Only Mohsin creates and edits the local `.env`, by hand; no agent creates or writes it.
   gitleaks runs in pre-commit and CI.
7. **Demo data only** until gate G4. Seeds use synthetic people (`@example.com`, `+44 7700 900xxx`).
8. **Stay in your lane.** Only edit the paths your agent file lists. If the story needs a change
   elsewhere, stop and tell the orchestrator.
9. **No new dependencies** without saying why in the PR; prefer the platform and existing packages.
   No packages with high or critical advisories.
10. **Ask, don't guess.** If an acceptance criterion is ambiguous, stop and report it. Do not
    reinterpret scope; the orchestrator refines stories.

## Structure

The map is `docs/architecture/repo-structure.md` (approved 9 Dec 2026); copy new modules from
`docs/architecture/templates/`. In short: apps never import apps; imports follow the dependency table
there (enforced by `scripts/check-boundaries.mjs` and the ESLint boundary rules); inside a workspace use
relative imports up to one `../`, otherwise `#src/*`. Files are kebab-case with a role suffix
(`.routes.ts`, `.handlers.ts`, `.repository.ts`, `.job.ts`, `.page.ts`, `.fixture.ts`); use cases are
`<verb>-<noun>.ts`. API requests go route → handler → use case (`packages/services`) → repository.
Vitest tests sit next to the code (`.test.ts`, `.integration.test.ts`); Playwright specs are
`e2e/specs/<epic>/<ID>-<slug>.spec.ts`.

## Coding conventions

- API: REST, contract-first (Zod schemas in `packages/api-spec`, OpenAPI generated, CI fails on drift); RFC 9457 errors; cursor pagination; `Idempotency-Key` on unsafe requests;
  `If-Match` on ticket updates; `snake_case` JSON, UTC ISO 8601.
- Every ticket change is a `ticket_event` with `source` (`agent`, `end_user`, `rule:trigger:<id>`,
  `automation:<id>`, `macro:<id>`, `ai`, `api`, `system`). Side effects go through the outbox, never inline.
- Domain logic lives in `packages/domain` and `packages/rules` as pure functions with unit tests.
- UI strings go through `packages/i18n`; no hard-coded English in components.
- UI follows `docs/design/DESIGN.md` (tokens in `docs/design/theme.css`) and, where one exists, the approved screen spec in `docs/design/specs/`: use their colour, spacing, radius, type and component tokens and never invent new values. If a screen needs something neither covers, stop and ask the orchestrator.
- WCAG 2.2 AA; axe checks in Playwright.
- Logs are structured JSON with request, tenant and user IDs, and never contain message bodies or personal data.

## Commands

```bash
pnpm install
docker compose up -d                      # postgres, valkey, seaweedfs, mailpit, ollama, otel-lgtm, prometheus
pnpm db:migrate && pnpm db:seed:demo
pnpm dev                                  # all apps
pnpm verify                               # lint + typecheck + unit + integration + affected e2e + a11y
pnpm test --filter <pkg> -- -t "@<ID>"    # one story's tests
pnpm e2e --grep @<ID>
pnpm eval                                 # AI evaluation set (ai-engineer)
```

## How work flows

The backlog is GitHub Issues: one issue per story, titled `<ID>: <story title>`, in the phase's
milestone, labelled `story`, `epic:<CODE>`, `agent:<owner>` (plus `security`, `blocked`,
`needs-mohsin` when they apply), and tracked on the "Helpdesk build" project board. Only the
orchestrator creates or edits issues and moves board cards; other agents read the story they are
handed and never close, edit or delete issues. Guide: `docs/guides/github-projects.md`.

The orchestrator works on `plan/<phase>` (phase tracking, gate checklists) and is the only
agent that merges, through `scripts/merge-gate.sh`. For each story: orchestrator refines its issue
against the Definition of Ready → test-engineer creates `story/<ID>-<slug>` from `origin/main`, commits the
story to `docs/stories/<ID>.md` and failing tests → the owning dev agent implements until they pass
and opens a PR → code-reviewer and test-engineer verify every scenario → security-reviewer if rule 5
applies → Mohsin approves `security` PRs on GitHub (G2) → orchestrator merges. Mohsin merges each
`plan/<phase>` PR when he signs the phase gate. Full detail: `.claude/agents/orchestrator.md`.

**Design check for built screens** (Mohsin, 11 Dec 2026). Every story that builds or changes a
screen with an approved spec in `docs/design/specs/` also gets Playwright screenshot tests at 1280
and 375 px, one per state the spec draws, tagged `@<ID>` and `@visual`; test-engineer writes them in
Mode 1 with the other tests. When the last story of a screen spec package is in review, the
orchestrator asks product-designer for a design check: the screenshots at the PR head against the
package's mock-ups, each difference marked accept or fix. Fixes go back through the fix loop on that
PR, or become follow-up issues for stories already merged. Once the designer accepts a screen, its
screenshots become committed baselines, so a later change to an approved screen fails CI until a
reviewed PR updates the baseline on purpose. Baselines are rendered in the Playwright Docker image,
so the Mac mini and CI produce the same pixels.

## Pull requests

Use `.github/pull_request_template.md`. Title `<ID>: <story title>`. The body starts with
`Closes #<issue>` for the story's issue (the merge gate checks it), then a "For Mohsin" section in
plain words (what the PR changes for him, what he approves, the final head commit and the reviews
that name it), maps every scenario to its test file and test name, lists files changed outside the
agent's lane (should be none), states whether the security rule applies, and ends with "Deferred,
and where it is tracked": every item a review, an ADR or Mohsin postponed, each with its issue
number. The owning agent writes the first version; before the orchestrator asks Mohsin for G2 or
runs the merge gate, docs-writer refreshes the body against the head the reviews approved, and the
orchestrator checks both sections are complete (Mohsin, 14 Dec 2026).
