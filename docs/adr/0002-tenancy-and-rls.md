# ADR 0002: One shared schema, sealed per tenant by Postgres row-level security

- Status: Proposed. Accepted when Mohsin signs gate G0.
- Deciders: Mohsin, on the architect's recommendation. Needs security review (CLAUDE.md rule 5).
- Story: ARCH-01a (#11). Builds on ADR 0001. TEN-02 (#14) builds the API side on this.
- Amended by ARCH-01c (#162), 9 Dec 2026: section "Migrations under forced RLS" (needs security
  review), and the tenant table count (41 since ARCH-01b).
- Amended by ARCH-06, 11 and 13 Dec 2026: two notes in "How it is tested" (the API leak test
  generated from the contract; the `tenant` table reached only through five functions, which
  is the larger change), and four lines marked where they stand: decision 3 (the tenant list
  comes from `list_tenants()`), decision 4 (where `tenantId` comes from), the grants under
  "Global tables", and question 1. Nothing else in this ADR changes.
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
   `withTenant` per tenant (**amended, ARCH-06:** from TEN-01 the list comes from
   `list_tenants()`; see "The `tenant` table is reached only through five functions" below).
4. **`withTenant` is the only way application code reaches tenant data.** Fixed signature,
   exported from `@helpdesk/db/tenant`:

   ```ts
   export type TenantTx = /* the Drizzle transaction */;
   export async function withTenant<T>(tenantId: string, fn: (tx: TenantTx) => Promise<T>): Promise<T>;
   ```

   It opens one transaction, runs `set_config('app.tenant_id', tenantId, true)` (transaction-local,
   so it is safe behind a transaction-mode pooler), then runs `fn`. **The transaction is opened
   at `READ COMMITTED`, written into the `BEGIN`** (added 15 Dec 2026):
   `getDatabase().transaction(fn, { isolationLevel: 'read committed' })`, which Drizzle sends as
   `begin isolation level read committed` (read in `drizzle-orm` 1.0.0-rc.6,
   `node-postgres/session.js`). The level never comes from the server's or the role's
   `default_transaction_isolation`: the sign-in locks of ADR 0005 K8.4 rely on each statement
   seeing what was committed before it began, and a managed Postgres at G4 may set a stricter
   default. `withTenant` takes no isolation argument; a use case that needs another level is a
   change to this ADR. The code on `main` does not pass the option yet; TEN-02 adds it with
   the check below. Cost: none at run time, the same one `BEGIN`. Cheap to change.
   It throws a `TypeError` if
   `tenantId` is not a UUID and an `Error` if nested: pass `tx` down instead. `tenantId` comes from
   the session or the job payload, never from a request body (**superseded in part, ARCH-06:**
   in the API it comes from the request's host, resolved by the `tenant-context` plugin before
   the session is read, ADR 0005 K6 and ADR 0008 E3; in the worker from the job payload,
   through the tenant-job wrapper, ADR 0006 J5; never from a request body, as before).
   Repositories take `tx` as their first
   argument. `connectDatabase()` (`@helpdesk/db/client`) refuses to start on a role that is a
   superuser, has `BYPASSRLS`, owns a table or is a member of any role. Migration `0001` revokes
   every membership a pre-existing app role carries, and fails if one cannot be revoked.
5. **Migrations are hand-written SQL** in `packages/db/migrations/NNNN_<slug>.sql`, each with a
   `.down.sql`, applied by `migrate()` (advisory lock, one transaction each, checksum so a merged
   file is never edited). The Drizzle files in `src/schema/<area>.ts` are a typed mirror with
   columns only; isolation never depends on the ORM. drizzle-kit is not used. From `0015` on,
   every migration file starts with the guard line, and one that reads existing tenant rows uses
   the block: see section "Migrations under forced RLS" below.

**Tenant-owned tables** (`TENANT_TABLES`, 41: the 38 of ARCH-01a plus `ticket_event`,
`outbox_event` and `audit_event` from ARCH-01b): `tenant_settings`; `organization`,
`organization_domain`, `user`, `group`, `group_membership`; `ticket_counter`, `ticket`, `comment`,
`attachment`, `ticket_field`, `ticket_field_value`, `ticket_cc`, `ticket_metrics`, `ticket_event`;
`chat_session`; `view`, `macro`, `trigger`, `automation`, `automation_fire`; `sla_policy`,
`schedule`, `holiday`, `ticket_sla_timer`; `kb_category`, `kb_section`, `kb_article`,
`kb_revision`, `kb_translation`, `kb_feedback`; `outbox_event`; `webhook`, `webhook_delivery`,
`slack_connection`; `email_domain`, `allow_block_rule`, `suspended_email`; `ai_call_log`, `intent`;
`audit_event`. The list in `packages/db/src/tables.ts` is the master; `tables.integration.test.ts`
fails if it and the database disagree.

**Global tables** (`GLOBAL_TABLES`, 2): `tenant` (id, subdomain, region: the API must turn a host
name into a tenant before any tenant context exists; it holds no settings and no personal data;
the API may select and insert, the worker may select, nobody may update or delete;
**superseded from TEN-01, ARCH-06:** those grants are revoked and five functions take their
place, see "The `tenant` table is reached only through five functions" below) and
`schema_migration` (migration bookkeeping; the app roles have no rights on it).

**Differences from PRD section 14**, all deliberate:

- `tenant` is split: the registry row is global; every setting is in `tenant_settings`, under RLS.
- `user.email` is lower-case `text`, not `citext`, and there is no GIN index on `ticket.tags` or
  `kb_translation.search_vector` (see Consequences).
- `user.password_hash`, `user.totp_secret_enc`, `identity_link` and `session` are not here: sign-in
  tables come with ADR 0005 (ARCH-02c). `ticket_event`, `outbox_event` and `audit_event` were added
  by ARCH-01b (#113; ADR 0006 and 0007).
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
  subject to forced RLS, migrations follow "Migrations under forced RLS" below.

## How it is tested (fitness checks)

All in `packages/db/src`, run by `pnpm verify` against Postgres 18 in Testcontainers:

- `rls.integration.test.ts`: `lintRls()` reads the catalog and fails naming any table without
  `tenant_id uuid NOT NULL`, RLS enabled and forced, the exact policy, or a foreign key lacking
  `tenant_id`. Also `pnpm --filter @helpdesk/db lint:rls`.
- `tenant-isolation.integration.test.ts`: tenant B reads, updates and deletes no tenant A row in
  any of the 41 tables (on the two append-only tables, `ticket_event` and `audit_event`, a refusal
  with `42501` also counts); no context and empty context return zero rows.
- `roles.integration.test.ts`: neither role is a superuser, has `BYPASSRLS`, owns a table or is a
  member of any role; `migrate()` strips a pre-existing membership; `connectDatabase()` refuses a
  role that is a member of a superuser or `BYPASSRLS` role.
- `tables.integration.test.ts`: the two lists equal the catalog, each table exactly once.
- `migrations-forced-rls.integration.test.ts` and `migration-lint.test.ts`: see "Migrations under
  forced RLS" below.
- **Not covered here:** `withTenant` and `connectDatabase` have no committed test. TEN-02 (#14)
  must add them (nesting, bad ID, setting gone after commit, guard refuses the owner, and the
  isolation level: the row below, added 15 Dec 2026).

| Check | Story | Fails when |
| --- | --- | --- |
| On a pool whose connections are opened with `default_transaction_isolation` set to `serializable` (the connection option `-c default_transaction_isolation=serializable`), `current_setting('transaction_isolation')` read inside `withTenant(A)` is `read committed`; the same for `withTenant(B)` (added 15 Dec 2026) | TEN-02 | the level inside `withTenant` follows the connection, role or server default |

### Testing note added by ARCH-06 (11 Dec 2026): the API leak test is generated from the contract

Accepted by Mohsin on 11 Dec 2026 (default 14 of the step 2 plan, which numbers this answer A7);
effective when this note merges. The tests above prove isolation in the database. This note says
how TEN-02 proves it through the API before any record route is shipped.

1. The API leak test is generated from the contract and from the app's own route list (Fastify
   `onRoute`). It fails when a mounted operation with a record ID in its path has no case and
   is not on a frozen exemption list.
2. At TEN-02's merge no record route is shipped. The test therefore registers **real contract
   operations** (for example `getTicket`) with handlers defined in `packages/testing`, through
   the real `registerContract` and the real plugin chain, reading the real table through
   `withTenant`. The path, the schema and the capability are real; only the handler is test code.
3. A test asserts that `buildApp()` with production options mounts none of those handlers.
4. Each case seeds two workspaces, acts as B on B's host with A's record ID, and expects the
   404 of ADR 0008 E2 (row 5), byte-identical to an unknown ID, with A's rows unchanged.

**What this does not prove:** at TEN-02's merge the scenario is proven for the plugin chain and
the database, not for a shipped ticket route, because none exists. The first shipped record
routes arrive in P0 with IAM-07 (users, invitations) and join the test with no edit; "ticket 42"
on shipped code is proven by TKT-01a in P1.

Options: test-only handlers on real contract operations (chosen); wait for the first shipped
route (TEN-02 could not prove its own scenario at merge); one hand-written test per route (a
new route is forgotten). Forecast: prevents a record route shipping with no cross-tenant test.
Cheap to change: the generator is test code.

| Check | Story | Fails when |
| --- | --- | --- |
| The generated leak test covers every mounted operation with a record ID | TEN-02 | an operation has no case and is not exempt, or B receives any data of A, or a row of A changes |
| `buildApp()` in production mode mounts no test handler | TEN-02 | a test handler is reachable |
| The shipped user and invitation routes pass the same test | IAM-07 | the 404 differs from an unknown ID on a shipped route |
| The shipped ticket routes pass the same test | TKT-01a | as above |

### Note added by ARCH-06 (13 Dec 2026): the `tenant` table is reached only through five functions

This records a decision already made, with the names the step 2 stories use: at G0 Mohsin
replaced "the global `tenant` table is readable without a tenant context" by a
`SECURITY DEFINER` host lookup built in TEN-01, following the ARCH-01a security review; the
step 2 plan and TEN-01's refinement added the other four functions.
Effective when TEN-01 merges; until then the grants in "Global tables" above stand.

1. TEN-01's migration revokes `SELECT, INSERT` on `tenant` from `helpdesk_api` and `SELECT`
   from `helpdesk_worker`. After it, neither app role can read or write `tenant` directly.
2. Five functions take their place. Each is `SECURITY DEFINER` (it runs with its owner's
   rights, not the caller's), has `SET search_path = pg_catalog, pg_temp`, is owned by
   the migrator, reads or writes only the global `tenant` table, and has `EXECUTE` revoked from
   PUBLIC and granted to the roles named here only. Two rules close the temporary schema
   (corrected 13 Dec 2026, security review of PR #258, finding 2):
   - **`pg_temp` is named, and named last.** A path that leaves it out is the unsafe form:
     Postgres then searches the session's temporary schema first for table names, before
     `pg_catalog`, and an app role may create temporary tables. A caller could put a temporary
     table called `tenant` in front of the real one, and on a pooled connection it would stay
     for the next request.
   - **Every table in the five bodies is written with its schema**, `public.tenant`, never
     `tenant`. Either rule alone is enough; both are required, so one mistake does not open
     the function.

   This is the form the other definer functions already have (`erase_ticket_event_free_text`
   in ADR 0006, `purge_audit_event` in ADR 0007): `pg_catalog, pg_temp`, every table qualified.
   `public` is not in the path because nothing is looked up by a bare name. The functions in
   migrations `0001` to `0014` that have `pg_catalog, public` run as their caller, not as
   their owner, and are not changed.

   | Function | Does | Refuses | Granted to |
   | --- | --- | --- | --- |
   | `resolve_tenant_by_subdomain(text)` | Returns `(id, activated_at)` for a subdomain: the host lookup of the `tenant-context` plugin, before any tenant context exists | | `helpdesk_api`, `helpdesk_worker` |
   | `current_tenant()` | No argument. Returns `(id, subdomain, activated_at)` for `app.tenant_id` | Raises when the setting is unset | `helpdesk_api`, `helpdesk_worker` |
   | `register_tenant(uuid, text)` | Inserts the registry row at signup, inside `withTenant` for the new ID | A duplicate subdomain; and any call where `$1` differs from `app.tenant_id` | `helpdesk_api` |
   | `activate_tenant()` | No argument. Sets `activated_at` for the tenant in `app.tenant_id`, once, only while it is null (ADR 0005 K12) | Takes no ID, so it cannot name another tenant | `helpdesk_api` |
   | `list_tenants()` | Returns `SETOF uuid`: the IDs only, for `forEachTenant` (ADR 0006 J6) | | `helpdesk_worker` |

3. Only `register_tenant` takes a tenant ID, and it compares it with `app.tenant_id`.
   `current_tenant()` and `activate_tenant()` take no argument and act on `app.tenant_id`.
   `resolve_tenant_by_subdomain` and `list_tenants()` are not bound to a tenant context; they
   return registry data only: IDs, the subdomain and `activated_at`. The `tenant` table holds
   no settings and no personal data, and that stays true.
4. `activate_tenant()` does not check that a verified owner exists (added 15 Dec 2026;
   considered in the security delta review of PR #258, question 7). The check is made by its
   one caller, `activateTenant(tx)` in `tenancy.repository.ts`, as `helpdesk_api` under RLS
   (TEN-01). A source test in TEN-01 keeps it the only caller (added 15 Dec 2026; the row
   below). A definer function that reads `"user"` would need the first exemption in the
   definer lint, and it would not stop a compromised API login, which can set `is_verified`
   itself. Since D74 and D77 (17 Dec 2026) that caller is itself called only by
   `markEmailVerified`, in the transaction that sets `is_verified` with proof of the
   mailbox and proof of the password both present (ADR 0005 K14; corrected 17 Dec 2026:
   under D63 it ran inside `verifyEmail`, which set the owner's first password).
5. No function deletes a `tenant` row (added 17 Dec 2026, D63). A signup that is never
   finished keeps its row, and so its subdomain, until IAM-09 (#291) releases it; that
   story proposes the sixth function in an amendment to this ADR, and until it merges the
   count stays five (ADR 0005 K14.10).
6. A command that support runs by hand gets no role of its own (added 17 Dec 2026, D68 and
   D70; ADR 0005 K14.6). INFRA-33's command, which sends a link to set a new password for an
   unfinished sign-up that its holding page cannot help (a forgotten password, a lock or
   used-up limits; D79: the page itself sends the email again and changes the address), runs in `apps/worker` as `helpdesk_worker`, finds the workspace with
   `resolve_tenant_by_subdomain` and does all its work inside one `withTenant`, so RLS
   keeps it to that workspace as it keeps any job. No role with `BYPASSRLS` is added and
   the runbook holds no hand-typed SQL. `helpdesk_worker` has no `EXECUTE` on
   `activate_tenant()` or `register_tenant` (the table above; TEN-01's check row below
   proves it), so the command can neither activate nor create a workspace. Options: the
   worker role (chosen: no new login to guard, and the audit rule that only worker code
   writes a row with no request already fits, ADR 0007 section 3); the API role from a
   script (it can activate a workspace, which support must never do); a support role (a
   third login and its grants, for one command).

Options: definer functions with named grants (chosen; a caller gets one answer per call and
cannot list subdomains); keep the direct `SELECT` (a query bug in the API could read the full
customer list; replaced at G0 following the ARCH-01a security review); RLS on `tenant` itself (the host
lookup runs before a tenant is known, so it would need a bypass). Forecast: prevents one
workspace listing, registering or activating another. Cost of changing later: cheap, the
functions are five short SQL bodies and one migration; cost now: one migration and a grant
test. G4: nothing here blocks the move; definer functions work the same on managed Postgres.
Verified on 13 Dec 2026 in the Postgres 18 documentation (`CREATE FUNCTION`, "Writing SECURITY
DEFINER Functions Safely", and `search_path` in "Client Connection Defaults"): `EXECUTE` is
granted to PUBLIC on a new function by default, which is why the revoke is stated for each one
and the function is created, revoked and granted in one migration transaction; the temporary
schema is searched first when the path does not name it, and only for tables and types, never
for functions or operators. Not run here: the temporary-table test below, which TEN-01 writes.

| Check | Story | Fails when |
| --- | --- | --- |
| Each app role can call only the functions granted to it; a direct `SELECT` on `tenant` fails for both; no function is executable by PUBLIC | TEN-01 | a role calls a function not granted to it, or reads the table |
| Inside `withTenant(A)`: B stays unregistered and inactive whatever is passed to `register_tenant` and however `activate_tenant()` is called; `current_tenant()` returns A only and raises with no tenant set; `helpdesk_worker` can call neither `register_tenant` nor `activate_tenant()` | TEN-01 | B's row is created or changed, or a row of B is returned |
| The definer lint passes all five: none reads a tenant table; each has a fixed `search_path` whose last entry is `pg_temp` and which names no schema an app role can create in (a path that does not name `pg_temp` fails); the body names the table only as `public.tenant`; none is executable by PUBLIC | TEN-02b (the lint), TEN-01 (the functions) | a function fails any of the four |
| A source test: the text `activate_tenant(` appears in exactly one source file outside `packages/db/migrations/**` and outside test files, `tenancy.repository.ts`, inside `activateTenant(tx)`, which makes the verified-owner check before the call (added 15 Dec 2026, item 4) | TEN-01 | a second file calls the function, or the call moves out of `activateTenant(tx)` |
| As `helpdesk_api`, in one session: create a temporary table named `tenant` holding a row that maps workspace A's subdomain to B's ID, then call `resolve_tenant_by_subdomain` for A's subdomain and `current_tenant()` inside `withTenant(A)`: both return A's real row. The same as `helpdesk_worker` with `list_tenants()`: the planted ID is not returned | TEN-01 | a function reads the temporary table, so a lookup can be pointed at another workspace |

## Revisit when

Search or tag filters miss PERF-07 for the largest tenant; a customer contract demands physical
separation; or a Postgres upgrade changes how policies are printed (the lint then fails loudly).

## Questions Mohsin checks at G0

1. Is it acceptable that `tenant` (subdomain list) is readable without a tenant context?
   **Answered at G0:** no; TEN-01 replaces the direct read with definer functions (the note
   "The `tenant` table is reached only through five functions" above).
2. Do you accept search and tag filters scanning one tenant's rows instead of using an index?
3. Are the role names `helpdesk_api` and `helpdesk_worker` final? They are hard to rename later.
4. Do you accept hand-written SQL migrations with a Drizzle mirror, and no drizzle-kit?
5. Is every difference from PRD section 14 listed above acceptable?

## Migrations under forced RLS (ARCH-01c, #162)

**Context.** Forced RLS applies to the table owner too. The migrator owns every table, is not a
superuser on managed Postgres, and sets no `app.tenant_id`. So inside a migration the policy
matches no row, and every statement that reads tenant rows through a query is filtered
**silently** (found in ARCH-01b, security finding A on #158):

- `ADD ... FOREIGN KEY` (also an inline `REFERENCES`) and `VALIDATE CONSTRAINT`: Postgres checks
  existing rows with one query that RLS filters to nothing, so orphans are accepted and the key is
  marked valid. (The Postgres manual says key checks always bypass row security. That holds for
  the per-row checks and cascades, not for this one-off check when the owner is under FORCE; the
  control test proves it.)
- `UPDATE`, `DELETE`, `INSERT ... SELECT`, `CREATE TABLE ... AS SELECT` and a plain `SELECT` see no
  rows and change nothing. The same is true after `WITH`, in a `DO` block, in a function the
  migration calls, and in a trigger that fires on a changed row (`ticket_event_assign_seq()` reads
  `ticket`). A backfill that should encrypt secrets or blank stored IP addresses would skip every row.

Not affected, because Postgres reads the table directly: `CHECK`, `SET NOT NULL`, index builds,
column type changes, `TRUNCATE`, and the per-row key checks and cascades. `INSERT ... VALUES` fails
loudly. Tests did not see the gap because the container's superuser bypasses RLS.

**Options.**

1. **A superuser migrator.** Rejected: managed Postgres has none, and tests would again not match G4.
2. **A migrator with `BYPASSRLS`.** The simplest: no template and no table locks. Rejected: it
   reverses rule 3 ("no role with `BYPASSRLS` exists"); it is permanent and silent (every statement
   of every migration, and anyone holding that login, reads and writes across tenants, with
   `WITH CHECK` off for good); and it is not portable (only a superuser, or since Postgres 16 a
   role that has `BYPASSRLS` itself, can hand it out, so it depends on the host). It also cannot
   be combined with the guard of option 5: for a role with `BYPASSRLS`, `row_security = off` stops
   raising `42501` and becomes a real bypass of every policy, with no error. The "fail loudly"
   property would be gone and nothing would say so.
3. **Set `app.tenant_id` and loop over tenants inside the migration.** Rejected: works for a
   backfill but not for a key check (with one tenant set, the check still misses the others'
   orphans), and it needs `DO` blocks the lint cannot read.
4. **Leave tenant tables unforced, or add a policy that admits the migrator.** Rejected: FORCE is
   what makes anything running as the owner fail closed (a function owned by the migrator, an app
   started with the migrator's login by mistake), and `lintRls()` requires it.
5. **Lift FORCE for the owner on the named tables, inside the migration's transaction, behind a
   guard that turns a filtered statement into an error.** Chosen.

**Decision.** From migration `0015` on, three rules, all written out in
`docs/architecture/templates/migration.md`:

1. **The guard, in every file.** The first statement of every up and down file is
   `SET LOCAL row_security = off`. It bypasses nothing: until the commit, Postgres raises `42501`
   ("query would be affected by row-level security policy") for any statement a policy would
   filter, instead of returning no rows. It is in every file, not only in files with a block,
   because the statements the lint cannot see (`DO`, functions, triggers) are the ones whose author
   gets no reminder to add it.
2. **The block, around each statement that reads tenant rows.** For each statement in "Context" on
   a tenant table that the same file does not create: `SET LOCAL lock_timeout = '5s'`;
   `ALTER TABLE <t> NO FORCE ROW LEVEL SECURITY` on every tenant table the statement or its
   triggers read or change (both sides of a key, parents first); the statement;
   `ALTER TABLE <t> FORCE ROW LEVEL SECURITY` on each; a comment saying why. **Every `NO FORCE`
   and `FORCE` line is a top-level statement of the file**, never inside a `DO` block, a function
   body or a string run with `EXECUTE`: the lint and the reviewer follow the block by its
   top-level lines, and a switch hidden in a body gets past the guard and `lintRls()`.
   The lint refuses `NO FORCE` or `DISABLE ROW LEVEL SECURITY` in any of those places.
3. **Tenants stay apart inside the block.** While the block is open the migrator reads and writes
   every tenant's rows in the listed tables, and only the text of the statement keeps tenants
   apart. So:
   - **Match on `tenant_id`.** Every join, subquery and `FROM` or `USING` list between tenant
     tables includes `a.tenant_id = b.tenant_id`, or compares the composite key
     (`(a.tenant_id, a.<x>_id) = (b.tenant_id, b.id)`); every `GROUP BY`, `DISTINCT ON` and window
     includes `tenant_id`. A composite foreign key stops a row pointing at another tenant's row,
     not a value being copied from one.
   - **Tenant rows never leave RLS.** They are written only into a table in `TENANT_TABLES`, with
     the `tenant_id` of the row they were read from. The lint refuses, also inside the block and
     when it finds an existing tenant table in the statement: `CREATE TABLE ... AS`,
     `SELECT ... INTO`, `CREATE MATERIALIZED VIEW`, `INSERT ... SELECT` into a non-tenant table,
     and any statement with an `INSERT`, `UPDATE` or `MERGE` (also inside a `WITH` query) whose
     target is a `GLOBAL_TABLES` entry or a table created in the same file. What it misses is
     under "Known limits of the lint".

   Wrong, although it passes the lint and the guard (every tenant's tickets take one tenant's
   default locale):
   `UPDATE ticket t SET locale = s.default_locale FROM tenant_settings s WHERE t.locale IS NULL`.
   Right: the same statement with `WHERE s.tenant_id = t.tenant_id AND t.locale IS NULL`.
   **The lint cannot check the `tenant_id` match, so review must:** the template's review
   checklist (its section 6) goes into the PR of every migration, and every migration is
   security-reviewed (CLAUDE.md rule 5).

While FORCE is off, `WITH CHECK` does not bind the migrator, so a migration never changes
`tenant_id`. The block also reaches `ticket_event` and `audit_event`: their append-only grants
(ADR 0006, 0007) bind the app roles, not the owner, so a migration that changes their rows says
why in its header. Migrations `0001` to `0014` are exempt from both rules: they ran only on empty
or demo data, `migrate()` checksums forbid editing them, `0013`'s `VALIDATE` ran on an empty table,
and `0004` and `0013` would fail under the guard.

**Why it is safe.**

- FORCE concerns only the owner. The app roles are filtered whether FORCE is on or off, so NO
  FORCE gives them nothing. The owner could always lift FORCE; the block makes that visible,
  scoped to named tables, linted and reviewed.
- `ALTER TABLE ... NO FORCE` takes an ACCESS EXCLUSIVE lock held until commit, and FORCE is back
  on before commit, so no other session and no committed state ever sees it off. A failure rolls
  back everything, FORCE included.
- The guard can only add errors. To a role without `BYPASSRLS`, `row_security = off` grants no
  access (it is what `pg_dump` uses), `SET LOCAL` ends with the transaction whether it commits or
  fails, and it works behind a transaction-mode pooler. A tenant table left out of the block
  raises `42501` naming it. For a key both sides are needed: with only one lifted the check raises
  `42501` naming the other. Without the guard, lifting only the parent accepts orphans again,
  which is why the guard is a rule and not advice.
- **What it does not make safe.** Inside the block nothing in the database separates tenants for
  the migrator. A statement that mixes them (rule 3) passes the lint, the guard and every test on
  an empty database. Rule 3 and review are the only controls; see "Revisit when".

**The cost: the lock.** ACCESS EXCLUSIVE blocks the app's reads and writes on every listed table
until the migration commits. At MVP size (2 to 25 agents, demo data until G4) that is seconds or
less. On a large table at G4 it is downtime for those tables for as long as the scan or the update
runs, and it removes the benefit of splitting `NOT VALID` from `VALIDATE`. `lock_timeout` bounds
the wait to get the lock, so a migration fails fast (error `55P03`, rolled back, safe to run
again) rather than queue all traffic behind it; it does not bound how long the lock is then held.
The lint does not check the `lock_timeout` line; review does. Online changes are out of scope; the
path when needed is a worker job that loops over tenants with `withTenant` in small batches (no
block needed, RLS applies normally), plus the schema change in a migration.

**Bounding the time the lock is held: `statement_timeout`, not set by the template yet.**
`SET LOCAL statement_timeout = '<n>s'` after the `lock_timeout` line makes Postgres cancel a
statement that runs longer (`57014`); the file rolls back, FORCE included. Options: (a) the
template sets it in every block now; (b) the template names it and a migration adds it only when
its story gives the number. Chosen: (b), until G4. Why:

- It would bound nothing today. Until G4 every migration runs on empty or demo tables, also on
  the first production install.
- The number is a guess without real table sizes and an agreed outage limit. Too low fails sound
  migrations; too high protects nothing.
- It is a partial bound: it counts per statement, so a block of three statements holds the lock
  for up to three times the value. The full bound is `transaction_timeout` (Postgres 17), which
  ends the session, so `migrate()` would need a change and a test.
- No scenario in ARCH-01c tests it, and a line in every migration should have a test.

Cost of adding it later: cheap (one line in the template, for new files). It must be decided, with
a test, before the first migration that runs on real tenant data (follow-ups).

**Cost of changing later:** cheap. It is a rule for new files, a lint and a template. Moving to
option 2 later only deletes lines.

**How it is tested (fitness checks).**

- `migrations-forced-rls.integration.test.ts` runs every migration, and every down, as a role
  created `NOSUPERUSER NOBYPASSRLS` that owns every table. Controls prove the gap (a key without
  the block accepts an orphan; an `UPDATE` changes 0 rows). The two worked examples in
  `packages/db/src/__fixtures__/migrations/template/` must fail with `23503` on an orphan, change
  tenant A's and tenant B's rows, and leave `lintRls()` empty after apply, roll back, apply.
  Because the guard raises when a statement is planned, not when it finds rows, this run also
  fails on any later migration that reads a tenant table outside a block, on an empty database.
- `lintMigrations()` (`pnpm --filter @helpdesk/db lint:migrations`, in `pnpm verify` and CI) reads
  every migration file, up and down, except the 14 that exist today (a fixed list of names that
  never grows, not a number test). It splits each file into top-level statements and applies its
  rules to them with comments, string literals and dollar-quoted bodies removed; two searches
  (`row_security`, and row security switched off) also read the strings and bodies. It reports
  the file and the table for:
  - a first statement that is not the guard (table `*`; nothing else is then reported for that
    file); a later statement that names `row_security`, also inside a string or a body, as in
    `set_config` (table `*`); a top-level `BEGIN`, `COMMIT` or `ROLLBACK` (table `*`);
  - a top-level statement of a kind in "Context" (or a `MERGE`) that names an existing tenant
    table while that table is not lifted at that point in the file;
  - a copy of tenant rows out of RLS, also inside the block, for every existing tenant table
    named anywhere in the statement (one whole-word search, `tenantTablesNamed`, so a table after
    a subquery or a function in a `FROM` list or inside a bracketed join is found): a statement
    that starts with `CREATE TABLE ... AS`, `SELECT ... INTO`, `CREATE MATERIALIZED VIEW` or
    `INSERT ... SELECT` into a non-tenant table; and (the general copy rule, security findings M1
    and L5) any statement with an `INSERT`, `UPDATE` or `MERGE` whose target is a `GLOBAL_TABLES`
    entry or a table created in the same file. In that search `group` and `user` count as tables
    only when written in double quotes or directly after `FROM`, `JOIN`, `USING`, `INTO` or
    `UPDATE`, so `GROUP BY`, `user` and `current_user` are not reported;
  - `NO FORCE` or `DISABLE ROW LEVEL SECURITY` written inside a `DO` block, any other
    dollar-quoted body or a string (finding L6; the table, or `*` when the name cannot be read);
  - a table left with FORCE off or RLS disabled at the end of the file (after a `DISABLE`, both
    `ENABLE` and `FORCE` must follow).
- **Known limits of the lint** (checked against `migration-lint.ts` at `9cf4998`). It reads text,
  so it is an early warning. The template (its section 5) lists each limit and what covers it:
  - Statements inside `DO` blocks, functions the migration calls, triggers and views are not
    read (row security switched off is the one exception, above): the guard raises `42501`.
  - Outside the copy rules (a plain `SELECT`, or a write to a tenant table), a tenant table is
    found only straight after `FROM`, `JOIN` or `USING` (each name of a comma list; inside
    subqueries and `WITH` queries too). A table after a subquery or a function in a `FROM` list,
    or inside a bracketed join, is missed there, and the guard raises `42501` if it is not
    lifted. The copy rules search the whole statement (fix round 3), so they do not have this
    limit.
  - Copies the lint misses, review only (the source is lifted, so the guard is silent):
    `COPY ... TO`; a copy inside a `DO` block or a function, or through a view; a copy from a
    tenant table created in the same file; a `SELECT ... INTO` or `CREATE TABLE ... AS` that is
    not the start of the statement (`WITH ... SELECT ... INTO`,
    `EXPLAIN ANALYZE CREATE TABLE ... AS`); and a table of a schema other than `public` as the
    target of `CREATE TABLE ... AS`, `UPDATE`, `MERGE`, `WITH ... INSERT` or `INSERT ... TABLE`.
    The last two groups were found in the fix round 3 recheck: lint follow-up (a).
  - Row security switched off in a body through SQL joined from pieces
    (`EXECUTE 'NO ' || 'FORCE ...'`): review only. That takes intent, not a slip.
  - False reports, no risk. In a statement the copy rules search, a column or an alias spelled
    like a tenant table (`comment`, `view`, `trigger`) is reported, and so every
    `CREATE MATERIALIZED VIEW` is reported for the table `view`, whatever it reads. A quoted
    column called `"user"` or `"group"`, and an unquoted `user` straight after `FROM`, are still
    reported. Filling a new tenant table from an existing one in the file that creates it is
    refused, also when the new table is in `TENANT_TABLES`: this is kept on purpose (the
    template says: create it in one migration, fill it in the next). The two text searches fire
    on their words in a message, or in a comment inside a body. A `FROM` inside an expression
    (`extract(year FROM x)`) is read as a table.
  - The `lock_timeout` line: review only.
  - A down file run by hand outside a transaction: template rule 9, until TEN-02 (#14).
- **No fitness check: the `tenant_id` match of rule 3.** No test, lint or constraint fails when a
  join inside a block leaves out `tenant_id`. It is checked by review alone (the template's
  checklist; code review, security review, and Mohsin at G2). This is the weakest part of the
  decision and it is stated here so that nobody assumes the lint covers it.
- **Checked by hand** (throwaway container, Postgres 18.7, owner without superuser, 9 Dec 2026,
  removed afterwards): `NO FORCE` holds `AccessExclusiveLock`; under the guard a forced table
  raises `42501` even when empty, for `UPDATE`, `WITH ... UPDATE`, a `DELETE` inside `WITH`,
  `CREATE TABLE AS`, `SELECT`, a `DO` block and a trigger that reads a second table, and each of
  these is silent without it; a key raises `42501` with neither or one side lifted and `23503`
  with both; per-row key checks and cascades work across a forced table; `CHECK`, `SET NOT NULL`,
  `CREATE INDEX`, a type change, `CREATE VIEW` and `CREATE POLICY` are untouched by the guard; a
  `LANGUAGE sql` function over a forced table cannot be created under it (`plpgsql` can); run
  outside a transaction, `SET LOCAL` only warns, and a failure after `NO FORCE` leaves the table
  unforced.
- **Checked by hand, fix round 1** (same set-up, two seeded tenants, removed afterwards): the
  "wrong" statement of rule 3 gave tenant B's tickets tenant A's locale and the "right" one did
  not; with only `ticket` lifted the right one raised `42501` naming `tenant_settings`; inside the
  block a `WITH ... INSERT INTO <new table without RLS> SELECT ...` copied both tenants' tickets
  with no error; a read through a view, `TABLE ticket` and a function in `FROM` raised `42501` on
  a forced table; `statement_timeout` cancelled with `57014`, the rollback left the table forced,
  and it counts per statement; `transaction_timeout` ended the session (`25P04`); and after
  `ALTER ROLE ... BYPASSRLS` the guard raised nothing and one `UPDATE` with no block changed both
  tenants' tickets.
- **Checked by running the lint, fix rounds 2 and 3** (scratch migrations outside the repo,
  removed afterwards: 76 at `627c0a1`, 67 at `9cf4998`): each "reports" and "misses" statement
  above, and each row of the template's section 5 that is about the lint, was run. At `627c0a1`,
  inside a block with `ticket` lifted, `CREATE TABLE x AS SELECT t.* FROM (SELECT 1) s, ticket t`
  linted clean, as did the same shape written as `SELECT ... INTO` and as
  `CREATE MATERIALIZED VIEW`. At `9cf4998` all three are refused, and so is
  `INSERT INTO scratch.x SELECT ...` with `ticket` anywhere in it. Still clean at `9cf4998`,
  inside the same block: `WITH q AS (SELECT * FROM ticket) SELECT * INTO x FROM q` and
  `CREATE TABLE scratch.x AS SELECT * FROM ticket`. On Postgres 18.7 (throwaway container, owner
  without superuser, two tenants, removed afterwards) the forms found in this recheck
  (`WITH ... SELECT ... INTO`, `EXPLAIN ANALYZE CREATE TABLE ... AS` and the five other-schema
  targets) each copied both tenants' rows inside the block with no error.

**Revisit when** a migration must change a table too large to lock for a few seconds, Postgres
changes how owners and FORCE interact (the controls fail), we move to a host that forbids
`ALTER TABLE ... NO FORCE` for the owner (none known), or a migration with a missing `tenant_id`
match gets past review and is found after merge (review alone is then not enough: move data
changes that join tenant tables to a worker job under `withTenant`, where RLS separates tenants
again).

**Follow-ups** (for the orchestrator; none is in this story).

- TEN-02's down runner runs each down file as one transaction, stops at the first error, runs
  `lintRls()` afterwards and handles `Reversible: no`. Until it exists a down is run by hand as in
  the template. TEN-02 (#14) should carry this as an acceptance criterion, not as a note.
- Migration lint. **Done in this story** (`6c42ee0`, `627c0a1`, `9cf4998`): the general copy
  rule (any statement that writes to a `GLOBAL_TABLES` entry or a table created in the same file
  and names a tenant table); the refusal of row security switched off inside a body or a string;
  the same whole-statement search for `CREATE TABLE ... AS`, `SELECT ... INTO`,
  `CREATE MATERIALIZED VIEW` and `INSERT ... SELECT` (was (a)); `GROUP BY`, `user` and
  `current_user` no longer reported as tables (was part of (b)).
  **Decided** (the rest of (b)): filling a table created in the same file from an existing
  tenant table stays refused, also when the new table is in `TENANT_TABLES`. The rule is two
  migrations (template rule 7); revisit only if a story cannot be split that way.
  **Still open** (backend-dev, tests first, before the first migration that copies or moves
  tenant rows): (a) refuse the copies found in the fix round 3 recheck: `WITH ... SELECT ... INTO`,
  and a target in a schema other than `public` (`CREATE TABLE s.x AS`, `UPDATE s.x`,
  `MERGE INTO s.x`, `WITH ... INSERT INTO s.x`, `INSERT INTO s.x TABLE t`); (b) do not report the
  `VIEW` of `CREATE MATERIALIZED VIEW` as the tenant table `view`; (c) report a statement inside
  a block that names two tenant tables, or one twice, and has no `tenant_id` in it. (c) is a
  rough check: it would catch the "wrong" example of rule 3, not every missing match.
- `statement_timeout` in the block: decide the number and add a test (`57014`, not recorded,
  `lintRls()` empty) before the first migration that runs on real tenant data (G4).
- `migrate()` should refuse a login that is a superuser or has `BYPASSRLS` (an option, off for
  tests until question 8 is done), so the guard can never silently become a bypass.
- The db test fixture should migrate as a non-superuser owner by default, so every integration
  test runs in the G4 shape, not this one file (question 8).
- G4 runbook: the migrator is a dedicated role, `NOSUPERUSER NOBYPASSRLS CREATEROLE`, that owns
  the database; never the host's built-in admin login, which on some hosts (Neon, for example)
  carries `BYPASSRLS`. Take a backup before any down labelled `destructive`.
- `migrate(url, dir?)` would let tests apply fixtures without mocking `node:fs/promises`.
- Done (fix round 2): ADR 0006 section 4 said "follow-up for ADR 0002"; it now points to this
  section.

### Questions Mohsin checks at G0 (ARCH-01c)

6. **The lock.** A migration that changes or checks existing rows stops the app reading and
   writing those tables until it finishes: under a second today, longer as tables grow. It gives
   up after 5 seconds if it cannot get the tables (the deploy is then run again), and a change too
   big for this becomes a background job instead. Do you accept that? Recommended: yes; the number
   is cheap to change.
7. **No bypass login.** The simpler design gives the migration login a permanent right to skip
   tenant isolation: no template and no lock. We keep "no login skips isolation" and lift the
   protection per migration, per named table, with a guard. The price is the lock in question 6,
   one extra line in every migration, and at G4 a dedicated migration login instead of the host's
   admin login. Do you agree? Recommended: yes; switching to the bypass later is cheap, the other
   direction is not, because by then nobody has checked what the bypass let through. One risk
   stays with either design and no tool catches it: while a migration has the protection lifted,
   a data fix that matches rows of two tables without also matching the company can copy one
   company's data into another's. Only review catches that, so every migration PR carries a
   checklist with that line, and you see it at G2.
8. **Tests in the production shape.** Today one test file runs migrations as a login that is not
   a superuser; the rest use the container's superuser, which hides this kind of bug. Do you want
   a small test-engineer story that makes it the default for every database test? Recommended:
   yes, before the first P1 migration.
