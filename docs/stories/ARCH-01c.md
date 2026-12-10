Issue: #162

Epic: ARCH Architecture · Phase: P0 (step 1, before gate G0) · Priority: MVP · Size: M
Persona: Priya (owner)
Journey step: enabler (every later migration that changes existing data)
PRD refs: BUILD-PLAN P0 step 1, PRD section 18 (SEC-01, PRIV-01, OPS-02), ADR 0002
Owner agent: architect
Lanes: architect, backend-dev
Security review: yes

## Story

As Priya, I want every database change to check and update all companies' data, also on a hosted database, so that a data fix, an encryption change or a privacy clean-up never silently skips anyone's records.

## Context

Found in the ARCH-01b fix round (PR #158) and confirmed by its security review (finding A, comment 7563719789). On managed Postgres the migrator owns the tables but is not a superuser. Because every tenant table has FORCE ROW LEVEL SECURITY and the migrator sets no `app.tenant_id`, a migration sees no rows. So adding or validating a foreign key accepts orphan rows and marks the key valid, and an `UPDATE`, `DELETE` or `INSERT ... SELECT` on a tenant table changes nothing, all without an error. Harmless today (empty or demo data); it must be closed before any migration changes existing tenant data. Mohsin added this story to P0 on 9 Dec 2026 (G0 question 1, option A). After the Fable design review (PR #164, commit 748df8a) Mohsin added the guard scenarios on 9 Dec 2026 (option A): every new migration starts with `SET LOCAL row_security = off`, so a change the lint cannot see (a `DO` block, a called function, a trigger) fails with 42501 instead of skipping rows. TEN-02 (#14) still owns the schema drift check and the down round trip for every migration; this story only adds the rule, the template, the lint and the tests below.

## Acceptance criteria

```gherkin
@ARCH-01c @api @security
Scenario: A foreign key is refused when a row has no parent
  Given the migrator is not a superuser
  And a tenant table holds a row whose parent row does not exist
  When a migration written from the template adds the foreign key
  Then the migration fails with a foreign key violation

@ARCH-01c @api @security
Scenario: A data change reaches every tenant's rows
  Given the migrator is not a superuser
  And a tenant table holds rows for tenant A and tenant B
  When a migration written from the template updates those rows
  Then the rows of both tenants are changed

@ARCH-01c @api @security
Scenario: Every tenant table is sealed again after the template runs
  Given the migrator is not a superuser
  When every migration is applied, rolled back and applied again
  Then the RLS lint reports no problems

@ARCH-01c @unit @security
Scenario Outline: The migration lint refuses a change that skips the template
  Given a new migration that runs <statement> on an existing tenant table without the template
  When the migration lint runs
  Then it reports the migration file and the table

  Examples:
    | statement                 |
    | an added foreign key      |
    | a validated constraint    |
    | an update                 |
    | a delete                  |
    | an insert from a select   |

@ARCH-01c @unit @security
Scenario: The migration lint refuses a migration that leaves RLS unforced
  Given a new migration that turns forced RLS off on a tenant table and never turns it back on
  When the migration lint runs
  Then it reports the migration file and the table

@ARCH-01c @unit @security
Scenario: The migration lint refuses a new migration that does not start with the guard
  Given a new migration whose first statement is not the guard
  When the migration lint runs
  Then it reports the migration file

@ARCH-01c @api @security
Scenario: A hidden data change fails loudly instead of skipping rows
  Given the migrator is not a superuser
  And a tenant table holds rows for tenant A and tenant B
  When a migration that starts with the guard changes those rows inside a DO block without the template
  Then the migration fails with error 42501 and is not recorded as applied
```

## Definitions and values

| Term or number in a scenario | Value or link |
| --- | --- |
| The migrator is not a superuser | a login role created by the test with `NOSUPERUSER NOBYPASSRLS`, owning every table, and running `migrate()`: the shape of the migrator on managed Postgres (ADR 0002, G4). Never the container's superuser |
| A tenant table | a table in `TENANT_TABLES` (`@helpdesk/db/tables`) |
| The guard | `SET LOCAL row_security = off` as the first top-level statement of every up and down file numbered `0015` or later (`docs/architecture/templates/migration.md`). With it, a statement that forced RLS would filter raises `42501` instead of matching no rows |
| A DO block | a top-level `DO $$ ... $$` statement; the lint cannot see data changes inside it, so the guard protects those; the lint refuses row-security switches (`NO FORCE`, `DISABLE`) inside it |
| Error 42501 | Postgres `insufficient_privilege`, raised because row security is off and the table is still forced; the migration is rolled back and not recorded in `schema_migration` |
| The template | the pattern in `docs/architecture/templates/migration.md`, after the guard: inside the migration's own transaction, `ALTER TABLE <t> NO FORCE ROW LEVEL SECURITY` on every tenant table the statement reads or changes (both sides of a foreign key), the statement, then `ALTER TABLE <t> FORCE ROW LEVEL SECURITY` on each, with a comment saying why |
| A migration written from the template | the template's two worked examples, `packages/db/src/__fixtures__/migrations/template/add-foreign-key.sql` and `backfill.sql` (written by the architect with the template), applied after the real migrations through `migrate()` as the migrator. The tests read these files, so they fail until the template exists |
| Fails with a foreign key violation | Postgres error `23503`; the migration is rolled back and is not recorded as applied |
| The rows of both tenants are changed | read back afterwards in each tenant's context (`withTenant`), every row of tenant A and of tenant B has the new value |
| Applied, rolled back and applied again | `migrate()`, then every `.down.sql` from the newest to `0001`, then `migrate()` |
| The RLS lint reports no problems | `lintRls()` (ARCH-01a) returns an empty list |
| The migration lint | a new check over the migration files' text, exported from `@helpdesk/db` and run in `pnpm verify` |
| A new migration | numbered `0015` or later. `0001` to `0014` ran only on empty or demo data and are exempt; they are already locked by `migrate()`'s checksums |
| An existing tenant table | a tenant table that the same migration file does not create (a table created in the same file is empty) |
| Runs a statement | a top-level statement in the file, outside dollar-quoted function bodies (`$$ ... $$`) |
| Reports | returns a problem naming the file and the table; the CLI prints it and exits non-zero. A file-level problem (a missing guard, transaction control) uses table `*` |

## Checkable rules

- [ ] ADR 0002 is amended: it says forced RLS also filters the migrator's foreign-key checks and data changes, names the template as the rule, and records the options rejected: a superuser migrator (managed Postgres has none) and a migrator with `BYPASSRLS` (reverses "no role with BYPASSRLS exists") (checked by: security review, Mohsin at G0)
- [ ] `docs/architecture/templates/migration.md` holds the template with one worked example of a foreign key and one of a backfill, and the header labels for reversibility, including `Reversible: yes, destructive: <what is lost>` (security finding B on PR #158) (checked by: review)
- [ ] The template switches FORCE back on inside the same transaction, so no committed state ever has FORCE off (checked by: the round-trip scenario and the second lint scenario)
- [ ] The migration lint passes on every existing migration and runs in `pnpm verify` and CI (checked by: CI)
- [ ] The migration lint follows the spec in the PR #164 body ("Lint spec for backend-dev", Fable design review): it also reports top-level transaction control (`BEGIN`, `COMMIT`, `ROLLBACK` and their synonyms), a later statement that changes `row_security`, and a table whose protection is lifted then forced again before the statement; it matches `WITH`-led statements, `MERGE INTO`, inline `REFERENCES`, and strips single-quoted strings and `$tag$` bodies (checked by: unit tests)
- [ ] No migration `0001` to `0014` is edited (checked by: review and `migrate()` checksums)
- [ ] App roles stay `NOBYPASSRLS` and own nothing; no new role is created in a migration (checked by: `roles.integration.test.ts`)

## Work by lane

| Agent | Delivers | Makes these scenarios pass | May touch |
| --- | --- | --- | --- |
| test-engineer | the failing tests, the control fixture (the foreign key without the template), the lint fixtures, and the guard tests (fixtures copied from the template word for word) | all (the tests) | `packages/db/src/**/*.test.ts`, `packages/db/src/**/*.integration.test.ts`, `packages/db/src/__fixtures__/**` except `migrations/template/`, `docs/stories/ARCH-01c.md` |
| architect | the ADR 0002 amendment, the migration template and its two worked examples (done; Fable review 748df8a) | A foreign key is refused when a row has no parent; A data change reaches every tenant's rows; Every tenant table is sealed again after the template runs; A hidden data change fails loudly instead of skipping rows (passes through the guard alone) | `docs/adr/0002-tenancy-and-rls.md`, `docs/architecture/**`, `packages/db/src/__fixtures__/migrations/template/**` (the two worked examples only) |
| backend-dev | the migration lint (function, CLI, `package.json` script) and its wiring into `pnpm verify` | The migration lint refuses a change that skips the template; The migration lint refuses a migration that leaves RLS unforced; The migration lint refuses a new migration that does not start with the guard | `packages/db/src/migration-lint.ts`, `packages/db/src/migration-lint.cli.ts`, `packages/db/package.json` (scripts and `exports` only), the root `package.json` `verify` script only if the lint cannot run through an existing task (say so in the PR). Not migrations, not test files |

## Interfaces

- **Tables:** none added or changed. **Endpoints, socket events, jobs and webhooks:** none.
- **ADRs to read:** 0002, 0006, 0007. **ADR to amend:** 0002 (new subsection "Migrations under forced RLS").
- **New export:** `lintMigrations(dir: string): MigrationProblem[]` from `@helpdesk/db/migration-lint`, with `MigrationProblem { file: string; table: string; problem: string }`, and a CLI run as `pnpm --filter @helpdesk/db lint:migrations`.
- **Existing exports used:** `migrate`, `lintRls`, `TENANT_TABLES`, `ROLES`, `seedTwoTenants`, `withTenant`.
- **Template:** `docs/architecture/templates/migration.md`, listed in `docs/architecture/templates/README.md`.

## Security and privacy

- Personal data touched: none (synthetic seeds only, CLAUDE.md rule 7)
- Abuse cases: none directly; the risk is silent loss of integrity or of a privacy clean-up (for example a backfill that should blank stored IP addresses, or encrypt stored secrets, skipping every row)

## Test approach

- `@api`: Testcontainers Postgres 18 (as ARCH-01a). Each test creates the non-superuser migrator, migrates as it, then applies its fixture migration through `migrate()`.
- **Control, in the same file:** the same foreign key added without the template is accepted with an orphan row present, proving the test reproduces the gap. If Postgres ever stops doing this, the control fails and tells us.
- `@unit`: the migration lint runs on fixture files in `packages/db/src/__fixtures__/migrations/lint/`, one per example, plus a test that it passes on the real `packages/db/migrations/`.
- Fixtures and seed data: synthetic only.
- @perf: none
- @eval: none

**Non-functional links:** SEC-01, PRIV-01, OPS-02
**Out of scope:** the drift check and per-migration down round trip (TEN-02 #14); the G4 runbook (docs-writer, later); any change to migrations `0001` to `0014`; online (non-blocking) changes to large tables
**Depends on:** ARCH-01a (#11, merged), ARCH-01b (#113, merged)
**Open questions:** none blocking
**Docs impact:** `docs/adr/0002-tenancy-and-rls.md`, `docs/architecture/templates/`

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


**Test mapping:** Forced-RLS migrations (foreign key, backfill, round trip, controls) -> `packages/db/src/migrations-forced-rls.integration.test.ts` (describes `@ARCH-01c ...`); A hidden data change fails loudly instead of skipping rows -> same file, describe `@ARCH-01c A hidden data change fails loudly instead of skipping rows` (test `a DO block after the guard and without the template fails with 42501 and is not recorded`, plus the control `the same DO block WITHOUT the guard succeeds, is recorded and changes no row`; fixture `__fixtures__/migrations/guard/do-block.sql`; these two pass as soon as the fixture exists because the guard is plain SQL, no product code is needed); The migration lint refuses a change that skips the template -> `packages/db/src/migration-lint.test.ts` (describe `@ARCH-01c The migration lint refuses a change that skips the template`, test `@ARCH-01c reports the file and the table for %s`, 5 outline rows plus a NOT VALID row; also `@ARCH-01c lints down files too: ...`, `@ARCH-01c accepts a migration written from the template`, `@ARCH-01c accepts the template written with public. and double quotes`, the three exemptions and the real-migrations test); The migration lint refuses a migration that leaves RLS unforced -> same file (describe `@ARCH-01c The migration lint refuses a migration that leaves RLS unforced`); The migration lint refuses a new migration that does not start with the guard -> same file (describe `@ARCH-01c The migration lint refuses a new migration that does not start with the guard`: an up file and a down file); Lint spec rules (checkable rule) -> same file (describe `@ARCH-01c Migration lint spec: statements the first design missed`: WITH-led UPDATE, NO FORCE/FORCE/UPDATE/FORCE, top-level BEGIN/COMMIT, a later `row_security` statement). Fixtures: `packages/db/src/__fixtures__/migrations/lint/<example>/` and `.../guard/`.

**Test mapping (fix round 1, PR #164 reviews):** all in `packages/db/src/migration-lint.test.ts`, fixtures in `packages/db/src/__fixtures__/migrations/lint/<dir>/`. Describes `@ARCH-01c The migration lint follows the spec: ...`: tables after an unaliased table (`unaliased-using`, `unaliased-update-from-join`); FORCE switches (`no-force-with-add-column`, `no-force-if-exists`, `disable-rls`, clean case `template-ok-if-exists`); row_security through a function (`set-config-row-security`); a frozen exemption list, not a number (`exempt-list-sneaky`, `exempt-list-extra`; `exempt-old-number` now holds `0004_tickets.sql`); copying tenant rows out of RLS (`create-table-as`, `create-table-as-with-template`, `create-materialized-view`, `create-materialized-view-with-template`); E-strings (`e-string`).
