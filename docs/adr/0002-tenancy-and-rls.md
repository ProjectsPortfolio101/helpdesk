# ADR 0002: One shared schema, sealed per tenant by Postgres row-level security

- Status: Proposed. Accepted when Mohsin signs gate G0.
- Deciders: Mohsin, on the architect's recommendation. Needs security review (CLAUDE.md rule 5).
- Story: ARCH-01a (#11). Builds on ADR 0001. TEN-02 (#14) builds the API side on this.
- Amended by ARCH-01c (#162), 9 Dec 2026: section "Migrations under forced RLS" (needs security review).
- Longer than one page on purpose: it carries the table lists and the PRD differences.

## Context

Every workspace (tenant) must be unable to read or change another's data (PRD sections 14, 17 and
18; SEC-01; CLAUDE.md rule 4). A single forgotten `WHERE tenant_id = ...` in application code is
the failure to prevent, so the database itself must refuse. It has to run on one Mac mini now and
on a managed EU Postgres at G4 without a rewrite.

## Options

1. **Shared tables with `tenant_id` and row-level security (RLS).** One schema, one migration run.
   Postgres filters every query by tenant. Costs: every table needs the policy, and some indexes
   cannot be used (see Consequences).
2. **One schema per tenant.** Strong separation, but every migration runs once per tenant, and
   connection pooling and Drizzle types get harder. Slow and fragile beyond a few hundred tenants.
3. **One database per tenant.** Strongest separation; highest cost and operations load. Wrong for
   small teams on a free tier.
4. **Shared tables, filters in application code only.** Cheapest; one missed filter is a leak and
   no test can prove there is none.

## Decision

Option 1. It is the only option where a coding mistake cannot leak data and the cost stays flat as
tenants grow. Changing it later is a **one-way door** (every table, query and test depends on it).

Rules every later story follows literally:

1. **Columns and keys.** A tenant-owned table has `tenant_id uuid NOT NULL REFERENCES tenant (id) ON
   DELETE CASCADE`. Its primary key starts with `tenant_id`. A foreign key between two tenant-owned
   tables includes `tenant_id` on both sides, so a row can never point at another tenant's row.
2. **Policy.** Each tenant-owned table has RLS enabled and forced, and one policy with exactly this
   text in both `USING` and `WITH CHECK`:
   `tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid`.
   With no tenant set, or an empty one, it matches no row and raises no error (fails closed).
   `nullif` is needed because a pooled connection keeps `''`, not NULL, after a transaction ends.
   Extra `RESTRICTIVE` policies are allowed (IAM-06 agent scope); they can only remove rows.
3. **Roles. This story owns them.** Migration `0001` creates `helpdesk_api` (apps/api) and
   `helpdesk_worker` (apps/worker), exported as `ROLES` from `@helpdesk/db/roles`. Both are
   `NOSUPERUSER NOBYPASSRLS NOINHERIT NOCREATEDB NOCREATEROLE`, own nothing and belong to no role.
   A third role, the migrator, owns the tables and is used only by `pnpm db:migrate`. Migrations
   hold no password: operations sets each role's password outside the repo. No role with
   `BYPASSRLS` exists. A job that covers all tenants reads the `tenant` list and loops, one
   `withTenant` per tenant.
4. **`withTenant` is the only way application code reaches tenant data.** Fixed signature,
   exported from `@helpdesk/db/tenant`:

   ```ts
   export type TenantTx = /* the Drizzle transaction */;
   export async function withTenant<T>(tenantId: string, fn: (tx: TenantTx) => Promise<T>): Promise<T>;
   ```

   It opens one transaction, runs `set_config('app.tenant_id', tenantId, true)` (transaction-local,
   so it is safe behind a transaction-mode pooler), then runs `fn`. It throws a `TypeError` if
   `tenantId` is not a UUID and an `Error` if nested: pass `tx` down instead. `tenantId` comes from
   the session or the job payload, never from a request body. Repositories take `tx` as their first
   argument. `connectDatabase()` (`@helpdesk/db/client`) refuses to start on a role that is a
   superuser, has `BYPASSRLS`, owns a table or is a member of any role. Migration `0001` revokes
   every membership a pre-existing app role carries, and fails if one cannot be revoked.
5. **Migrations are hand-written SQL** in `packages/db/migrations/NNNN_<slug>.sql`, each with a
   `.down.sql`, applied by `migrate()` (advisory lock, one transaction each, checksum so a merged
   file is never edited). The Drizzle files in `src/schema/<area>.ts` are a typed mirror with
   columns only; isolation never depends on the ORM. drizzle-kit is not used. From `0015` on, a
   migration that reads existing tenant rows follows the template in section "Migrations under
   forced RLS" below.

**Tenant-owned tables** (`TENANT_TABLES`, 38): `tenant_settings`; `organization`,
`organization_domain`, `user`, `group`, `group_membership`; `ticket_counter`, `ticket`, `comment`,
`attachment`, `ticket_field`, `ticket_field_value`, `ticket_cc`, `ticket_metrics`; `chat_session`;
`view`, `macro`, `trigger`, `automation`, `automation_fire`; `sla_policy`, `schedule`, `holiday`,
`ticket_sla_timer`; `kb_category`, `kb_section`, `kb_article`, `kb_revision`, `kb_translation`,
`kb_feedback`; `webhook`, `webhook_delivery`, `slack_connection`; `email_domain`,
`allow_block_rule`, `suspended_email`; `ai_call_log`, `intent`.

**Global tables** (`GLOBAL_TABLES`, 2): `tenant` (id, subdomain, region: the API must turn a host
name into a tenant before any tenant context exists; it holds no settings and no personal data;
the API may select and insert, the worker may select, nobody may update or delete) and
`schema_migration` (migration bookkeeping; the app roles have no rights on it).

**Differences from PRD section 14**, all deliberate:

- `tenant` is split: the registry row is global; every setting is in `tenant_settings`, under RLS.
- `user.email` is lower-case `text`, not `citext`, and there is no GIN index on `ticket.tags` or
  `kb_translation.search_vector` (see Consequences).
- `user.password_hash`, `user.totp_secret_enc`, `identity_link` and `session` are not here: sign-in
  tables come with ADR 0005 (ARCH-02c). `ticket_event`, `outbox_event` and `audit_event` come with
  ARCH-01b (#113).
- `ticket_counter` is added (ADR 0003). `suspended_email.from` is `from_address` (reserved word).
  View and macro `visibility` is three columns (`visibility`, `visibility_group_ids`,
  `visibility_user_id`).
- `slack_connection`, `email_domain`, `allow_block_rule` and `intent` have no columns in the PRD;
  they hold the minimum, and the owning stories extend them.

## Consequences

- A new table costs one copied block of SQL and one line in `tables.ts`; the lint fails otherwise.
- **Search cost.** Under RLS, Postgres uses an index for a query condition only when its operator
  is leakproof. Equality and ordering on `uuid`, `text`, `integer` and `timestamptz` are;
  `citext`, array (`@>`), full-text (`@@`) and trigram operators are not. So tag filters and search
  scan one tenant's rows (found through the `tenant_id` index), never the whole table. Fine at
  2 to 25 agents; it is the first thing to watch against PERF-07 (search under 500 ms).
- The Drizzle mirror can drift from the SQL. The two-tenant seed writes every tenant table through
  it, which catches a wrong column name but not every type. See follow-ups in the PR.
- G4: nothing blocks the move. Managed Postgres has no superuser; the migrator needs only
  `CREATEROLE` and ownership, and `pg_trgm` is a trusted extension. Because that migrator is
  subject to forced RLS, data-changing migrations follow "Migrations under forced RLS" below.

## How it is tested (fitness checks)

All in `packages/db/src`, run by `pnpm verify` against Postgres 18 in Testcontainers:

- `rls.integration.test.ts`: `lintRls()` reads the catalog and fails naming any table without
  `tenant_id uuid NOT NULL`, RLS enabled and forced, the exact policy, or a foreign key lacking
  `tenant_id`. Also `pnpm --filter @helpdesk/db lint:rls`.
- `tenant-isolation.integration.test.ts`: tenant B reads, updates and deletes no tenant A row in
  any of the 38 tables; no context and empty context return zero rows.
- `roles.integration.test.ts`: neither role is a superuser, has `BYPASSRLS`, owns a table or is a
  member of any role; `migrate()` strips a pre-existing membership; `connectDatabase()` refuses a
  role that is a member of a superuser or `BYPASSRLS` role.
- `tables.integration.test.ts`: the two lists equal the catalog, each table exactly once.
- `migrations-forced-rls.integration.test.ts` and `migration-lint.test.ts`: see "Migrations under
  forced RLS" below.
- **Not covered here:** `withTenant` and `connectDatabase` have no committed test. TEN-02 (#14)
  must add them (nesting, bad ID, setting gone after commit, guard refuses the owner).

## Revisit when

Search or tag filters miss PERF-07 for the largest tenant; a customer contract demands physical
separation; or a Postgres upgrade changes how policies are printed (the lint then fails loudly).

## Questions Mohsin checks at G0

1. Is it acceptable that `tenant` (subdomain list) is readable without a tenant context?
2. Do you accept search and tag filters scanning one tenant's rows instead of using an index?
3. Are the role names `helpdesk_api` and `helpdesk_worker` final? They are hard to rename later.
4. Do you accept hand-written SQL migrations with a Drizzle mirror, and no drizzle-kit?
5. Is every difference from PRD section 14 listed above acceptable?

## Migrations under forced RLS (ARCH-01c, #162)

**Context.** Forced RLS applies to the table owner too. The migrator owns every table, is not a
superuser on managed Postgres, and sets no `app.tenant_id`. So inside a migration the policy
matches no row, and two things fail **silently** (found in ARCH-01b, security finding A on #158):

- `ADD ... FOREIGN KEY` and `VALIDATE CONSTRAINT`: Postgres checks existing rows with one query that
  RLS filters to nothing, so orphans are accepted and the key is marked valid.
- `UPDATE`, `DELETE` and `INSERT ... SELECT` (also in a `DO` block or a function the migration
  calls) see no rows and change nothing. A backfill that should encrypt secrets or blank stored IP
  addresses would skip every row.

Not affected, because Postgres reads the table directly: `CHECK`, `SET NOT NULL`, index builds,
`TRUNCATE`. Tests did not see it because the container's superuser bypasses RLS.

**Options.**

1. **A superuser migrator.** Rejected: managed Postgres has none, and tests would again not match G4.
2. **A migrator with `BYPASSRLS`.** Rejected: reverses rule 3 ("no role with `BYPASSRLS` exists"),
   not every host grants it, and it lifts RLS for every statement of every migration for good,
   instead of for the named tables of one transaction.
3. **Set `app.tenant_id` and loop over tenants inside the migration.** Rejected: works for a
   backfill but not for a key check (with one tenant set, the check still misses the others'
   orphans), and it needs `DO` blocks the lint cannot read.
4. **Lift FORCE for the owner on the named tables, inside the migration's transaction.** Chosen.

**Decision.** From migration `0015` on, every statement above on a tenant table that the same file
does not create uses the block in `docs/architecture/templates/migration.md`: `SET LOCAL
lock_timeout = '5s'`; `SET LOCAL row_security = off` (the guard); `ALTER TABLE <t> NO FORCE ROW
LEVEL SECURITY` on every tenant table the statement reads or changes (both sides of a key, parents
first); the statement; `ALTER TABLE <t> FORCE ROW LEVEL SECURITY` on each; a comment saying why.
While FORCE is off, `WITH CHECK` does not bind the migrator, so a migration never changes
`tenant_id`. Migrations `0001` to `0014` are exempt: they ran only on empty or demo data, `migrate()`
checksums forbid editing them, and `0013`'s `VALIDATE` ran on an empty table.

**Why it is safe.**

- FORCE concerns only the owner. The app roles are filtered whether FORCE is on or off, so NO
  FORCE gives them nothing. The owner could always lift FORCE; the block makes that visible,
  scoped to named tables, linted and reviewed.
- `ALTER TABLE ... NO FORCE` takes an ACCESS EXCLUSIVE lock held until commit (checked on 18.7), and
  FORCE is back on before commit, so no other session and no committed state ever sees it off.
  A failure rolls back everything, FORCE included.
- The guard turns a forgotten table into error `42501` ("query would be affected by row-level
  security policy") instead of a silent no-op, also inside `DO` blocks (checked on 18.7). Both
  sides of a key are listed because, without the guard, lifting only the child makes every row
  look like an orphan, and lifting only the parent accepts orphans again; with it, both raise `42501`.

**The cost: the lock.** ACCESS EXCLUSIVE blocks the app's reads and writes on every listed table
until the migration commits. At MVP size (2 to 25 agents, demo data until G4) that is seconds or
less. On a large table at G4 it is downtime for those tables for as long as the scan or the update
runs, and it removes the benefit of splitting `NOT VALID` from `VALIDATE`. `lock_timeout` makes the
migration fail fast rather than queue all traffic behind it. Online changes are out of scope; the
path when needed is a worker job that loops over tenants with `withTenant` in small batches (no
block needed, RLS applies normally), plus the schema change in a migration.

**Cost of changing later:** cheap. It is a rule for new files, a lint and a template.

**How it is tested (fitness checks).**

- `migrations-forced-rls.integration.test.ts` runs every migration as a role created `NOSUPERUSER
  NOBYPASSRLS` that owns every table. Controls prove the gap (a key without the block accepts an
  orphan; an `UPDATE` changes 0 rows). The two worked examples in
  `packages/db/src/__fixtures__/migrations/template/` must fail with `23503` on an orphan, change
  tenant A's and tenant B's rows, and leave `lintRls()` empty after apply, roll back, apply.
- `lintMigrations()` (`pnpm --filter @helpdesk/db lint:migrations`, in `pnpm verify` and CI) reads
  every file numbered `0015` or later, up and down, and reports file and table for: a statement in
  the "Context" list on an existing tenant table without `NO FORCE` before it and `FORCE` after it,
  and any `NO FORCE` without a later `FORCE` on the same table.
- At run time, the guard line.

**Revisit when** a migration must change a table too large to lock for a few seconds, Postgres
changes how owners and FORCE interact (the controls fail), or we move to a host that forbids
`ALTER TABLE ... NO FORCE` for the owner (none known).

**Follow-ups.** `migrate()` could set `row_security = off` itself for files from `0015`, so the
guard does not depend on the author (it cannot apply to `0001` to `0014`: `0004` creates a
`LANGUAGE sql` function over `ticket_counter` and `0013` validates a key, and both fail under it).
`migrate(url, dir?)` would let tests apply fixtures without mocking `node:fs/promises`. TEN-02's down
runner must run each down as one transaction and handle `Reversible: no`.

### Questions Mohsin checks at G0 (ARCH-01c)

6. Do you accept that a migration changing existing data locks those tables for the app until it
   commits, and that very large changes become worker jobs instead (online migrations out of scope)?
7. Do you agree to keep "no role with `BYPASSRLS`" and lift FORCE per migration instead?
8. Should `migrate()` enforce the guard itself from `0015` on (recommended: a small backend-dev
   story), rather than relying on the template line?
9. Is a 5-second `lock_timeout` right, accepting that a busy moment makes the deploy retry?
