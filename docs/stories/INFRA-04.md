Issue: #336

# INFRA-04 Run database tests the way production migrates

Status: Ready (orchestrator, 18 Dec 2026). Refined by devops-engineer on 14 Dec 2026 against origin/main (INFRA-03 merged). Both blocking open questions were answered by the architect on 15 Dec 2026 (answers C1 and C2 applied below); open question 7 was answered by Mohsin on 18 Dec 2026 (D88).

This issue replaces #178, which the restricted bot account opened and GitHub hides from everyone else. Where another story names #178, it means this issue.
Epic: INFRA Infrastructure · Phase: P0 (step 2, wave 1: after INFRA-03, before TEN-02 and the first P1 migration) · Priority: MVP · Size: M (planned S; grew because of follow-up A1 and a new devops row, see Open questions 4)
Persona: Mohsin (product owner)
Journey step: enabler (every database story)
PRD refs: BUILD-PLAN P0; ADR 0002 "Migrations under forced RLS", question 8 (G0, accepted by Mohsin 10 Dec 2026); PRD section 18 SEC-09 (backups, for A1)
Owner agent: test-engineer
Lanes: test-engineer, backend-dev, devops-engineer (added for follow-up A1: the backup and restore scripts are devops-engineer paths)
Security review: yes (migration runner in `packages/db`; backup key handling)

## Story

As Mohsin, I want every database test to migrate and run the way production will, so that a migration that only works for a superuser fails in CI instead of on the first real tenant.

## Context

Today one test file (`migrations-forced-rls.integration.test.ts`, ARCH-01c) runs migrations as a login that is not a superuser; every other database test uses the container's superuser, which bypasses row-level security and hid the ARCH-01c bug. ADR 0002 question 8, accepted at G0, asks for this story before the first P1 migration. Refined at its ready check.

Facts found at refinement (14 Dec 2026, origin/main):
- There are two database test fixtures, and both migrate as the container superuser: `startStack` in `packages/testing/src/containers/stack.ts` (INFRA-03; used by 2 files in `packages/testing`) and `startPostgres` in `packages/db/src/__fixtures__/postgres.ts` (used by 6 files in `packages/db`). `@helpdesk/testing` depends on `@helpdesk/db`, so `packages/db` tests cannot import it without a dependency cycle (Open questions 2).
- `migrate()` (`packages/db/src/migrate.ts`) today refuses only `helpdesk_api` and `helpdesk_worker`; any other login, superuser included, is accepted.
- The compose Postgres (`docker-compose.yml`) is created with `POSTGRES_USER`, which is a superuser. A `migrate()` that refuses superusers also refuses `pnpm db:migrate` against the local stack (Open questions 1).
- Follow-up A1 (from the INFRA-02a code review, PR #143, finding 2): `scripts/backup.sh` dumps one database with `pg_dump --no-owner` and `scripts/restore.sh` restores with `--no-privileges`. Roles live outside the database, so a restore into a fresh server has no `helpdesk_api` or `helpdesk_worker`, and the grants are stripped. Row counts pass today, so INFRA-02a was not wrong; the gap appeared once ARCH-01a added the roles and policies.

Rows copied from the accepted ADRs (source: ADR 0002, "Follow-ups"; the rows describe this story but do not name its ID):
- "`migrate()` should refuse a login that is a superuser or has `BYPASSRLS` (an option, off for tests until question 8 is done), so the guard can never silently become a bypass." (ADR 0002)
- "The db test fixture should migrate as a non-superuser owner by default, so every integration test runs in the G4 shape, not this one file (question 8)." (ADR 0002)

No row in an accepted ADR names INFRA-04 by its ID.

## Acceptance criteria

```gherkin
@INFRA-04 @integration
Scenario: Database tests migrate as the production-shape owner
  Given the shared database test fixture
  When any integration test starts a database
  Then the migrations run as a login that is not a superuser and has no BYPASSRLS
  And the app connects as helpdesk_api

@INFRA-04 @integration @security
Scenario Outline: The migration runner refuses a login that bypasses isolation
  Given a login that <kind>
  When migrate() runs with it
  Then it stops with "Migration login must not bypass row-level security" and applies nothing
  Examples:
    | kind                 |
    | is a superuser       |
    | has BYPASSRLS        |

@INFRA-04 @integration @security
Scenario: A migration that needs a superuser fails in CI
  Given a test migration that updates rows of a forced-RLS table without the guard line
  When the database tests run
  Then the migration fails and the test reports it

@INFRA-04 @worker
Scenario: A backup restores with its roles and grants
  Given a backup taken by scripts/backup.sh from the migrated database
  When scripts/restore.sh restores it into a new empty database on a server that has no application roles
  Then helpdesk_api and helpdesk_worker exist with the same table grants as in the source
  And helpdesk_api reads one workspace's rows and none of another workspace's rows in the restored database
  And helpdesk_migrator owns the restored tables and migrate() run as it reports nothing to apply

@INFRA-04 @worker @security
Scenario: The local stack migrates as the production-shape owner
  Given the compose database, whose tables were created earlier by the bootstrap login
  When scripts/db-setup.sh runs twice and then pnpm db:migrate runs
  Then the login helpdesk_migrator exists, is not a superuser and has no BYPASSRLS
  And it owns the database and every table, sequence and function in schema public
  And the migrations are up to date and the second run of the script changed nothing
```

The fourth scenario is added: source follow-up A1 (INFRA-02a code review, PR #143, finding 2; the orchestrator's step 2 brief). Its wording is mine; the first three are the draft word for word. Its last line ("And helpdesk_migrator owns the restored tables ...") was added by the architect on 15 Dec 2026, because `pg_dump --no-owner` leaves ownership with whoever restores, and without the line a restored database may refuse its next migration. The fifth scenario is the architect's answer C1 (15 Dec 2026), word for word.

## Definitions and values

| Term or number in a scenario | Value or link |
| --- | --- |
| Production-shape owner | `NOSUPERUSER NOBYPASSRLS` login that owns every table, as in ADR 0002 and the G4 migrator runbook. **Added (ADR 0002 follow-ups, G4 runbook):** it also has `CREATEROLE`, because migration `0001` creates the two app roles; it owns the database. The ARCH-01c test already builds this login (`NOSUPERUSER NOBYPASSRLS CREATEROLE`) |
| Guard line | `SET LOCAL row_security = off` first, then `NO FORCE … FORCE` (ADR 0002, ARCH-01c lint) |
| The shared database test fixture | Both fixtures: `startStack` (`packages/testing/src/containers/stack.ts`) and `startPostgres` (`packages/db/src/__fixtures__/postgres.ts`). **Added (facts at refinement)** |
| Any integration test starts a database | The 8 files that call either fixture today: `append-only`, `migrations-forced-rls`, `rls`, `roles`, `tables` and `tenant-isolation` in `packages/db/src`; `containers/stack` and `tenancy/two-tenants` in `packages/testing/src`; plus every later `*.integration.test.ts`. **Added (facts at refinement)** |
| The app connects as helpdesk_api | The fixture hands out a connection string whose login is `helpdesk_api`, and code under test uses only it. Setup, planting rows and reading back may still use the container superuser; it never runs a migration. **Added, taken from the existing comments in `stack.ts` and the ARCH-01c test** |
| Applies nothing | No table is created or changed: `schema_migration` does not exist afterwards and no application table exists. The refusal comes before the advisory lock and before `schema_migration` is created. **Added: makes the draft measurable** |
| "Migration login must not bypass row-level security" | The error message starts with this sentence; it may add the login name and the reason after it. **Added: makes the draft measurable** |
| A login that is a superuser, or has BYPASSRLS | `pg_roles.rolsuper` or `pg_roles.rolbypassrls` is true for `current_user` |
| A test migration that updates rows of a forced-RLS table without the guard line | A fixture file that runs `UPDATE ticket SET locale = 'en' WHERE locale IS NULL` and then `ALTER TABLE ticket ALTER COLUMN locale SET NOT NULL`, with no guard line. **Added, checked on 14 Dec 2026 on Postgres 18.7:** as the production-shape owner the `UPDATE` changes 0 rows (forced RLS hides them) and `SET NOT NULL` stops with SQLSTATE 23502; as a superuser both statements succeed, which is how the bug stayed hidden |
| The migration fails | `migrate()` rejects with "Migration <name> failed and was rolled back" and the cause is 23502 (not null violation), as the production-shape owner. A test that expects this passes; the same file run as a superuser must not be what the suite uses |
| The database tests run | `pnpm test:integration` for `@helpdesk/db` and `@helpdesk/testing` |
| Cluster globals (A1) | The roles of the Postgres server and their attributes, as `pg_dumpall --globals-only` writes them. Devops-engineer decides whether role password hashes are included and records it; the app roles are created without a password by migration `0001` and get one from the environment (`docs/ops/database-roles.md`) |
| Same table grants | For every table in `public`, the rows of `information_schema.role_table_grants` for `helpdesk_api` and `helpdesk_worker` are equal in the source and in the restored database |
| A server that has no application roles | A throw-away Postgres 18 container whose cluster has neither `helpdesk_api` nor `helpdesk_worker` before the restore |
| One workspace's rows and none of another's | The two-tenant helper of `packages/testing` run against the restored database as `helpdesk_api` |
| `helpdesk_migrator` | `LOGIN NOSUPERUSER NOBYPASSRLS CREATEROLE NOCREATEDB`, password from `POSTGRES_MIGRATOR_PASSWORD`. **Added (architect, C1, 15 Dec 2026)** |
| `scripts/db-setup.sh` | Connects as the bootstrap login, creates the role if missing, sets its password, makes it owner of the database, of schema `public` and of every object in it, object by object. It deletes nothing and is safe to run twice. **Added (architect, C1)** |
| `pnpm db:migrate` | Reads `MIGRATION_DATABASE_URL` only. It never falls back to `DATABASE_URL`, which from INFRA-02b is the api's login. **Added (architect, C1)** |
| Migrations are up to date; reports nothing to apply | `migrate()` finds every migration file already recorded in `schema_migration` and applies none. **Added by the drafter (15 Dec 2026): scenarios 4 and 5 use the phrase; the architect's wording is unchanged** |

## Checkable rules

- [ ] `migrate()` has no switch: no argument, option or environment variable makes it accept a superuser or `BYPASSRLS` login (checked by: scenario 2, and a source test that `packages/db/src/migrate*.ts` reads no `process.env` key except `MIGRATION_DATABASE_URL`) **[architect, C1, 15 Dec 2026; replaces the two rules about a named opt-out and its callers]**
- [ ] With only `DATABASE_URL` set, `pnpm db:migrate` exits 2 and applies nothing (checked by: a CLI test) **[architect, C1]**
- [ ] If the globals dump holds role password hashes, it is encrypted with the same age recipient as the data dump and never written to disk as plaintext; the backup folder holds no readable role name (checked by: a test that greps the written file bytes for `helpdesk_api`) **[added: SEC-09 and A1; a role dump is secret-bearing]**
- [ ] `scripts/restore.sh` still refuses the live database and any database that already has tables, and still runs in one transaction (checked by: the existing INFRA-02a restore tests keep passing) **[added: A1 must not weaken INFRA-02a's two refusals]**

## Work by lane

Order on the branch: test-engineer first (failing tests), then backend-dev, then devops-engineer.

| Agent | Delivers | Makes these scenarios pass | May touch |
| --- | --- | --- | --- |
| test-engineer (owner) | Both fixtures create the production-shape owner and migrate as it; the 8 existing database test files moved onto them; the fixture migration of scenario 3 and its test; the tests for scenarios 2, 4 and 5; the source test and the CLI test of the checkable rules; `docs/stories/INFRA-04.md` | Database tests migrate as the production-shape owner; A migration that needs a superuser fails in CI (and the tests for the other three) | `packages/testing/src/**`, `packages/db/src/__fixtures__/**`, `**/*.integration.test.ts`, `tests/infra/INFRA-04.*`, `docs/stories/INFRA-04.md` |
| backend-dev | `migrate()` refuses a superuser or BYPASSRLS login with the message above, before the lock; `migrate.cli.ts` reads `MIGRATION_DATABASE_URL` | The migration runner refuses a login that bypasses isolation | `packages/db/src/migrate*.ts` |
| devops-engineer | The backup also writes the cluster globals, encrypted; the restore applies them before the data when the roles are missing and no longer strips privileges; hand-over of the facts to docs-writer **[added for A1]**. `scripts/db-setup.sh`; `.env.example` (`POSTGRES_MIGRATOR_PASSWORD`, `MIGRATION_DATABASE_URL` placeholders); root `package.json` script `db:setup` **[added, C1: moved here from INFRA-02b]** | A backup restores with its roles and grants; The local stack migrates as the production-shape owner | `infra/backup/**`, `scripts/backup.sh`, `scripts/restore.sh`, `scripts/db-setup.sh`, `.env.example`, `package.json` (root, the `db:setup` script) |

## Interfaces

- Tables: none created or changed. The story reads `pg_roles`, `schema_migration` and `information_schema.role_table_grants`.
- Endpoints, socket events, ticket events, jobs, webhooks: none.
- Code: `startStack` (`packages/testing/src/containers/stack.ts`), `startPostgres` (`packages/db/src/__fixtures__/postgres.ts`), `migrate()` and `migrate.cli.ts` (`packages/db/src`), `scripts/backup.sh`, `scripts/restore.sh`, `scripts/db-setup.sh`, `infra/backup/backup-run.sh`.
- ADRs to read: 0002 (section "Migrations under forced RLS", its Follow-ups and question 8). PRD section 18, SEC-09.

## Security and privacy

- Personal data touched: none (synthetic seeds only). The globals dump can hold role password hashes (see the rule above); that is why it is encrypted.
- Abuse cases:
  - A migration login with BYPASSRLS would turn the guard into a silent bypass → "The migration runner refuses a login that bypasses isolation".
  - A migration that works only for a superuser reaches the first real tenant → "A migration that needs a superuser fails in CI".
  - A restore that loses grants leaves tables the app role cannot read, or a restore by hand with a bypass login to make it work → "A backup restores with its roles and grants".
  - The restore pointed at the live database → unchanged refusal, checked by the rule above.

## Test approach

- Integration tests on Testcontainers Postgres 18, as before; the two-tenant helper for the restore proof.
- A1 needs the compose stack up (it uses the `backup` service) and a second, throw-away Postgres container for "a server that has no application roles": `node --test tests/infra/INFRA-04.*.test.mjs`, in the style of `tests/infra/INFRA-02a.stack.test.mjs`. It is not part of `pnpm verify` (like `test:stack`), so the PR records one run on the Mac mini. Scenario 5 (the compose database and `scripts/db-setup.sh`) runs the same way, in the same style of file.
- Fixtures and seed data: synthetic only (the existing `seedTwoTenants`).
- @perf: none · @eval: none

**Non-functional links:** SEC-03 (tenant isolation), SEC-09 (backups)
**Out of scope:** the G4 migrator role itself (G4 runbook); `statement_timeout` (TEN-02 follow-up; the step 2 plan moves it to the G4 checklist); backups of Valkey and SeaweedFS, a weekly off-site copy and an alert on a failed nightly run (INFRA-02a follow-ups); the three open migration-lint items of ADR 0002 (backend-dev, before the first migration that copies tenant rows); `migrate(url, dir?)` (ADR 0002 follow-up; not needed unless the test-engineer cannot keep the existing `node:fs/promises` wrapper for scenario 3, in which case backend-dev adds it in this story)
**Depends on:** ARCH-01c (#162) (merged); INFRA-03 (#260, original #147) (merged, PR #261); INFRA-02a (#10) (merged; A1 changes its backup scripts); gate G0 signed (on main, 13 Dec 2026)
**Open questions:**
1. **The refusal also stops `pnpm db:migrate` against the local stack**, because the compose Postgres login is a superuser. **Answered (architect, 15 Dec 2026): option (b) as a script; no opt-out exists.** (`scripts/db-setup.sh` gives the local stack the login `helpdesk_migrator`; `migrate()` refuses a superuser or BYPASSRLS login unconditionally. Scenario 5, Definitions and Checkable rules above.)
2. **Two fixtures, and a cycle if they are merged.** `packages/db` tests cannot import `@helpdesk/testing` because `@helpdesk/testing` already depends on `@helpdesk/db`; Turborepo refuses cyclic workspace graphs (I did not run it; check with `pnpm turbo run test:integration --dry=json` on the branch). **Answered (architect, 15 Dec 2026): (a), keep both fixtures, each with the same owner setup. No shared helper and no new `@helpdesk/db` export. Since `migrate()` refuses a superuser with no switch (question 1), a fixture that drifts back to the superuser cannot migrate, so the copy carries no risk.**
3. Non-blocking. The draft says the migration "fails" for scenario 3. With a non-superuser owner an unguarded `UPDATE` does not fail by itself; it changes nothing. I defined the failing fixture as backfill plus `SET NOT NULL` (verified, see Definitions). Confirm that is the intended meaning. If the intent was "the migration lint refuses a file with no guard line", that already exists (`migration-lint`) and the scenario would add nothing.
4. Non-blocking. A1 adds a devops-engineer row to a test-engineer-owned story and moves the size from S to M. Alternative: file A1 as `INFRA-04a` (owner devops-engineer, size S, depends on nothing else here) and keep this story S. **Recommendation: keep it here** as the orchestrator asked, unless a single PR touching tests, `packages/db` and the backup scripts is too wide for review; then split.
5. Non-blocking. `docs/architecture/repo-structure.md` line 248 says migrations are "applied as the app role". ADR 0002 and `migrate()` say the owner migrates and the app roles are refused. Architect to correct the wording (docs only).
6. Non-blocking. The draft's level tag `@integration` is not in the template's tag table (INFRA-05 and INFRA-07 use it); the table's tag for the same tests is `@api`. Kept as drafted.
7. **Answered (Mohsin, 18 Dec 2026, D88): accepted.** C1 adds one new value, `POSTGRES_MIGRATOR_PASSWORD`, to `.env.example` with a placeholder; Mohsin adds it to his own `.env` by hand before the tests run. No agent creates or writes `.env`.
**Docs impact:** `docs/ops/database-roles.md` (the migration login must not be a superuser or BYPASSRLS; there is no opt-out; how the local stack gets `helpdesk_migrator` from `scripts/db-setup.sh`) and the backup and restore page (roles and grants are now in the backup) (docs-writer, from the PR)
**Test mapping:** (filled by test-engineer, Mode 1; Vitest names are the test titles, run with `-t "@INFRA-04"`)
- Scenario 1, Database tests migrate as the production-shape owner: `packages/db/src/test-fixture.integration.test.ts` ("@INFRA-04 startPostgres migrates as a non-superuser owner without BYPASSRLS and the app connects as helpdesk_api") and `packages/testing/src/containers/stack.integration.test.ts` ("@INFRA-04 startStack migrates as a non-superuser owner without BYPASSRLS and the app connects as helpdesk_api"). One test per fixture, because the story names both.
- Scenario 2, The migration runner refuses a login that bypasses isolation (Outline, 2 of 2 Examples rows): `packages/db/src/migrate.integration.test.ts` ("@INFRA-04 a login that %s: migrate() stops with the refusal and applies nothing", rows "is a superuser" and "has BYPASSRLS").
- Scenario 2, added in fix round 1 on PR #351 (security review, medium: the guard read `current_user`, not the login). Four more rows of the same test in `packages/db/src/migrate.integration.test.ts`: "switched its role at connection start (startup parameter)", "switched its role at connection start (environment)", "can assume a superuser role" and "can assume a BYPASSRLS role". Each asserts the same refusal, that nothing was applied, and that a legitimate login then migrates the same database; the test drops every role it creates.
- Scenario 3, A migration that needs a superuser fails in CI: `packages/db/src/migrations-forced-rls.integration.test.ts` ("@INFRA-04 an unguarded backfill plus SET NOT NULL fails as the owner with 23502 and is not recorded", plus its control "@INFRA-04 control: the same file run directly as a superuser succeeds, which is how the bug stayed hidden"); fixture `packages/db/src/__fixtures__/migrations/superuser-only/backfill-not-null.sql`.
- Scenario 4, A backup restores with its roles and grants: `tests/infra/INFRA-04.backup.test.mjs` (stack run, `node --test`; also holds the checkable rule that no file written by the backup holds a readable role name).
- Scenario 4, the roles file in CI (fix round 1 on PR #351, code review blocking finding and QA finding 1): `packages/db/src/backup-roles.integration.test.ts` ("@INFRA-04 the roles file applies on a server with none of the roles and recreates the same roles and memberships"). It runs `infra/backup/globals.sql` with psql on a migrated container, applies the output with `psql -q -1 -v ON_ERROR_STOP=1` on a second empty container, and compares roles and memberships. `tests/infra/INFRA-04.backup.test.mjs` now also asserts the same membership rows after the restore (with a NOLOGIN probe membership when the source has none).
- Scenario 5, The local stack migrates as the production-shape owner: `tests/infra/INFRA-04.db-setup.test.mjs` (stack run, `node --test`).
- Checkable rule, no switch in migrate(): `tests/infra/INFRA-04.static.test.mjs` (to be added to the `test:infra-static` script).
- Checkable rule, `db:migrate` reads `MIGRATION_DATABASE_URL` only: `packages/db/src/migrate.cli.integration.test.ts` (2 tests: DATABASE_URL alone exits 2 and applies nothing; MIGRATION_DATABASE_URL alone migrates).
- Checkable rule, the restore keeps its two refusals: the existing INFRA-02a restore tests (unchanged).
- Architect decision on PR #351 (18 Dec 2026), membership tests in `packages/db/src/roles.integration.test.ts` (ARCH-01a tests, changed here because the production-shape owner cannot revoke a grant it did not make): "@ARCH-01a migrate() removes a pre-existing membership of a BYPASSRLS role" is renamed and re-set-up as "@ARCH-01a migrate() removes a pre-existing membership that the owner granted" (the owner creates the role and grants it, so 0001 can revoke it); new test "@ARCH-01a migrate() fails closed on a pre-existing membership the owner cannot revoke" (a superuser grants a BYPASSRLS role: migrate() rejects with `permission denied to revoke role` and code 42501, both app roles stay members, no migration is recorded, `set_updated_at` is absent, and `connectDatabase()` refuses the app role).

## Definition of Ready (pre-assessed by devops-engineer, 14 Dec 2026; confirmed by the orchestrator on 18 Dec 2026: every box holds, the devops-engineer lane row is accepted, and the size stays M in one story)

- [x] Story follows `docs/stories/TEMPLATE.md`, with persona, goal and benefit filled in
- [x] Acceptance criteria cover happy, alternative, error and permission paths (happy: scenario 1; error: 2, 3 and 4; permission and tenant: 2 and 4)
- [x] Every scenario has the story tag, one level tag, a Given, one When and a Then (the `@integration` tag is as drafted, see Open questions 6)
- [x] Every number, threshold and term in a scenario is in Definitions and values
- [x] Dependencies are merged or explicitly stubbed (ARCH-01c, INFRA-03, INFRA-02a merged; G0 signed)
- [x] Size is S, M or L with at most 8 scenarios; anything larger has been split (M; 5 scenarios, one of them an outline of 2 rows)
- [x] Owner agent is confirmed, and Work by lane lists every agent and path the story needs (the devops-engineer row is new; the orchestrator confirms the lane addition)
- [x] Affected tables, endpoints, events and ADRs are named in Interfaces
- [x] Out of scope is filled in
- [x] Open questions that block it are answered, or the story is parked (Open questions 1 and 2 answered by the architect on 15 Dec 2026; the orchestrator confirms)

