# Repo Structure Blueprint: Helpdesk (pre-build gate)

- Status: **Approved** by Mohsin on 9 December 2026 (all five decisions as recommended). Scaffolding happens in INFRA-03, not in this PR.
- **Changed by ARCH-05 (#212, 10 December 2026), awaiting Mohsin's approval:** chat is a shared inbox of conversations and tickets, not a "chats" area. Every change is listed under "Changes since approval" at the end.
- **Changed by ARCH-06 (11 December 2026), awaiting Mohsin's approval:** the step 2 decisions on sign-in, system emails and jobs (ADR 0005 to 0009 as amended). Every change is listed under "Changes since approval (ARCH-06)" at the end.
- **Changed by ARCH-08 (15 December 2026), awaiting Mohsin's approval:** the architect's answers of 15 December 2026 on the step 2 infrastructure stories. Every change is listed under "Changes since approval (ARCH-08)" at the end. Rows 6 and 7 there were added on 17 December 2026 (two files in `packages/db/src/`, asked by TEN-02).
- Date: 9 December 2026 · Author: architect, with every agent role
- Living copy: [Claude Doc](https://claude.ai/artifact/UVADnrxyA3TDpFCPYtvDj4)

## Summary

Every agent builds into one map: feature folders inside each app, a strict layering of shared packages, and tests that sit next to the code they prove, with Playwright specs grouped by PRD epic. This is the architect's proposal, made with input from all nine other agent roles. Nothing is scaffolded, moved or renamed until Mohsin approves it.

The INFRA-01 skeleton on `main` already has the right top level (`apps/`, `packages/`, `infra/`, `docs/`, `scripts/`, `tests/`). This plan keeps every path that CLAUDE.md, the agent files and CODEOWNERS already name. It adds four things:

1. **Feature folders inside apps**, with a fixed file pattern per layer (routes, handlers, use cases, repositories, jobs).
2. **Two new workspaces:** `packages/services` holds the use cases and repositories that api and worker share, and `packages/testing` holds the shared Testcontainers and factory helpers.
3. **`e2e/` and `evals/` become workspaces**, so each has its own `package.json` and `tsconfig.json` like every other workspace.
4. **Import rules enforced by a lint check**, written as ESLint `no-restricted-imports` in the slim ESLint layer, with no new dependency.

**How to read it.** Sections 3 and 4 are the map. Section 5 lists the templates in the draft PR. Sections 8 and 9 hold the proposed changes and the five decisions that need Mohsin's answer.

**Timing.** INFRA-01 merged before this plan existed, so this gate now sits before INFRA-02b and the ARCH stories, which are the first to create folders inside the apps and packages.

## Sources and how they shaped the plan

The agreed stack wins over every article: `docs/adr/0001-tech-stack.md`, CLAUDE.md, BUILD-PLAN.md and PRD sections 14 to 18 and Appendix A. Section 7 lists each place where an article was not followed.

| Source | What it recommends | What the plan takes from it |
| --- | --- | --- |
| [A Clean Frontend Folder Structure](https://dev.to/yasirawan4831/a-clean-frontend-folder-structure-every-developer-should-know-4j81) | `src/` split by type: api, assets, components, context, data, hooks, pages, redux, services, utils. One job per folder; UI kept apart from logic; API calls in one place. | Each folder keeps one job, pages stay apart from components, and all API calls go through one client. The type split moves inside each feature folder, because the agent app alone has 15 or more features. |
| [Production-level directory setup for backend](https://www.geeksforgeeks.org/blogs/production-level-directory-setup-for-backend/) | `src/` with db, model, middleware, route, controller, util, plus server.js, index.js, constant.js and `.env`. | The layers route, controller (our handler), middleware (our Fastify plugin), model (our Drizzle schema), util, a separate start file and app builder, and secrets only in `.env`. Business logic moves out of controllers into use cases. |
| [Playwright TypeScript project structure 2026](https://qatribe.in/playwright-typescript-project-structure-2026/) | config per environment, data with factories, fixtures merged in one `index.ts`, auth state saved once, pages, reports, tests by feature, tags in titles. | Almost all of it: one fixture entry point, page objects without assertions, a setup project that saves storage state, `E2E_ENV` config, reports kept out of git and uploaded by CI. |
| [Playwright framework structure for scalability](https://medium.com/@divyakandpal93/playwright-test-framework-structure-best-practices-for-scalability-eddf6232593d) | tests, pages, utils, fixtures, data; storageState reuse; tags with `--grep`; parallel workers. | Page objects injected through fixtures, shared helpers in `utils/`, tag filtering. |
| [Organizing Playwright tests effectively](https://dev.to/playwright/organizing-playwright-tests-effectively-2hi0) | Folders by feature and by login state; tags in test options; `test.step`; custom annotations linking to issues. | Specs grouped by epic, tags passed through the `tag` option, `test.step` for each Given, When and Then, and an `issue` annotation that links each spec to its GitHub issue. |
| [Playwright best practices](https://playwright.dev/docs/best-practices) | Role and label locators, web-first assertions, isolated tests, setup-project auth, mock third parties, traces on first retry, `no-floating-promises`. | All of it is a rule in the test templates. `no-floating-promises` is already on in Oxlint. |

Repo inputs read: CLAUDE.md, BUILD-PLAN.md, ADR 0001, the 11 agent files, CODEOWNERS, `scripts/verify.sh` and `scripts/e2e.sh`, `turbo.json`, the ESLint and Oxlint configs, DESIGN.md and `theme.css`, PRD sections 14 to 18 and Appendix A, open PRs #142 and #143, and issues #10 to #12 and #112 to #141.

## Annotated folder tree

The tree below goes down to folder level, with one line per folder. `<area>`, `<feature>` and `<aggregate>` stand for one folder per resource or feature, listed in section 6. Folders marked NEW do not exist in any agreed document yet.

```text
helpdesk/
├── apps/                                   Runnable things only. An app never imports another app.
│   ├── api/                                Fastify 5 REST API + Socket.IO server (one process)
│   │   ├── Dockerfile                      Multi-arch image (devops)
│   │   └── src/
│   │       ├── server.ts                   Starts the process: listen, signals, graceful shutdown
│   │       ├── app.ts                      buildApp(): registers plugins and routes; tests use app.inject()
│   │       ├── config/                     env.ts (Zod-parsed env, fails fast), constants.ts
│   │       ├── plugins/                    Fastify plugins = the article's middleware: tenant-context, db, errors (RFC 9457), rate-limit, origin-check, idempotency, etag, csrf, cache-control, security-headers
│   │       ├── auth/                       Better Auth wiring, the AuthPort implementation (ADR 0005 K6), session and visitor-JWT hooks (onRequest, ADR 0008 E3), requireCapability() guard (security lane, CODEOWNERS)
│   │       ├── routes/                     One folder per API resource from PRD section 15
│   │       │   └── <area>/                 <area>.routes.ts, <area>.handlers.ts, <area>.integration.test.ts
│   │       ├── realtime/                   Socket.IO attach, auth middleware, gateways/<namespace>.gateway.ts (realtime lane)
│   │       └── observability/              logger.ts (Fastify's pino, redaction paths), otel.ts, sentry.ts
│   ├── worker/                             BullMQ 6 workers and Job Schedulers
│   │   ├── Dockerfile
│   │   └── src/
│   │       ├── main.ts                     Starts every worker, graceful shutdown
│   │       ├── config/                     env.ts
│   │       ├── queues/                     <queue>.queue.ts: queue name, payload schema, Valkey connection
│   │       │   └── tenant-job.ts           The tenant-job wrapper: checks data.tenantId, opens withTenant, passes only tx to the handler, then runs afterCommit with no database handle (ADR 0006 J5; TEN-02)
│   │       ├── commands/                   Runs started by hand, never on a schedule; each starts one job that is declared like any other (first: rotate-two-factor-key.ts, IAM-02b)
│   │       ├── schedulers/                 Job Scheduler registrations: outbox-sweep, sla-tick, automations, retention, auth-cleanup; the system jobs are the frozen list SYSTEM_JOBS (ADR 0006 J6)
│   │       ├── outbox/                     Relay that drains outbox_event and enqueues jobs
│   │       ├── jobs/                       One folder per area, one file per job; each is a tenant job or a system job (ADR 0006 J5, J6)
│   │       │   └── <area>/                 <name>.job.ts + <name>.job.integration.test.ts
│   │       └── observability/              logger.ts, otel.ts, sentry.ts
│   ├── web/                                Next.js 16.5: agent app, admin, portal, help centre, web form
│   │   ├── Dockerfile                      Standalone output image
│   │   ├── public/                         Static files served as-is: favicons, og images, robots.txt
│   │   └── src/
│   │       ├── app/                        Routes only (the article's pages): thin page.tsx and layout.tsx files
│   │       │   ├── (auth)/                 sign-in, reset, 2FA
│   │       │   ├── (agent)/agent/          inbox (the shared inbox: chats and tickets in one list, WS-09), conversations/[id], tickets/[number], views (client components fed by Socket.IO)
│   │       │   ├── (admin)/admin/          Settings: groups, fields, rules, SLA, KB, webhooks, privacy
│   │       │   ├── (portal)/portal/        Customer requests, profile, security, linked accounts
│   │       │   └── (help)/hc/[locale]/     Help centre (SSR, canonical + hreflang) and the web form
│   │       ├── features/                   Feature slices; each owns its UI and data access
│   │       │   └── <feature>/              components/, hooks/, api/ (TanStack Query over the generated client), forms/, <feature>.types.ts
│   │       ├── components/                 App-wide composites: app shell, nav, page header. Primitives come from @helpdesk/ui
│   │       ├── hooks/                      Cross-feature hooks: use-hotkeys, use-media-query
│   │       ├── providers/                  Client providers (the article's context): Query, Intl, Socket, Theme
│   │       ├── lib/                        api-client.ts, query-client.ts, env.ts, session.server.ts, i18n/
│   │       │   └── socket/                 Agent-side Socket.IO client (realtime lane)
│   │       ├── styles/                     globals.css: @import "@helpdesk/ui/theme.css" + app-level layers
│   │       ├── assets/                     Images and SVGs imported by components
│   │       └── utils/                      Pure helpers with no strings or business rules
│   └── widget/                             Chat widget: Preact + Vite 8, under 60 KB gzipped, inside an iframe
│       ├── index.html                      Dev harness host page
│       ├── vite.config.ts
│       └── src/
│           ├── loader/                     loader.ts: the host-page snippet that creates the iframe (no framework)
│           ├── frame/                      main.tsx: the iframe app entry and root component
│           ├── features/                   launcher/, prechat/ (optional form, off by default), conversation/, attachments/, rating/, transcript/, offline-form/
│           ├── components/                 Widget-only Preact primitives (never @helpdesk/ui React components)
│           ├── hooks/
│           ├── api/                        fetch calls typed from @helpdesk/api-spec (types only)
│           ├── socket/                     Visitor Socket.IO client, replay by seq (realtime lane)
│           ├── i18n/                       Loads widget messages from @helpdesk/i18n through the small formatter
│           ├── styles/                     widget.css: imports the theme tokens
│           └── utils/
├── packages/                               Shared code and tooling. Imported by package name through "exports".
│   ├── domain/                             Pure domain logic, no I/O: ticket lifecycle, statuses, permissions, events
│   │   └── src/<aggregate>/                lifecycle.ts, <aggregate>.types.ts, <name>.test.ts beside each file
│   ├── api-spec/                           The contract: Zod 4 schemas, generated OpenAPI 3.1 and client
│   │   ├── openapi.json                    Generated and committed; CI fails on drift
│   │   └── src/
│   │       ├── schemas/                    <resource>.schema.ts, wire format (snake_case): operations, conventions, capabilities; rule-conditions and rule-actions JSON (RUL-01)
│   │       ├── rules/                      The spec lint, lintSpec (ADR 0008)
│   │       ├── fastify/                    registerContract and the RFC 9457 error handler (ADR 0008)
│   │       ├── public-operations/          The named public list (security-reviewed; IAM-05 tests against it)
│   │       ├── events/                     Stored event shapes: ticket_event payload and free_text, outbox and webhook payloads (resource.action), audit actions
│   │       ├── problems/                   RFC 9457 problem types and error codes
│   │       ├── client/                     Generated typed client (do not edit)
│   │       └── generate/                   Script that writes openapi.json and the client
│   ├── rules/                              Pure condition and action engine
│   │   └── src/                            conditions/, actions/, placeholders/, evaluate.ts, preview.ts
│   ├── services/                           NEW. Use cases and repositories shared by api and worker
│   │   └── src/<aggregate>/                <verb>-<noun>.ts use cases, <aggregate>.repository.ts, tests beside; identity/ also holds auth-port.ts, the port apps/api implements (ADR 0005 K6)
│   ├── db/                                 Drizzle schema, migrations, RLS, seeds (all security-reviewed)
│   │   ├── migrations/                     NNNN_<slug>.sql + NNNN_<slug>.down.sql, hand-written SQL incl. RLS (ADR 0002); never edited after merge; from 0015 written from templates/migration.md
│   │   ├── seeds/
│   │   │   ├── demo/                       Synthetic demo tenant for pnpm db:seed:demo (TEN-04)
│   │   │   └── test/                       Test seeds (test-engineer lane)
│   │   └── src/
│   │       ├── schema/                     <area>.ts typed mirror of the SQL, columns only: tenancy, identity, auth, tickets, conversations, rules, sla, kb, integrations, email, privacy, audit, ai, outbox
│   │       ├── client.ts                   Pool and Drizzle instance as the app role (never BYPASSRLS)
│   │       ├── tenant.ts                   withTenant(): transaction-local app.tenant_id
│   │       ├── tenant-registry.ts          resolveTenantBySubdomain(), listTenants(): the only reads of the global tenant table outside withTenant (TEN-02; TEN-01 swaps their SQL for the definer functions of ADR 0002)
│   │       ├── error-serializer.ts         The err serialiser and the logMethod hook both loggers use: an error keeps its message only when all of it was examined and no database error was found, and every other error is logged by an allow-list and nothing else (ADR 0008 N3, TEN-02); imports no logger
│   │       └── rls.integration.test.ts     Fitness test: every tenant table has RLS enabled, forced and a policy
│   ├── realtime/                           Chat protocol and server logic
│   │   └── src/
│   │       ├── protocol/                   Browser-safe: event names, payload types (no room names: clients never build one, ADR 0009)
│   │       ├── client/                     Browser-safe, framework-free: seq gap detection, replay, ack timeouts
│   │       └── server/                     Room names, room auth and the room publishers for the API and the worker (rooms/, auth/, ADR 0009, ADR 0010), payload validators, presence (presence/: Valkey leases and the tick's decisions, ADR 0011), recovery checks. Message sequencing and chat routing are SQL in services/src/chat (ADR 0014, ADR 0015)
│   ├── email/                              Provider adapter: sendEmail, parseInbound, verifyWebhook
│   │   └── src/                            adapter.ts, providers/postmark/, providers/smtp/ (Mailpit), threading/, templates/ (email wording lives here: email may not import i18n)
│   ├── ai/                                 LLM gateway; the only package that imports a model SDK
│   │   ├── prompts/                        <prompt-id>/v<N>.md, versioned, never edited after merge
│   │   └── src/                            gateway/, providers/ (anthropic, ollama), redaction/, budget/, prompts/registry.ts, features/
│   ├── ui/                                 shadcn/ui on Radix, owned by us (React only)
│   │   └── src/
│   │       ├── components/                 <name>.tsx primitives as shadcn writes them (button, dialog, ...)
│   │       ├── patterns/                   Composites named in DESIGN.md (ticket row, conversation bubble, ...)
│   │       ├── styles/theme.css            Copy of docs/design/theme.css; a check fails if they differ
│   │       └── lib/cn.ts
│   ├── i18n/                               ICU messages (English only), next-intl config, widget formatter
│   │   ├── messages/en/                    <surface>.json: common, agent, admin, portal, help, widget, email (email.json is unused while email may not import i18n; wording is in packages/email/src/templates/)
│   │   └── src/                            format.ts (widget), keys.ts (typed keys)
│   ├── testing/                            NEW. Shared test helpers (test-engineer lane, devDependency only)
│   │   └── src/                            containers/ (Postgres 18, Valkey 9), factories/, tenancy/ (two-tenant leak helper), realtime/ (socket clients), clock.ts
│   ├── typescript-config/                  base.json, node.json, plus web.json and preact.json when needed
│   └── eslint-config/                      Oxlint config + slim ESLint layer: no-barrel, no-hard-coded-strings, boundaries
├── e2e/                                    Playwright 1.65 + axe; becomes the @helpdesk/e2e workspace
│   ├── playwright.config.ts                Projects: setup, chromium, firefox, webkit, mobile; reporters
│   ├── config/                             env.ts: reads E2E_ENV (local, ci, demo); no secrets
│   ├── setup/                              auth.setup.ts (saves storage state per role), seed.setup.ts (two tenants)
│   ├── .auth/                              Saved storage state, gitignored
│   ├── fixtures/                           test.ts (the only import for specs), pages, api, tenants, axe, chat fixtures
│   ├── pages/                              Page objects by surface: agent/, admin/, portal/, help/, widget/, components/
│   ├── data/                               e2e-only builders; shared factories come from @helpdesk/testing
│   ├── specs/                              One folder per PRD epic; <ID>-<slug>.spec.ts
│   │   ├── ten/ iam/ tkt/ ws/ eml/ web/ cht/ adm/ rul/ sla/ kb/ ai/ int/ prv/ rpt/
│   │   ├── a11y/                           Cross-cutting axe sweep of every screen (A11Y-05)
│   │   └── smoke/                          @smoke: the G1 demo-script checks on the Mac mini
│   ├── utils/                              mailpit.ts (read sent mail), clock.ts, network mocks
│   └── reports/                            HTML and JUnit output, gitignored, uploaded by CI
├── evals/                                  AI evaluation set; becomes the @helpdesk/evals workspace
│   ├── cases/<feature>/                    <case-id>.json: input, expected properties, tags (injection, language)
│   ├── bars.json                           AI-05 pass bars per feature
│   ├── runner/                             run.ts: runs cases through the gateway against Claude and Ollama
│   └── reports/                            Run output, gitignored; summary pasted into the PR
├── tests/                                  Tests that belong to no workspace
│   ├── infra/                              Stack and CI checks (INFRA-01, INFRA-02a)
│   └── perf/                               k6 scripts for @perf scenarios and the QA-04 load test (P6)
├── infra/                                  Everything that runs around the apps (devops)
│   ├── postgres/                           Init SQL: app role without BYPASSRLS, migrator role
│   ├── otel-lgtm/                          Collector, dashboards and Prometheus config for grafana/otel-lgtm
│   ├── grafana/dashboards/                 Build-spend and app dashboards (JSON)
│   ├── observability/                      Budget-hook Prometheus scrape
│   ├── backup/                             Nightly encrypted pg_dump and restore (SEC-09)
│   ├── seaweedfs/                          S3 gateway config
│   ├── edge/                               NEW (ARCH-08). The edge, locally and on the demo: one port, /api/v1, /socket.io/, /healthz and /readyz to the api, the rest to web (ADR 0008 E9); what it runs waits for Mohsin
│   └── tunnel/                             cloudflared config: one rule that hands the product's host names to the edge, then the 404 catch-all; no split by path (ADR 0008 E9.4, corrected 15 Dec 2026); credentials mounted, never committed
├── scripts/                                verify.sh, e2e.sh, merge-gate.sh, check-boundaries.mjs, check-tokens.mjs
├── docs/
│   ├── adr/                                NNNN-<slug>.md + TEMPLATE.md (architect)
│   ├── architecture/                       C4 diagrams in Mermaid, repo-structure.md (this plan), templates/
│   ├── prd/ research/                      Exported from Claude Docs (Mohsin)
│   ├── design/                             DESIGN.md and theme.css, the token source
│   ├── stories/                            <ID>.md story files + TEMPLATE.md
│   ├── gates/  backlog/                    Gate checklists and phase planning (orchestrator)
│   ├── guides/                             How-tos: tenant setup, admin, GitHub projects (docs-writer)
│   └── ops/                                Runbooks: local stack, backup and restore, tunnel, incidents
├── .github/                                workflows/, CODEOWNERS, pull_request_template.md, ISSUE_TEMPLATE/
├── docker-compose.yml                      The whole local stack
├── .env.example                            Placeholders only; real .env is gitignored
└── CLAUDE.md  BUILD-PLAN.md  README.md  CHANGELOG.md  renovate.json  turbo.json  pnpm-workspace.yaml
```

## Each role's layer

Each role below sets the rules for its own part of the tree. The architect reviewed every layer against the dependency rules in section 4.

### Architect: the monorepo and its seams

- **Workspaces.** `apps/*`, `packages/*`, `e2e` and `evals`. Every workspace is named `@helpdesk/<folder>`, extends `@helpdesk/typescript-config`, and exposes entry points through `exports` subpaths, with no barrel files. `tests/` and `infra/` are not workspaces.
- **Imports across workspaces** use the package name and an `exports` subpath, for example `@helpdesk/domain/ticket/lifecycle`. Relative paths never cross a workspace.
- **Imports inside a workspace** use relative paths up to one `../`. Anything further uses the Node subpath import `#src/*`, declared once in each `package.json` `imports` field. It works the same in Node, Vite, Next.js and `tsc`, without `tsconfig` paths. The architect checks this on Next.js 16.5 in INFRA-02b before agents rely on it (decision D5).
- **Shared contracts** live in `@helpdesk/api-spec`, which holds the wire schemas, events, problem types, rule JSON and the generated client. **Shared domain types** live in `@helpdesk/domain`. **Realtime event types** live in `@helpdesk/realtime/protocol`.
- **Naming.** Files and folders use kebab-case. A file's role is its suffix: `.routes.ts`, `.handlers.ts`, `.repository.ts`, `.job.ts`, `.queue.ts`, `.schema.ts`, `.gateway.ts`, `.page.ts`, `.fixture.ts`. Use cases are named `<verb>-<noun>.ts`. Components are `kebab-case.tsx` exporting a PascalCase component, which is shadcn's convention. Hooks are `use-<thing>.ts`. Tests are `.test.ts` (Vitest unit), `.integration.test.ts` (Testcontainers), `.realtime.test.ts` (two API processes) and `.spec.ts` (Playwright only).

### Frontend-dev: web and widget

- `app/` holds routes and nothing else. A `page.tsx` reads params, checks the session on the server and renders one feature component.
- `features/<feature>/` holds everything one product area needs: `components/`, `hooks/`, `api/` (TanStack Query hooks over the generated client), and `forms/` (React Hook Form with schemas from `api-spec`). A feature may import `components/`, `hooks/`, `lib/` and `utils/`, but not another feature. Shared needs move up into `components/` or `hooks/`.
- There is no `store/` or Redux. Server state lives in TanStack Query, and UI state in React state and the providers in `providers/`.
- **Design tokens** flow in one direction: `docs/design/theme.css` is copied to `packages/ui/src/styles/theme.css`, `scripts/check-tokens.mjs` fails `pnpm verify` if the two differ, and web and widget `@import` the copy. Tailwind 4 reads them through `@theme` in CSS. Components never contain raw colour, spacing or radius values.
- The widget is Preact. It may import `@helpdesk/i18n`, `@helpdesk/realtime/protocol` and `/client`, the theme CSS, and **types only** from `@helpdesk/api-spec`. It never imports `@helpdesk/ui` (React and Radix) or Zod at runtime, which keeps it under 60 KB. The loader is a separate tiny entry that does not run inside the iframe.

### Backend-dev: API, worker and shared packages

- A request passes through four layers: **route** (`<area>.routes.ts`: one `registerContract` call that maps each `operationId` to its handler; path, schemas and capability come from `api-spec`, never retyped, ADR 0008), **handler** (`<area>.handlers.ts`: maps the request to a use-case call and the result to a response, with no SQL and no rules), **use case** (`packages/services`: opens `withTenant`, calls `domain` and `rules`, writes `ticket_event` and outbox) and **repository** (`<aggregate>.repository.ts`: Drizzle queries only, never `select *`).
- **Why `packages/services`.** Worker jobs need the same use cases as the API. Automations update tickets, inbound email creates them, and erasure redacts them. Apps cannot import each other, so the shared layer needs its own package (decision D1).
- **Errors.** Use cases throw `ProblemError` with a code from `PROBLEM_TYPES`, both defined in `api-spec/src/problems` (ADR 0008). The `errors` plugin is the only place that turns them into RFC 9457 responses, and it logs unknown errors once with the request, tenant and user IDs.
- **Logging.** Fastify's built-in pino logger with OpenTelemetry trace IDs. Redaction paths are set in `observability/logger.ts`, and message bodies, emails and tokens are never logged. Both loggers take their `err` serialiser and their `logMethod` hook from `@helpdesk/db/error-serializer` (TEN-02; added 17 December 2026): apps cannot import each other, and `apps/api` may not import `drizzle-orm` (the dependency table), whose query error the serialiser must recognise. Their rule: an error keeps its message only when the serialiser examined all of it and found no database error; every other error is logged by an allow-list and nothing else, and the hook keeps an error's text out of the line's own text. ADR 0008 N3 has the list, the conditions and the test, and each logger registers the serialiser for the keys `err` and `error` (corrected 17 December 2026: the rule was a list of fields to drop; corrected again that day: it looked only at the `cause` chain and had no hook). An error is passed to a logger only as the first argument or under the key `err` or `error`. Both are pure functions and `packages/db` gains no logging dependency.
- **Migrations** are numbered SQL files in `packages/db/migrations`, written expand-then-contract and never edited after merge. From `0015` each one is copied from `docs/architecture/templates/migration.md` (ADR 0002, "Migrations under forced RLS") and checked by `pnpm --filter @helpdesk/db lint:migrations`. **Seeds** are split into `demo/` (TEN-04) and `test/`.
- **Jobs:** one file per job in `apps/worker/src/jobs/<area>/`. Each job parses its payload with the queue's schema, runs one use case, and is idempotent by job ID. A job is a tenant job, which the wrapper refuses to run without a tenant ID, or a system job on the frozen list `SYSTEM_JOBS`, which reaches data only through `forEachTenant` (ADR 0006 J5, J6).

### Realtime-dev: chat, presence and sockets

- `packages/realtime` has three entry points. `protocol` and `client` are browser-safe and import nothing from `server`. `server` holds room auth, the room publishers and presence (ADR 0011). The two per-conversation numbers are given by SQL inside the chat use case, so they live in `packages/services/src/chat/` (ADR 0014): `server` may not import `services`. Chat routing lives there too, for the same reason: the queue and the offers are rows, and there is no Lua script (ADR 0015).
- `apps/api/src/realtime/` only attaches Socket.IO to Fastify and wires gateways to `@helpdesk/realtime/server` and to chat use cases in `packages/services/src/chat`. It never imports `routes/`, and routes never import it. Both meet only through services and the outbox, which keeps the gateway replaceable.
- The routing worker (CHT-04) lives in `apps/worker/src/jobs/chat-routing/` and moves into the realtime lane. It holds the routing pass, the offer alarm and the 10-second `chat-tick` (ADR 0011, ADR 0015); the decisions themselves are use cases in `packages/services/src/chat/`.
- The jobs that turn outbox events into socket events, and that disconnect the sockets of a revoked session, live in `apps/worker/src/jobs/realtime/` (ADR 0010). Proposed for the realtime lane; until Mohsin adds the lane line they belong to backend-dev like the rest of `apps/worker`.

### AI-engineer: prompts, gateway and evals

- `packages/ai/src/gateway` is the only place that calls a model. Providers sit behind it in `providers/`, and redaction and budget checks run before every call.
- **Prompt versioning.** A prompt is `packages/ai/prompts/<prompt-id>/v<N>.md`, with front matter for model, max tokens and output schema. A change is a new file `v<N+1>`, never an edit. `src/prompts/registry.ts` pins the active version per feature, `ai_call_log.template_version` records it, and switching the pin requires a passing `pnpm eval`.
- **Evals** live in `evals/cases/<feature>/` as JSON cases with tags such as `injection` and `language`, scored against `evals/bars.json`, which holds the AI-05 bars.
- AI routes are `apps/api/src/routes/ai/` and AI jobs are `apps/worker/src/jobs/ai/`. Both call `@helpdesk/ai` through use cases in services.

### Test-engineer: Vitest and Playwright

- **Vitest tests sit next to the code**, not in a mirrored tree. The lane rule already says so, Turborepo's `src/**` inputs then re-run the right tests, and an agent finds the test without a map. Integration tests use the `.integration.test.ts` suffix, which the existing scripts already split on.
- **Testcontainers** start once per Vitest worker through `@helpdesk/testing/containers`: Postgres 18 with migrations applied as a non-superuser owner; tests connect as the app role (RLS on), plus Valkey 9 (corrected 15 Dec 2026: this said "applied as the app role"; the migration login is the owner, ADR 0002). Data is truncated between tests. `@helpdesk/testing/tenancy` gives every leak test two tenants and a helper that asserts tenant B gets nothing.
- **Playwright** has one config in `e2e/`. A `setup` project seeds two tenants and saves storage state per role and tenant into `e2e/.auth/`. Specs import `test` and `expect` only from `e2e/fixtures/test.ts`. Page objects hold locators and actions, never assertions. Chat specs use the `chat` fixture, which opens an agent context and a customer context.
- **Tags.** Every test carries `@<ID>` and exactly one PRD level tag (`@unit`, `@api`, `@worker`, `@realtime`, `@ui`, `@eval`), plus `@a11y`, `@perf` or `@security` where they apply. `@smoke` marks the few specs in the G1 demo script. There is no `@regression` tag (decision D3).
- **Environments.** `E2E_ENV` is `local` (compose on the Mac mini), `ci` or `demo` (Cloudflare Tunnel, read-only checks). Traces are kept on the first retry, and reports go to `e2e/reports/` as CI artifacts.
- **Mapping.** Every PRD epic has a spec folder under `e2e/specs/`, and its Vitest tests sit in the folders listed in section 6.

### DevOps-engineer: CI, Docker, infra and env

- One `Dockerfile` per app inside the app folder, multi-arch, running as a non-root user. `docker-compose.yml` stays at the root, and everything it mounts lives in `infra/<service>/`, matching the layout in PR #143.
- `.github/workflows/` keeps one required check, `verify`. New checks become steps of `pnpm verify`: `check-boundaries` and `check-tokens`.
- **Env.** One root `.env.example` with placeholders, grouped by app. Each app parses its env once in `config/env.ts`, and nothing else reads `process.env`. Only `NEXT_PUBLIC_*` reaches the browser, and it never holds a secret.
- Renovate is the only dependency updater. There is no `.github/dependabot.yml`, and Dependabot security alerts stay on in GitHub settings.
- `pnpm-workspace.yaml` adds `e2e` and `evals`, and `scripts/e2e.sh` then sees e2e changes through `turbo --affected`.

### Security-reviewer: secrets and boundaries

- **Secrets never appear** in committed files, logs, Sentry events, `NEXT_PUBLIC_*` variables, the widget bundle, prompts, eval cases, fixtures, Playwright traces or `e2e/.auth/`. They come only from `.env` and CI secrets, read once in `config/env.ts`.
- **Auth boundary.** Only `apps/api/src/auth/` talks to Better Auth; `packages/services` reaches it through `AuthPort` (ADR 0005 K6). Routes get the session and capabilities from `onRequest` hooks, before the body is parsed (ADR 0008 E3). Capability checks call `domain/permissions` (pure), and RLS in `packages/db` is the backstop.
- **CODEOWNERS** must cover everything rule 5 names. The current file misses `apps/api/src/routes/inbound/` (provider webhooks), `apps/api/src/plugins/` (tenant context, CSRF, rate limits), `apps/api/src/routes/ai/`, `apps/worker/src/jobs/ai/`, `apps/worker/src/jobs/email/`, `packages/services/src/privacy/`, `infra/tunnel/` and `.env.example`. The proposed list is in section 8.

### Docs-writer: docs and READMEs

- The `docs/` layout stays as it is (tree above), and `docs/architecture/` gains `repo-structure.md` and `templates/`.
- Every app and package gets a short README with five headings: what it is, what may import it, how to run its tests, its owner lane, and links to its ADRs. Each package README is created by the first story that adds code to that package.

## Dependency rules

Imports run one way: apps depend on services, services depend on the pure packages, and pure packages depend on nothing with I/O. The table is the rule. Three checks enforce it, and none of them adds a dependency.

| Workspace or entry point | May import (internal) | Must never import |
| --- | --- | --- |
| `domain` | nothing internal (Zod only) | any other workspace, any I/O library |
| `api-spec` | `domain` | everything else |
| `rules` | `domain`, `api-spec` | `db`, `services`, any app |
| `i18n` | nothing internal | everything |
| `ui` | `i18n` | `api-spec` runtime, `domain`, `db`, `services` |
| `realtime/protocol` | `api-spec` (types only) | `realtime/server`, `socket.io` server |
| `realtime/client` | `realtime/protocol` | `realtime/server`, `db`, any Node-only module |
| `realtime/server` | `realtime/protocol`, `domain`, `db` | `services`, any app, `ui` |
| `db` | `domain` (enum values only) | `services`, `rules`, any app |
| `email` | `domain` (types only) | `db`, `services`, any app |
| `ai` | `domain` (types only) | `db`, `services`, any app; only `ai` may import a model SDK |
| `services` | `domain`, `rules`, `api-spec`, `db`, `email`, `ai`, `realtime/protocol` | `realtime/server`, any app, `ui` |
| `testing` | any package | imported only by test files and `e2e` |
| `apps/api` | all packages except `ui` and `testing` | other apps; `drizzle-orm` outside `services` and `db` |
| `apps/worker` | all packages except `ui` and `testing` | other apps |
| `apps/web` | `api-spec` (client, schemas), `ui`, `i18n`, `domain`, `realtime/protocol`, `realtime/client` | `db`, `services`, `email`, `ai`, `rules`, `realtime/server` |
| `apps/widget` | `i18n`, `realtime/protocol`, `realtime/client`, `api-spec` (types only) | `ui`, `domain`, Zod at runtime, anything React-only |
| `e2e` | `testing`, `api-spec` (client), `realtime/protocol` | any app's `src/` |
| `evals` | `ai`, `testing` | `db`, `services`, any app |

**Rules inside a workspace:**

- In `apps/api`, `routes/` and `realtime/` never import each other, and handlers never import `drizzle-orm`.
- In `apps/web`, a feature never imports another feature, and a `'use client'` file never imports a `*.server.ts` file.
- Only `apps/api/src/auth/` imports `better-auth`, and only `apps/worker` imports `bullmq`.
- Only `apps/api/src/realtime/` and `realtime/server` import `socket.io`, only `realtime/client` imports `socket.io-client`, and only `realtime/server` imports `@socket.io/redis-streams-emitter` (ADR 0010).
- Only `email/providers/*` imports a provider SDK.

**How it is enforced:**

1. **`scripts/check-boundaries.mjs`** (devops) reads each workspace's `package.json` dependencies and fails if one is not allowed by `packages/eslint-config/boundaries.json`, which is the table above as data. pnpm's strict `node_modules` then makes an undeclared import fail to resolve, so the package-level rule cannot be bypassed.
2. **ESLint `no-restricted-imports`** (built into ESLint 10) in the slim layer covers the subpath and in-workspace rules. One override block per glob, generated from the same `boundaries.json`. The template is `docs/architecture/templates/lint-boundaries.md`.
3. **Oxlint `import/no-cycle`** is already on.

`eslint-plugin-boundaries`, which the prompt named, does the same job with richer error messages. It is a new dependency, though, so under ADR 0001 it needs an ADR. The plan recommends the built-in route (decision D2).

## Templates

The draft PR adds 12 templates under `docs/architecture/templates/`. They are written as Markdown, so Oxlint, ESLint and Prettier don't pick them up as `.ts` files before the packages they import exist. Each one names its target path, its test file and its rules, then gives code with the exact import style and the annotation rule: a file header, TSDoc on every export, and comments that say why.

| Template | Target path | Shows |
| --- | --- | --- |
| Component | `apps/web/src/features/<feature>/components/<name>.tsx` | `@helpdesk/ui` primitive, `next-intl` string, accessible status; the TanStack Query hook beside it |
| API route and handler | `apps/api/src/routes/<area>/<area>.routes.ts`, `.handlers.ts` | `registerContract` from `api-spec` (ADR 0008), typed `ContractHandler`, `If-Match`; the handler calls a use case and nothing else |
| Use case | `packages/services/src/<aggregate>/<verb>-<noun>.ts` | `withTenant`, pure domain and rules calls, `ticket_event` with `source`, outbox |
| Repository | `packages/services/src/<aggregate>/<aggregate>.repository.ts` | Drizzle with explicit columns, row lock, cursor pagination, tenant transaction only |
| Queue and job | `apps/worker/src/queues/<queue>.queue.ts`, `jobs/<area>/<name>.job.ts` | BullMQ 6 queue with a Zod payload, idempotent job, Job Scheduler note |
| Vitest unit and integration | `<file>.test.ts`, `<area>.integration.test.ts` | `@ID` describe, level tag per test, Scenario Outline as `it.each`, Testcontainers stack, cross-tenant 404 plus database check |
| Playwright spec | `e2e/specs/<epic>/<ID>-<slug>.spec.ts` | `tag` and `issue` annotation, `test.step` per Given, When and Then, the chat fixture, an axe check |
| Page object | `e2e/pages/<surface>/<name>.page.ts` | Role and label locators, user-action methods, no assertions |
| Fixtures | `e2e/fixtures/test.ts`, `<name>.fixture.ts` | `mergeTests` single import, two-context chat fixture, axe fixture with WCAG 2.2 AA tags |
| ADR | `docs/adr/NNNN-<slug>.md` | Context, two or more options, decision, consequences, fitness check, revisit signal |
| Lint boundaries | `packages/eslint-config/boundaries.json` and the ESLint layer | The dependency table as data, plus the `no-restricted-imports` blocks |
| Package README | `apps/<app>/README.md`, `packages/<pkg>/README.md` | Imports, tests, owner and ADR links in under 40 lines |

Where an ARCH story hasn't yet made a library-level choice, such as the Fastify Zod type provider or the generated client's shape, the template marks it in a comment instead of guessing.

## PRD epics mapped to folders and owners

Every epic has a home in each layer it touches and a Playwright folder. Vitest tests sit next to the code in the folders listed. Paths are shortened: `routes/x` means `apps/api/src/routes/x`, `jobs/x` means `apps/worker/src/jobs/x`, `svc/x` means `packages/services/src/x`, and `web: x` means `apps/web/src/features/x`.

| Epic | API and worker | Packages | Web and widget | e2e specs | Owners (first is the usual story owner) |
| --- | --- | --- | --- | --- | --- |
| TEN Tenancy | `routes/tenant`, `plugins/tenant-context` | `svc/tenancy`, `db` (schema tenancy, RLS), `db/seeds/demo` | web: `onboarding`, `admin-settings` | `specs/ten` | backend-dev, frontend-dev |
| IAM Identity and access | `auth/`, `routes/auth`, `routes/users`, `routes/identities`, `routes/sessions`, `jobs/email` (system emails) | `domain/permissions`, `domain/auth` (the verification hold), `svc/identity`, `svc/outbox`, `db` (identity, auth) | web: `auth`, `account-security`, `admin-agents`; widget: signed-in shopper (IAM-08) | `specs/iam` | backend-dev, frontend-dev, realtime-dev (IAM-08) |
| TKT Tickets and event log | `routes/tickets`, `routes/comments`, `routes/uploads`, `routes/search` | `domain/ticket`, `svc/tickets`, `svc/events`, `svc/outbox`, `db` (tickets) | web: `tickets`, `search`, `attachments` | `specs/tkt` | backend-dev, frontend-dev |
| WS Agent workspace | `routes/views`, `routes/inbox` (open chats in scope, WS-09), `realtime/` (collision, presence, inbox rooms) | `realtime/server` (presence, inbox rooms), `svc/tickets`, `svc/chat` (the inbox read), `domain/permissions` (`conversationInScope`) | web: `inbox` (the shared inbox: conversations and tickets, WS-09), `ticket-detail`, `composer`, `notifications`, `presence` | `specs/ws` | frontend-dev, realtime-dev (WS-04 to WS-06, WS-09) |
| EML Email | `routes/inbound`, `jobs/email` | `email`, `svc/email` (threading, loops), `db` (email domains, suspended) | web: `admin-email`, `suspended-emails` | `specs/eml` (Mailpit) | backend-dev |
| WEB Web form and portal | `routes/tickets` (portal scope), `routes/users` | `svc/portal` | web: `web-form`, `portal-requests`, `portal-profile`; route groups `(portal)` and `(help)` | `specs/web` | frontend-dev, backend-dev |
| CHT Live chat (CHT-01 to CHT-13) | `routes/conversations` (staff), `routes/widget` (visitor), `realtime/gateways`, `jobs/chat-routing`, `jobs/email` (the emailed copy, CHT-13) | `realtime` (protocol, client, server), `svc/chat` (messages, routing, ending, turning a chat into a ticket CHT-11, rating CHT-12, the copy request CHT-13), `svc/storage` (`releaseAttachments`), `db` (conversations) | widget: all `features/`; web: `conversation` (thread, customer panel, offer bar), shown inside `inbox`; there is no separate chats area | `specs/cht` (two contexts) | realtime-dev, frontend-dev, backend-dev (routes, contract) |
| ADM Admin model | `routes/groups`, `routes/organizations`, `routes/ticket-fields`, `routes/schedule` | `domain/admin`, `svc/admin`, `db` (admin) | web: `admin-groups`, `admin-fields`, `admin-forms`, `admin-hours` | `specs/adm` | backend-dev, frontend-dev |
| RUL Rule engine | `routes/views`, `routes/macros`, `routes/triggers`, `routes/automations`, `jobs/rules`, `jobs/automations` | `rules`, `api-spec/schemas` (`rule-*.schema`), `svc/rules` | web: `rule-builder`, `macros`, `views` | `specs/rul` | backend-dev, frontend-dev |
| SLA SLAs | `routes/sla`, `jobs/sla`, `schedulers/sla-tick` | `domain/sla` (business-hours maths), `svc/sla` | web: `sla` badges and admin | `specs/sla` (fake clock) | backend-dev, frontend-dev |
| KB Knowledge base | `routes/help-center` | `domain/kb`, `svc/kb`, `db` (kb, full-text search) | web: `kb-editor`, `help-centre`; route group `(help)` | `specs/kb` | backend-dev, frontend-dev |
| AI Agent assist | `routes/ai`, `jobs/ai` | `ai` (gateway, prompts, redaction), `svc/ai`, `evals/` | web: `ai-assist` | `specs/ai` plus `evals/cases` | ai-engineer, frontend-dev |
| INT Integrations | `routes/webhooks`, `jobs/webhooks`, `jobs/notifications` (Slack) | `svc/webhooks`, `email` (adapter, INT-02) | web: `admin-webhooks`, `admin-slack` | `specs/int` | backend-dev, frontend-dev |
| PRV Privacy | `routes/privacy`, `routes/conversations` (delete one, PRV-06), `jobs/privacy`, `jobs/retention` (tickets PRV-03, conversations PRV-06) | `svc/privacy` (`purgeConversation`, conversation erasure and export), `db` (erasure role) | web: `admin-privacy`; widget: no-cookie notice (PRV-05) | `specs/prv` | backend-dev, security-reviewer |
| RPT Reporting | `routes/reports` | `svc/reports` (SQL views, PRD 19 metrics) | web: `reports` | `specs/rpt` | backend-dev, frontend-dev |
| ARCH and INFRA | `app.ts`, `server.ts`, `plugins/`, Dockerfiles. INFRA-09: `outbox/`, `schedulers/`, `queues/email.queue.ts`, `jobs/email`. INFRA-10: `auth/`. INFRA-11: `plugins/rate-limit`, `plugins/origin-check` | `db`, `api-spec`, `typescript-config`, `eslint-config`. INFRA-09: `svc/outbox`, `email` (adapter, `providers/smtp`, `templates`), `api-spec/events`. INFRA-10: `svc/identity`, `db` (auth), `testing/factories`. INFRA-12: `svc/privacy` (`record-audit-event`), `db` (audit) | `styles/`, `packages/ui` scaffolding | `tests/infra` | architect, devops-engineer, backend-dev (INFRA-09 to INFRA-12) |
| NFRs (A11Y, PERF, SEC) | all | `testing` | all screens | `specs/a11y`, `tests/perf` (k6) | test-engineer, devops-engineer, security-reviewer |

## Departures from the source articles

The plan departs from the articles in 15 places. In each case, either the agreed stack decides the point or the articles were written for a single app.

| # | Article says | Plan does | Why |
| --- | --- | --- | --- |
| 1 | Frontend: one type-based `src/` (api, components, hooks, ...) | Feature folders, with the type split inside each feature | The agent app alone has 15 or more features. A type-only tree puts 200 files in `components/` and lets features import each other freely. |
| 2 | Frontend: `redux/` for shared state | No Redux, no `store/` | Not in ADR 0001. TanStack Query holds server state and React holds UI state. |
| 3 | Frontend: `context/` | `providers/` | Same idea. The folder is named for what it holds, Next.js client providers. |
| 4 | Frontend: `pages/` | Next.js `app/` with route groups, kept to thin files | The App Router decides the folder name. Logic stays in `features/`. |
| 5 | Frontend: `services/` for business logic | No business logic in the frontend | CLAUDE.md and frontend-dev: "No business rules in components; call the API." |
| 6 | Frontend: `data/` for mock JSON | `__fixtures__/` beside tests and factories in `@helpdesk/testing` | Mocks in `src/` get shipped and drift. MSW is not in the stack. |
| 7 | Backend: `controller/` holds core business logic | Thin handlers. Logic lives in `domain` and `rules` (pure) and `services` (use cases). | CLAUDE.md requires pure, unit-tested domain logic, and the worker needs the same use cases. |
| 8 | Backend: `db/` connection and `model/` per app | `packages/db` (Drizzle schema, migrations, RLS) shared by api and worker | One schema and one RLS model. Migrations are security-reviewed in one place. |
| 9 | Backend: `middleware/` | Fastify `plugins/` and hooks (`onRequest` for the auth checks, ADR 0008 E3) | Fastify's encapsulation model. Express-style middleware is not the Fastify way. |
| 10 | Backend: `constant.js` and `.env` per app | `config/env.ts` parsed with Zod, plus one root `.env.example` | Fails fast on a missing variable. Compose loads one env file, and nothing else reads `process.env`. |
| 11 | Backend: `public/temp` to stage uploads | Presigned uploads straight to SeaweedFS | INFRA-02c decides this (corrected 15 Dec 2026: it named INFRA-02b, which was split on 14 Dec 2026; ADR 0004). Files never touch the API's disk, which would block the G4 cloud move. |
| 12 | Playwright: `tests/` folder and a root `playwright.config.ts` | `e2e/` workspace, with specs under `e2e/specs/<epic>/` | CLAUDE.md, the test-engineer lane and `scripts/e2e.sh` already use `e2e/`. Grouping by PRD epic maps straight to stories. |
| 13 | Playwright: `data/factory` with faker, `.env` with real test credentials | Hand-written factories with synthetic `@example.com` people; credentials come from seeds | Faker is not in the stack, and CLAUDE.md rule 7 requires synthetic people. Seeded demo users need no secret. |
| 14 | Playwright: `@regression` tag, Slack reporter, `production.ts` environment | No `@regression`, no custom reporter, no production environment before G4 | Every merged test is the regression suite. Slack reporting is an INT feature, not a test concern. Nothing reaches production before G4. |
| 15 | Playwright and Medium article: PascalCase page files (`LoginPage.ts`) | `login.page.ts` holding class `LoginPage` | One file-naming rule for the whole repo. Role suffixes keep files searchable. |

One further gap: none of the articles covers multi-tenancy. The plan adds the two-tenant leak helper, the RLS fitness test, and tenant-scoped storage state per role.

## Proposed changes to rules, agents and stories

These are proposals only, and none of them is in the draft PR. Mohsin edits CLAUDE.md, `.claude/**` and CODEOWNERS himself. Once the decisions in section 9 are answered, the architect will hand over each file whole, ready to paste.

### CLAUDE.md

- Lane table: add `packages/services` (backend-dev; `src/chat/**` realtime-dev; `src/privacy/**` security review) and `packages/testing` (test-engineer). Mark `e2e` and `evals` as workspaces.
- Add a "Structure" paragraph linking to `docs/architecture/repo-structure.md`, covering the naming suffixes, `#src/*` imports and the rule that apps never import apps.
- Rule 5 paths: add `apps/api/src/plugins/**`, `apps/api/src/routes/inbound/**` and `packages/services/src/privacy/**`.

### Agent files (`.claude/agents/`)

| Agent | Change |
| --- | --- |
| backend-dev | Lane adds `packages/services/**` except `src/chat/**`. "How you work" step 3 names the route, handler, use case and repository layering and points to the templates. |
| realtime-dev | Lane adds `packages/services/src/chat/**` and `apps/worker/src/jobs/chat-routing/**`. States the protocol, client and server split. |
| frontend-dev | Lane note: `features/<feature>/` layout, no cross-feature imports, tokens only through `@helpdesk/ui/theme.css`, and the widget never imports `@helpdesk/ui`. |
| ai-engineer | Prompt path becomes `packages/ai/prompts/<prompt-id>/v<N>.md` with the registry pin. Lane adds `packages/services/src/ai/**`. |
| test-engineer | Lane adds `packages/testing/**`. Mode 1 step 2 names the spec path `e2e/specs/<epic>/<ID>-<slug>.spec.ts`, the fixture import rule and the `tag` and `issue` annotation. |
| devops-engineer | Must-exist list adds `scripts/check-boundaries.mjs`, `scripts/check-tokens.mjs`, the `e2e` and `evals` workspaces, and per-app Dockerfiles in app folders. |
| architect | Lane adds `docs/architecture/templates/**`, and package skeletons now include `packages/services` and `packages/testing`. |
| code-reviewer | Review step 2 adds structure: file in the right folder with the right suffix, no import the boundaries table forbids. |
| security-reviewer | Path list matches the new CODEOWNERS. |
| orchestrator | The Definition of Ready check names the target folders in each Work by lane row, taken from section 6 of this plan. |

### CODEOWNERS additions

```text
/apps/api/src/plugins/              @mhussain101
/apps/api/src/routes/inbound/       @mhussain101
/apps/api/src/routes/ai/            @mhussain101
/apps/worker/src/jobs/ai/           @mhussain101
/apps/worker/src/jobs/email/        @mhussain101
/packages/services/src/privacy/     @mhussain101
/packages/services/src/chat/        @mhussain101
/infra/tunnel/                      @mhussain101
/.env.example                       @mhussain101
/packages/eslint-config/boundaries.json  @mhussain101
```

### Stories (orchestrator edits the issues)

| Story | Change |
| --- | --- |
| INFRA-02a (#10, PR #143) | No conflict. Add `infra/postgres/` init SQL for the app role without BYPASSRLS, if ARCH-01a doesn't own it. |
| INFRA-02b (#141) | Interfaces name `apps/api/src/server.ts`, `app.ts`, `config/env.ts`, `routes/health/` and `routes/uploads/`, plus `apps/<app>/Dockerfile`. A new checkable rule verifies the `#src/*` import on Next.js 16.5. (Corrected 15 Dec 2026: `routes/uploads/` is INFRA-02c's since the split of 14 Dec 2026.) |
| ARCH-01a (#11) | Schema files are `packages/db/src/schema/<area>.ts`. Adds `rls.integration.test.ts` as the RLS fitness check and `withTenant` in `packages/db/src/tenant.ts`. |
| ARCH-01b (#113) | Outbox and `ticket_event` helpers in `packages/services/src/{events,outbox}/`. Event payload schemas in `packages/api-spec/src/events/`. |
| ARCH-01c (#162) | Adds `docs/architecture/templates/migration.md`, the migration lint `packages/db/src/migration-lint.ts` (`lint:migrations`, in `pnpm verify`) and its fixtures in `packages/db/src/__fixtures__/migrations/`. |
| ARCH-02a (#12) | `api-spec` layout: `src/schemas`, `src/rules` (the spec lint), `src/events`, `src/problems`, `src/client`, `src/generate`, plus `src/fastify` and `src/public-operations` added by ADR 0008, with `openapi.json` at the package root. ADR 0008 picks `fastify-type-provider-zod`. |
| ARCH-02b (#114) | `packages/realtime` exports `protocol`, `client` and `server`. The gateway sits in `apps/api/src/realtime/gateways/`, and chat use cases in `packages/services/src/chat/`. |
| ARCH-02c (#112) | Auth boundary is `apps/api/src/auth/` only. Capabilities are pure in `packages/domain/src/permissions/`. |
| ARCH-05 (#212) | Conversations replace "a chat is a ticket": `packages/db/src/schema/conversations.ts`, `packages/api-spec/src/schemas/conversations.schema.ts`, `apps/api/src/routes/{conversations,widget,inbox}/`. Chat use cases stay in `packages/services/src/chat/`. ADR 0014 to 0016. |
| ARCH-06 | Step 2 decisions recorded in ADR 0002 and 0005 to 0009. New homes: `packages/services/src/identity/auth-port.ts`, `packages/domain/src/auth/`, `packages/db/src/schema/auth.ts`, `apps/worker/src/jobs/email/send-auth-email.job.ts`, `packages/email/src/templates/`. Enablers INFRA-09 to INFRA-12. |
| New: INFRA-03 | Scaffold `packages/services` and `packages/testing`, the `e2e` and `evals` workspaces, `check-boundaries` and `check-tokens`, and the ESLint boundary blocks. Owner devops-engineer; lanes architect and test-engineer. Runs after this plan is approved and before the first P1 story. |

## Decisions for Mohsin

Mohsin approved all five decisions as recommended on 9 December 2026. In each case the recommended option (a) is the decision.

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| D1 | Where do the use cases that api and worker share live? | (a) New `packages/services` workspace. (b) Put them in `packages/domain` and give up its "pure" rule. (c) Duplicate them in each app. | **(a).** It keeps `domain` pure and testable without a database, and it gives the worker the same ticket pipeline as the API. Option (c) lets two copies drift. |
| D2 | How are import rules enforced? | (a) ESLint built-in `no-restricted-imports` plus `check-boundaries.mjs`. (b) Add `eslint-plugin-boundaries`, which needs an ADR. | **(a).** It needs no new dependency and covers every rule in section 4. Revisit (b) if the error messages prove too vague for agents. |
| D3 | Which extra test tags? | (a) PRD level tags plus `@smoke` for the G1 demo script. (b) Also `@regression`. | **(a).** Every merged test already runs on every PR, so `@regression` would mean "everything". |
| D4 | Accept the 10 CODEOWNERS additions in section 8? | (a) All. (b) Only the rule 5 gaps (inbound, plugins, AI, privacy). | **(a).** Each path handles provider webhooks, tenant context, AI or personal data. That adds about one extra approval per AI or email story. |
| D5 | How do files inside a workspace import across folders? | (a) Node subpath imports `#src/*` in `package.json`. (b) `tsconfig` paths `@/*`, which Node can't resolve at runtime without a bundler. | **(a).** One mechanism for api, worker, web and widget, built into Node. INFRA-02b verifies it on Next.js 16.5, and the fallback is (b) for `apps/web` only. |

The next steps are:

1. Mohsin merges the draft PR, which holds this plan and the templates.
2. The orchestrator applies the story changes and adds INFRA-03.
3. The architect hands over the whole replacement files for CLAUDE.md, the agent files and CODEOWNERS for Mohsin to paste.

## Changes since approval (ARCH-05, #212, 10 December 2026)

Mohsin approved this map on 9 December 2026. The chat redesign (conversations are their own
object; one shared inbox; decisions 3a and 3b) changes the lines below and nothing else. No
folder is added at the top level and the dependency table is unchanged. No lane's paths change:
row 6 names backend-dev in the CHT row because it already owns `apps/api/src/routes/**` and
`packages/api-spec` (CLAUDE.md), not because a path moved.

| # | Where | Was | Now | Why |
| --- | --- | --- | --- | --- |
| 1 | Tree, `apps/web/src/app/(agent)/agent/` | Inbox, tickets/[number], chats, views | inbox (shared: chats and tickets in one list), conversations/[id], tickets/[number], views | WS-09: one shared inbox, no "chats" area, no home page |
| 2 | Tree, `apps/widget/src/features/` | launcher, prechat, conversation, attachments, offline-form | adds `rating/` and `transcript/`; `prechat/` is optional | CHT-12, CHT-13, CHT-02a |
| 3 | Tree, `packages/db/src/schema/` | area `chat` | area `conversations` | ADR 0014 section 17: `schema/chat.ts` is replaced by a later migration's `schema/conversations.ts` |
| 4 | Tree and realtime-dev paragraph | ADR 0010 and ADR 0012 named for sequencing and routing; "the per-chat sequence number" | ADR 0014 and ADR 0015; "the two per-conversation numbers" (`seq` and `staff_seq`) | the superseding ADRs; ADR 0014 section 4 |
| 5 | Epic map, WS | `routes/views`; web `inbox` | adds `routes/inbox`, inbox rooms, `svc/chat` (the inbox read), `conversationInScope`; realtime-dev also on WS-09 | WS-09 |
| 6 | Epic map, CHT | `routes/chat`; web `chat`; `db` (chat) | `routes/conversations`, `routes/widget`, `jobs/email`, `svc/storage` (`releaseAttachments`); web `conversation` inside `inbox`; `db` (conversations); names CHT-11 to CHT-13; backend-dev named for the routes and the contract, which are paths it already owns | ADR 0014 section 16; CHT-11 to CHT-13 |
| 7 | Epic map, PRV | `jobs/retention` | also conversations (PRV-06), `routes/conversations` for delete-one, `purgeConversation` in `svc/privacy` | PRV-06, ADR 0016 section 7 |
| 8 | Story changes table | | a row for ARCH-05 | this story |
| 9 | `templates/fixture.md`, `templates/playwright-spec.md` | `ChatPanelPage`; a chat started through the pre-chat form | `ConversationPage`; the chat starts with a first message, no form | CHT-02a, WS-09 |
| 10 | Header, the status lines | | one line: "Changed by ARCH-05 (#212, 10 December 2026), awaiting Mohsin's approval" | so a reader of the approved map knows changes are pending |

Not changed, on purpose: `packages/services/src/chat/` keeps its name, because CLAUDE.md's lane
table, rule 5 and CODEOWNERS name that path; `e2e/fixtures/chat.fixture.ts` keeps its name.

**One difference left open.** The design specification for WS-09 proposes the routes `/inbox`,
`/conversations/<id>` and `/tickets/<id>`; this map keeps them under the approved
`(agent)/agent/` group (`/agent/inbox`, and so on). Frontend-dev and Mohsin settle the URL
prefix with the design review; nothing in the ADRs depends on it.

## Changes since approval (ARCH-06, 11 December 2026)

Mohsin approved this map on 9 December 2026. The step 2 decisions (ADR 0005 to 0009 as amended
by ARCH-06, accepted 11 December 2026) change the lines below and nothing else. No folder is
added at the top level and the dependency table is unchanged. One lane change was accepted with
the plan (default 12): backend-dev writes email wording in `packages/email/src/templates/`,
which is already its path.

| # | Where | Was | Now | Why |
| --- | --- | --- | --- | --- |
| 1 | Tree, `apps/api/src/plugins/` | tenant-context, db, errors, rate-limit, idempotency, etag, csrf, security-headers | adds `origin-check` and `cache-control` | INFRA-11 (the origin check for public auth requests); the `no-store` default of ADR 0008's review follow-up |
| 2 | Tree, `apps/api/src/auth/` | "session and visitor-JWT preHandlers" | "the AuthPort implementation, session and visitor-JWT hooks (onRequest)" | ADR 0005 K6, ADR 0008 E3 |
| 3 | Tree, `apps/worker/src/schedulers/` and `jobs/` | sla-tick, automations, retention | adds `outbox-sweep`; names the two kinds of job and `SYSTEM_JOBS` | ADR 0006 J5, J6 |
| 4 | Tree, `packages/services/src/` | | `identity/` also holds `auth-port.ts` | ADR 0005 K6 |
| 5 | Tree, `packages/db/src/schema/` | no area `auth` | area `auth` | ADR 0005 K4 (INFRA-10) |
| 6 | Tree, `packages/email/src/` and `packages/i18n/messages/en/` | `templates/`; `email.json` | email wording lives in `packages/email/src/templates/`; `email.json` is unused until the rule "`email` may not import `i18n`" changes | ADR 0006 J4; the dependency table |
| 7 | Security-reviewer paragraph, "Auth boundary" | "from a `preHandler`" | "from `onRequest` hooks, before the body is parsed"; services reach Better Auth through `AuthPort` | ADR 0008 E3, ADR 0005 K6 |
| 8 | Backend-dev paragraph, "Jobs" | | a job is a tenant job or a system job | ADR 0006 J5, J6 |
| 9 | Epic map, IAM | `auth/`, `routes/users`, `routes/identities`, `routes/sessions`; `db` (identity) | adds `routes/auth`, `jobs/email` (system emails), `domain/auth`, `svc/outbox`, `db` (auth) | ADR 0005 K4, K11; ADR 0006 J1 to J4; ADR 0008 E1 |
| 10 | Epic map, ARCH and INFRA | | names INFRA-09 to INFRA-12 with their folders; backend-dev named as their owner | the step 2 enablers |
| 11 | Departures table, row 9 | "`preHandler` hooks" | "hooks (`onRequest` for the auth checks)" | ADR 0008 E3 |
| 12 | Story changes table | | a row for ARCH-06 | this story |
| 13 | Header, the status lines | | one line: "Changed by ARCH-06 (11 December 2026), awaiting Mohsin's approval" | so a reader of the approved map knows changes are pending |
| 14 | Tree, `apps/worker/src/queues/` | `<queue>.queue.ts` only | adds `tenant-job.ts`, the tenant-job wrapper | ADR 0006 J5; TEN-02 builds it |
| 15 | Tree, `apps/worker/src/` | no `commands/` | adds `commands/`: runs started by hand, never on a schedule | IAM-02b (`rotate-two-factor-key.ts`, the key rotation run) |
| 16 | Tree, `apps/worker/src/schedulers/` | outbox-sweep, sla-tick, automations, retention | adds `auth-cleanup`, the daily system job that deletes ended sessions, tokens and invitations; its use case is `packages/services/src/identity/purge-ended-sign-in-rows.ts` | ADR 0005 K13 (13 December 2026); a story the orchestrator files, before G4 |

Not changed, on purpose: the dependency table (`email` still may not import `i18n`), and the
names `routes/identities` and `routes/sessions`.

## Changes since approval (ARCH-08, 15 December 2026)

The architect's answers of 15 December 2026 on the step 2 infrastructure stories change the
lines below and nothing else. One folder is added, `infra/edge/` (row 4); none is moved, and the
dependency table is unchanged. Rows 6 and 7 were added on 17 December 2026: two files in
`packages/db/src/`, each with its own line in that package's `exports`. Both rows were corrected
later that day, after the reviews of the branch: row 6 names the source test that holds it, and
row 7 states the serialiser's rule as ADR 0008 N3 now has it. After the delta reviews of that
day row 6's test also finds the other ways of writing the query and excepts the SQL fixtures, and
row 7 also names the hook.

| # | Where | Was | Now | Why |
| --- | --- | --- | --- | --- |
| 1 | Tree, `apps/worker/src/queues/tenant-job.ts` | "passes only tx to the handler" | "passes only tx to the handler, then runs afterCommit with no database handle" | ADR 0006 J5 as corrected: the network call of a job comes after the commit |
| 2 | Test-engineer paragraph, "Testcontainers" | "migrations applied as the app role" | "migrations applied as a non-superuser owner; tests connect as the app role" | The app role cannot migrate; the migration login is the owner (ADR 0002, INFRA-04) |
| 3 | Departures table, row 11; story changes table, INFRA-02b | INFRA-02b decides presigned uploads and names `routes/uploads/` | INFRA-02c | INFRA-02b was split on 14 December 2026 (ADR 0004 as amended) |
| 4 | Tree, `infra/` | no `edge/` | adds `edge/`: the config of the compose service `edge`, the only service that publishes the product's port; it splits a host's paths between the api and the web app, locally and on the demo | ADR 0008 E9: neither app relays a browser's request to the other. INFRA-02b builds it. What it runs (Caddy, recommended, or a script of our own) waits for Mohsin |
| 5 | Tree, `infra/tunnel/` | "cloudflared config" | "cloudflared config: one rule that hands the product's host names to the edge, then the 404 catch-all; no split by path" | ADR 0008 E9.4: on the demo the tunnel hands every request to the one edge, so the split exists once (corrected 15 Dec 2026; this row first had the tunnel splitting paths itself) |
| 6 | Tree, `packages/db/src/` | no `tenant-registry.ts` | adds `tenant-registry.ts`, exported as `@helpdesk/db/tenant-registry`: `resolveTenantBySubdomain(subdomain)` for the api's `tenant-context` plugin and `listTenants()` for the worker's `forEachTenant`. The only code that reads the global `tenant` table outside `withTenant`, each call in its own short transaction | The host lookup runs before any tenant exists, so it cannot be a `packages/services` repository (tenant transaction only), and `apps/api` may not import `drizzle-orm`. TEN-02 writes it as a direct read; TEN-01 replaces the SQL in the two bodies with `resolve_tenant_by_subdomain` and `list_tenants()` (ADR 0002), and the file, the export and the callers stay. `listTenants` is imported only under `apps/worker/` (ADR 0002: `list_tenants()` is the worker's). Both halves are held by one source test in TEN-02 (added 17 December 2026). It fails on an import of `listTenants` in any file outside `apps/worker/`, tests excepted. It also fails on a use of the `tenant` table outside `packages/db/src/tenant-registry.ts`, `packages/db/src/schema/`, `packages/db/migrations/`, `packages/db/src/__fixtures__/`, the seed (`packages/db/src/seed.ts`), `packages/testing/` and test files, in any workspace, `packages/services` included: an import statement or a member access that names the table object `tenants` (`schema.tenants`, `db.query.tenants`), or SQL text that matches `\b(from\|join\|into\|update)\s+(only\s+)?("?public"?\s*\.\s*)?"?tenant"?\b` without regard to case (corrected 17 December 2026 after the delta reviews: the pattern missed `public.tenant`, `only tenant` and a member access, and 12 SQL fixtures in `__fixtures__/` matched with no exception; the pattern was run that day over the repository and matches no file outside the excepted ones). The list of excepted files grows only by a line in this table; TEN-01 needs none, because its signup writes through `register_tenant` (ADR 0002) |
| 7 | Tree, `packages/db/src/`; the Logging line | redaction "set in `observability/logger.ts`" of each app | adds `error-serializer.ts`, exported as `@helpdesk/db/error-serializer`: two pure functions that each app's `observability/logger.ts` passes to pino: the `err` serialiser, registered for the keys `err` and `error`, and the `logMethod` hook. Their rule: an error keeps its message only when the serialiser examined all of it and found no database error; every other error is logged by an allow-list and nothing else, and the hook keeps an error's text out of the line's own text (ADR 0008 N3 has the list, the conditions and the test; corrected 17 December 2026, and again that day after the delta reviews, when the hook was added) | ADR 0008 N3 asks for one serialiser and one hook in both loggers. Proposed by TEN-02 as `log-serializer.ts`; named for the one pino serialiser it is (`err`, not `req` or `res`). No new dependency: it imports `pg` and `drizzle-orm`, which `packages/db` already has, and never pino |

Proposed for CODEOWNERS (Mohsin's file, not changed here): `/infra/edge/`, beside `/infra/tunnel/`
in the list of section 8, because both decide which process receives a request.

Also for Mohsin, not changed here (added 15 Dec 2026, from the security review of that day):
`.github/pr-policy.json` has no `infra/` entry, so a PR that changes `infra/tunnel/` or
`infra/edge/` does not get the `security` label by itself. Two options. (a) Add both paths to
`pr-policy.json` and to CLAUDE.md rule 5, in a `meta/*` PR: recommended, because the edge's
config decides which headers the api is sent. (b) Leave both as they are and rely on the
reviewers to ask for the label: nothing to change, and one PR that forgets is not reviewed
for security.
