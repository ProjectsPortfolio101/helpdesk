Issue: #11

Epic: ARCH Architecture · Phase: P0 (step 1, before gate G0) · Priority: MVP · Size: L
Persona: Priya (owner)
Journey step: enabler (tenant isolation for every journey)
PRD refs: BUILD-PLAN P0 step 1, PRD sections 14, 17 and 18, TEN-02 (SEC-01, SEC-03, PRIV-01, OPS-02)
Owner agent: architect
Lanes: architect, devops-engineer
Security review: yes

## Story

As Priya, I want the tenancy model and data model designed and written down before any feature is built, so that every later story keeps each company's data sealed off and nothing expensive has to be redone.

## Context

BUILD-PLAN P0 step 1. Split from ARCH-01 by SPIDR (data): this story is tenancy, RLS and the schema; ARCH-01b (#113) is the event log, outbox and audit design. Inputs: PRD sections 14 (data model), 17 (permissions), 18 (NFRs) and TEN-02. Output is reviewed at gate G0 (`docs/gates/G0-architecture.md`). The "Decisions are recorded" scenario has its ADR list divided between the two stories; every other line is verbatim from ARCH-01.

## Acceptance criteria

```gherkin
@ARCH-01a @unit @security
Scenario: Every tenant-owned table is isolated
  Given the initial Drizzle schema and migrations
  When the migration lint runs
  Then every tenant-owned table has tenant_id, row-level security enabled and forced, and a policy using app.tenant_id
  And the build fails naming any table without one

@ARCH-01a @api @security
Scenario: Cross-tenant leak test proves isolation
  Given two seeded tenants A and B
  When the generated leak test reads every table as tenant B with tenant A's IDs
  Then no row from tenant A is returned

@ARCH-01a @api @security
Scenario: Missing tenant context fails closed
  Given a transaction where app.tenant_id is not set
  When the application role selects from any tenant-owned table
  Then zero rows are returned

@ARCH-01a @unit @security
Scenario: The application role cannot bypass RLS
  Given the database roles used by the API and the workers
  When CI inspects them
  Then neither is a superuser, a table owner or a role with BYPASSRLS
```

## Definitions and values

| Term or number in a scenario | Value or link |
| --- | --- |
| Tenant-owned table | any table holding a row that belongs to one workspace; the list is in the tenancy ADR and exported as `TENANT_TABLES` (see Interfaces). Every other table is in `GLOBAL_TABLES` with a one-line reason |
| Migration lint | `lintRls()` (see Interfaces): run against a database migrated to the latest migration; it reads the catalog, so it checks the result of the migrations, not their text. It checks every table in `TENANT_TABLES` and every `public` table that has a `tenant_id` column. A policy must give zero rows, never an error, when `app.tenant_id` is unset or empty. In CI it runs inside `pnpm verify` through `@helpdesk/db`'s integration tests |
| Two seeded tenants A and B | `seedTwoTenants()` (see Interfaces): synthetic data only, at least one row for each tenant in every table in `TENANT_TABLES`, so a leak test can never pass because a table is empty |
| The database roles used by the API and the workers | `ROLES.api` and `ROLES.worker` (see Interfaces); names chosen in the tenancy ADR |
| Every table (leak test) | every table in `TENANT_TABLES` |
| Design questions | #110 questions 2, 4 and 5, answered in docs/architecture/design-questions.md (not acceptance criteria) |

## Checkable rules

- [ ] Migrations are expand-and-contract and reversible, or explicitly marked (OPS-02) (checked by: review)
- [ ] `docs/architecture/` has a data-model diagram and a tenancy sequence diagram (checked by: review)
- [ ] Each ADR ends with the questions Mohsin checks at G0 (the orchestrator copies them into `docs/gates/G0-architecture.md`, which is the orchestrator's file) (checked by: review)
- [ ] docs/adr holds one ADR each for tenancy and RLS, IDs and ticket numbering, and file storage; each lists at least two options, the decision, its consequences and how it is tested (checked by: Mohsin at G0)
- [ ] Every MVP entity in PRD section 14 is in the schema, or its absence is explained in an ADR (checked by: Mohsin at G0)

## Work by lane

| Agent | Delivers | Makes these scenarios pass | May touch |
| --- | --- | --- | --- |
| architect | ADRs, diagrams and the schema or contract | Every tenant-owned table is isolated; Cross-tenant leak test proves isolation; Missing tenant context fails closed; The application role cannot bypass RLS | `docs/adr/**`, `docs/architecture/**`, and in `packages/db` for this story: `src/**` except test files (schema, RLS policies, roles, migration runner, RLS lint, table lists, two-tenant seed), `migrations/**`, `drizzle.config.ts`, `tsconfig.json`, and `package.json` (its `exports`, scripts and dependencies) with the matching `pnpm-lock.yaml` change. Not test files, `tests/**` or `packages/db/seeds/test/**` (test-engineer), not other workspaces. |
| devops-engineer | the root install setting the new Testcontainers dependencies need, so `pnpm install --frozen-lockfile` passes in CI (found 9 Dec 2026) | none directly; keeps `verify` green for all four | `pnpm-workspace.yaml` (`allowBuilds` entries only) |

## Interfaces

- `packages/db` schema, migrations, RLS policies and seeds skeleton; ADRs in `docs/adr/`. Postgres 18 + Drizzle 1.0, full-text search + `pg_trgm` (`docs/adr/0001-tech-stack.md`). Seeds use synthetic people only (CLAUDE.md rule 7). Architect lane in P0 only. TEN-02 (#14) later builds the API side (per-transaction `app.tenant_id`, route leak tests, worker isolation) on this design.
Also answer these questions from Mohsin's design review (#110) in `docs/architecture/design-questions.md`. They are not acceptance criteria and add no tables; keep each answer short:
2. Search results: one mixed relevance list (tickets, customers, articles) or grouped by type? It depends on how Postgres FTS + pg_trgm ranking works across tables.
4. Omnichannel linking: linking a customer's email, chat and web-form conversations so solving one solves all. Data-model impact only; it has no PRD story, so do not build it.
5. Owner-configurable customer panel tied to custom fields: data-model impact only; it has no PRD story, so do not build it.

- **Test interface.** The tests import these from `@helpdesk/db` through `package.json` `exports` (one entry point each, no barrel file). Test-engineer writes against them first; the architect implements them. A name or signature changes only through the orchestrator.
  - `@helpdesk/db/migrate`: `migrate(connectionString: string): Promise<void>`. Applies every migration, including roles and RLS policies, to an empty Postgres 18 database; safe to run twice.
  - `@helpdesk/db/roles`: `ROLES: { readonly api: string; readonly worker: string }`. The roles exist after `migrate()`. Tests act as a role with `SET ROLE` inside a transaction and set the tenant with `set_config('app.tenant_id', <id>, true)`.
  - `@helpdesk/db/tables`: `TENANT_TABLES: readonly string[]` and `GLOBAL_TABLES: readonly { name: string; reason: string }[]`. Together they name every table in the `public` schema after `migrate()`, each exactly once.
  - `@helpdesk/db/rls-lint`: `lintRls(connectionString: string): Promise<{ table: string; problem: string }[]>`. Returns one entry per tenant-owned table that lacks `tenant_id`, has RLS not enabled or not forced, or has no policy using `app.tenant_id`; an empty array means pass. Also `pnpm --filter @helpdesk/db lint:rls` (against `DATABASE_URL`), which prints each table and exits non-zero.
  - `@helpdesk/db/seed`: `seedTwoTenants(connectionString: string): Promise<{ tenantA: string; tenantB: string }>` (tenant IDs), as defined in Definitions.
- **Tables:** the initial MVP schema from PRD section 14, except `ticket_event`, `audit_event`, the outbox (ARCH-01b) and auth tables (after ARCH-02c).
- **Endpoints, socket events, ticket events, jobs and webhooks:** none.
- **ADRs to read:** `docs/adr/0001-tech-stack.md`. **ADRs to write:** tenancy and RLS; IDs and ticket numbering; file storage (numbers from 0002).
- **Repo structure** (approved 9 Dec 2026, `docs/architecture/repo-structure.md` section 8): schema files are `packages/db/src/schema/<area>.ts` (one file per area, for example `tickets.ts`, `customers.ts`). `withTenant` lives in `packages/db/src/tenant.ts` and is exported as `@helpdesk/db/tenant`: it runs a function inside a transaction with `app.tenant_id` set transaction-locally (signature fixed in the tenancy ADR; TEN-02 builds on it). The RLS fitness check is `packages/db/src/rls.integration.test.ts`: test-engineer renames the existing `rls-lint.integration.test.ts` on the branch (no change to what it tests) before the build resumes.

## Security and privacy

- Personal data touched: none (synthetic seeds only, CLAUDE.md rule 7)
- Abuse cases: "Every tenant-owned table is isolated"; "Cross-tenant leak test proves isolation"; "Missing tenant context fails closed"; "The application role cannot bypass RLS"

## Test approach

- @unit here is the migration lint and role check run in CI; @api is a Testcontainers integration test against Postgres 18.
- All four tests need a real database, so they are Vitest + Testcontainers (Postgres 18, image pinned) files named `packages/db/src/**/*.integration.test.ts`. That is what `@helpdesk/db`'s `test:integration` script runs inside `pnpm verify`. Docker on the Mac mini: 29.10, 8 GB.
- Each test starts from an empty database and calls `migrate()`.
- **Isolation (lint):** `lintRls()` returns `[]` on the real schema. A fixture adds a table with `tenant_id` but no policy (`packages/db/src/__fixtures__/`), and the lint then names that table.
- **Leak test:**
  - Asserts first that every `TENANT_TABLES` entry has at least one tenant A row.
  - Then, as `ROLES.api` with `app.tenant_id` = tenant B, selects from each table filtered to tenant A's IDs and expects zero rows.
- **Missing context:** the same select, with no `app.tenant_id` set, returns zero rows for every table.
- **Roles:** reads `pg_roles` and table owners for `ROLES.api` and `ROLES.worker`.
- **Lists:** a test checks that `TENANT_TABLES` plus `GLOBAL_TABLES` match the catalog exactly.
- Fixtures and seed data: synthetic people only (`@example.com`, `+44 7700 900xxx`)
- @perf: none
- @eval: none

**Non-functional links:** SEC-01, SEC-03, PRIV-01, OPS-02
**Out of scope:** feature endpoints; UI; `ticket_event`, `audit_event` and the outbox (ARCH-01b, #113); auth tables (wait for ARCH-02c, #112)
**Depends on:** INFRA-01 (#9) (CI must exist to run the migration lint and leak tests)
**Open questions:** none blocking. New dependencies expected in `packages/db` (Drizzle 1.0 and drizzle-kit, a Postgres driver, Testcontainers): name each and why in the PR (rule 9); versions must respect `minimumReleaseAge` (7 days).
**Docs impact:** `docs/adr/` and `docs/architecture/`
**Test mapping:** Every tenant-owned table is isolated -> `packages/db/src/rls.integration.test.ts` (describe `@ARCH-01a Every tenant-owned table is isolated`); Cross-tenant leak test proves isolation -> `packages/db/src/tenant-isolation.integration.test.ts` (describe `@ARCH-01a Cross-tenant leak test proves isolation`); Missing tenant context fails closed -> same file (describe `@ARCH-01a Missing tenant context fails closed`); The application role cannot bypass RLS -> `packages/db/src/roles.integration.test.ts` (describe `@ARCH-01a The application role cannot bypass RLS`, plus describe `@ARCH-01a The application role cannot bypass RLS: role membership`); storage-key format (ADR 0004) -> `packages/db/src/tenant-isolation.integration.test.ts` (describe `@ARCH-01a Storage keys follow the ADR 0004 format`); write-side leak -> same file (describe `@ARCH-01a Cross-tenant leak test proves isolation: write side`); list coverage -> `packages/db/src/tables.integration.test.ts` (describe `@ARCH-01a Table lists match the migrated schema`)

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


---
_Generated by [Claude Code](https://claude.ai/code)_



