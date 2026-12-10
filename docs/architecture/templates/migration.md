# Template: SQL migration

**Copy to:** `packages/db/migrations/NNNN_<slug>.sql` and `packages/db/migrations/NNNN_<slug>.down.sql`
(`NNNN` is the next free number; `<slug>` is kebab-case).
**Test:** the story's `*.integration.test.ts` in `packages/db/src` (Testcontainers Postgres 18, migrated
as a migrator that is **not** a superuser). A new tenant table also needs its line in `tables.ts`.
**Rules:** ADR 0002 (tenancy, and its section "Migrations under forced RLS"). Hand-written SQL, never
edited after merge, run by `migrate()` in **one transaction per file**, so no file has `BEGIN`,
`COMMIT` or `ROLLBACK`. Every file is security-reviewed (CLAUDE.md rule 5).
**Checked by:** `pnpm --filter @helpdesk/db lint:migrations` (in `pnpm verify`), `lintRls()`, the
guard line at run time, and the reviewer. The lint reads text and has limits (section 5): rule 11
is checked by review alone, and so are the copies of rule 12 that the lint misses (section 6).

## 1. The header and the guard (every up and down file)

```sql
-- Migration NNNN_<slug> (<story ID>, ADR <NNNN>).
-- Phase: <expand | backfill | contract>. Reversible: <one label from the list below>.
-- Tenant tables read or changed: <table, table> (forced RLS lifted inside this transaction only).
--   or: Tenant tables read or changed: none (schema only).
--
-- <What this migration does and why, in plain words.>

SET LOCAL row_security = off; -- guard: a filtered statement raises 42501
```

- **The guard is the first statement of every file numbered `0015` or later**, up and down, also
  when the file is schema only. (The lint goes by file name, not by number: it reads every file
  except the 14 that exist today.) Copy the line exactly. It gives no access. From that line to the
  commit, Postgres raises error `42501` ("query would be affected by row-level security policy for
  table ...") for any statement that forced RLS would filter, instead of silently returning no
  rows. Never switch it back on and never write `row_security` a second time in the file.
- **Phase.** `expand` adds things old code ignores (tables, nullable columns, indexes). `backfill`
  changes existing rows. `contract` removes or tightens (drops, `NOT NULL`, foreign keys, CHECKs).
  Never expand and contract the same column in one file.
- **Reversible:** use exactly one of these labels:
  - `Reversible: yes, lossless.` The down restores the earlier state and loses no data.
  - `Reversible: yes, destructive: <what is lost>.` The down runs but loses data. Name it, for
    example `destructive: drops pending outbox events and empties webhook_delivery in every tenant`.
    Before running such a down outside a test, take a backup (G4 runbook).
  - `Reversible: no, <why>.` Only with Mohsin's approval in the PR. The down file holds only the
    guard and
    `DO $$ BEGIN RAISE EXCEPTION 'NNNN_<slug> cannot be reversed: restore from backup'; END $$;`.
- The down file's first line: `-- Down for NNNN_<slug>. <What it loses, or "Loses nothing.">`
  Its first statement is the guard. Its last statement:
  `DELETE FROM schema_migration WHERE name = 'NNNN_<slug>';`

## 2. The forced-RLS block (any statement that reads existing tenant rows)

**Why.** The migrator owns the tables but is not a superuser (managed Postgres). Every tenant table
has `FORCE ROW LEVEL SECURITY` and a migration sets no `app.tenant_id`, so a statement that reads
tenant rows sees **no rows**: a foreign key accepts orphans and is marked valid, and an `UPDATE`,
`DELETE` or `INSERT ... SELECT` changes nothing. Without the guard no error is raised. With the
guard the statement fails with `42501` until it is inside the block.

**When it is required.** In a file numbered `0015` or later, for each statement that does one of
these on a tenant table (`TENANT_TABLES`) that this file does not create:

| Statement | Tables to list |
| --- | --- |
| `ALTER TABLE ... ADD ... FOREIGN KEY`, also with `NOT VALID`, also an inline `ADD COLUMN ... REFERENCES` | the table **and** the referenced table |
| `ALTER TABLE ... VALIDATE CONSTRAINT` | the table, and the referenced table if it is a foreign key |
| `UPDATE`, `DELETE`, `MERGE` | the table, and every tenant table in `FROM`, `USING`, `JOIN` or a subquery |
| `INSERT ... SELECT` | the target and every tenant table the `SELECT` reads |
| `SELECT` | every tenant table read |
| any of the above after `WITH` | the same |
| a trigger that fires on a row the statement changes and reads a tenant table | that table too. Example: any `INSERT` into `ticket_event` fires `ticket_event_assign_seq()`, which reads `ticket` |
| any of the above inside a `DO` block or a function the migration calls | the same. The `NO FORCE` and `FORCE` lines stay top-level, before and after the `DO` block or the call (rule 2). The lint cannot see these statements or the trigger case; the guard and the reviewer can |

Not required, because Postgres reads the table directly or checks one row at a time: `ADD CHECK`,
`SET NOT NULL`, `CREATE INDEX`, `ADD UNIQUE`, `ADD COLUMN` without `REFERENCES`, `ALTER COLUMN ...
TYPE`, `TRUNCATE`, `CREATE VIEW`, `CREATE POLICY`, and the foreign-key checks and cascades that an
`UPDATE` or `DELETE` sets off in **other** tables. Down files follow the same rules.

Never allowed when it reads a tenant table, with or without the block, because the copy has no RLS
(rule 12): `CREATE TABLE ... AS`, `SELECT ... INTO`, `CREATE MATERIALIZED VIEW`, and an `INSERT`,
`UPDATE` or `MERGE` (also after `WITH`) that writes to a table that is not in `TENANT_TABLES`. The
lint also refuses such a write to a table created in the same file, even one that is in
`TENANT_TABLES` (rule 7).

**The block, in this order, with nothing else between its parts:**

```sql
-- Fail fast instead of queueing the app's traffic behind this migration's locks.
SET LOCAL lock_timeout = '5s';

-- Why NO FORCE: <one line: the key check / the backfill must see every tenant's rows>.
-- NO FORCE exempts only the owner, locks the table (ACCESS EXCLUSIVE) until commit, and is undone
-- below in this same transaction, so no committed state and no other session ever sees it off.
ALTER TABLE <parent_table> NO FORCE ROW LEVEL SECURITY;
ALTER TABLE <child_table> NO FORCE ROW LEVEL SECURITY;

<the statement or statements>

-- Sealed again before commit: lintRls() must find every tenant table forced.
ALTER TABLE <parent_table> FORCE ROW LEVEL SECURITY;
ALTER TABLE <child_table> FORCE ROW LEVEL SECURITY;
```

Rules for the block, followed literally:

1. One `NO FORCE` line and one `FORCE` line per listed table, parents first (a referenced table
   before the table that references it). Write each name as in the statement (`"user"`, `view`);
   the lint ignores `public.` and double quotes.
2. Every `FORCE` line is in the **same file** as its `NO FORCE` line, after the statement. A file
   never contains `BEGIN`, `COMMIT` or `ROLLBACK`: one would end the transaction with `FORCE` off.
   **Every `NO FORCE` and `FORCE` line is a top-level statement of the file**, written out as in
   the block above: never inside a `DO` block, a function body or a string (`EXECUTE '...'`,
   `format(...)`). The lint and the reviewer follow the block by its top-level lines. The lint
   refuses a file in which `NO FORCE ROW LEVEL SECURITY` or `DISABLE ROW LEVEL SECURITY` appears
   inside a `DO` block, any other `$$` body or a string ("the template must be top-level
   statements"). When a `DO` block or a called function needs the block, put the `NO FORCE` lines
   before it and the `FORCE` lines after it. The template never uses `DISABLE ROW LEVEL SECURITY`.
3. If the migration fails with `42501` naming a table, that table is missing from the block. Add
   its two lines. Never remove the guard and never give the migrator `BYPASSRLS`: for a role with
   `BYPASSRLS` the guard line stops raising `42501` and becomes a real bypass of every policy, with
   no error.
4. While `FORCE` is off the policy's `WITH CHECK` does not apply to the migrator. **Never change
   `tenant_id`**, and an `INSERT ... SELECT` copies `tenant_id` from the row it reads, never a literal.
5. Triggers fire as usual (for example `set_updated_at`). Say so in the header if it matters.
6. `ticket_event` and `audit_event` are append-only for the app roles (ADR 0006, 0007), but not for
   the migrator inside the block. A migration that updates or deletes their rows says why in its
   header, and the reviewer checks it against those ADRs.
7. A table created in the same file is empty, so the lint asks for no block. Give it its foreign
   keys inside `CREATE TABLE` (no check runs), and fill it **before** its own `FORCE ROW LEVEL
   SECURITY` line. A key added later with `ALTER TABLE`, or a statement after that line, needs the
   block like any other table. **Never fill it from an existing tenant table in the same file:**
   the lint reads an `INSERT`, `UPDATE` or `MERGE` on a table created in the file that names an
   existing tenant table as a copy out of RLS (rule 12) and refuses it, also when the new table
   is in `TENANT_TABLES`. Create the table in one migration and fill it in the next, inside the
   block, with both tables listed.
8. A function that reads a tenant table is written in `LANGUAGE plpgsql`: a `LANGUAGE sql` one
   cannot be created under the guard (Postgres plans its body at once and raises `42501`). Every
   function body is `$$`-quoted, never `BEGIN ATOMIC`: the lint skips `$$` bodies only.
9. A down file is run as one transaction that stops at the first error:
   `psql --single-transaction -v ON_ERROR_STOP=1 -f <file>`, then `pnpm --filter @helpdesk/db lint:rls`.
   Outside a transaction `SET LOCAL` only prints a warning, and a failure after `NO FORCE` leaves
   the table unforced.
10. **Locks and timeouts.** The block stops the app's reads and writes on every listed table from
    the `NO FORCE` line until the commit (not until the `FORCE` line), so nothing slow follows the
    block in the same file. `lock_timeout` limits the wait for the lock, not the time it is held.
    **The lint does not check the `lock_timeout` line; the reviewer does** (section 6). If a
    statement would take more than a few seconds, stop and ask the architect (ADR 0002, "The cost").
    The way to limit the time the lock is held is `SET LOCAL statement_timeout = '<n>s';` directly
    after the `lock_timeout` line, with `<n>` above 5: Postgres cancels a statement that runs
    longer (error `57014`) and the file rolls back, FORCE included. The template does **not** set
    it. Add it only when the story or the architect gives the number: until G4 every migration
    runs on empty or demo tables, so it would limit nothing, and the right number needs real table
    sizes (ADR 0002, "The cost").
11. **Match on `tenant_id`.** Inside the block the migrator sees every tenant's rows in every
    listed table, and only the text of the statement keeps tenants apart. In a statement that
    names two tenant tables, or one tenant table twice, tie every pair together on `tenant_id`: in
    each `JOIN ... ON`, each `FROM` or `USING` list (in its `WHERE`), and each subquery (`IN`,
    `EXISTS`, a scalar subquery, a `WITH` query), write `a.tenant_id = b.tenant_id`, or compare the
    composite key: `(a.tenant_id, a.<x>_id) = (b.tenant_id, b.id)`. An `id` alone is not enough: the
    keys are `(tenant_id, id)`. Every `GROUP BY`, `DISTINCT ON` and window (`OVER`) on a tenant
    table includes `tenant_id` (`GROUP BY tenant_id, ...`, `PARTITION BY tenant_id`). A foreign key
    stops a row pointing at another tenant's row; it does not stop a value being copied from one.
    **The lint cannot check this rule, so the reviewer must** (section 6).
12. **Tenant rows never leave RLS.** Rows and values read from a tenant table are written only
    into a table in `TENANT_TABLES`, and each written row carries the `tenant_id` of the row it
    was read from. Never copy them into anything else: a new table without the policy, a temporary
    table, a materialized view (it cannot have RLS at all), or a global table such as `tenant`.
    The lint refuses these top-level statements, also inside the block, and reports every
    existing tenant table named anywhere in them. Where the table stands does not matter: after
    a subquery or a function in a `FROM` list, inside a bracketed join, or in a subquery.
    - A statement that starts with `CREATE TABLE <name> AS`, `SELECT ... INTO`,
      `CREATE MATERIALIZED VIEW`, or `INSERT ... SELECT` into a table that is not in
      `TENANT_TABLES`.
    - A statement of any first word (`WITH ... INSERT`, a `WITH` query that deletes and returns
      rows) that contains an `INSERT`, `UPDATE` or `MERGE` whose target is a `GLOBAL_TABLES`
      entry or a table created in the same file.

    The rule also holds for the copies the lint misses (section 5), which only review catches:
    `COPY ... TO`; a copy inside a `DO` block or a function, or through a view;
    `WITH ... SELECT ... INTO`; and a copy into a table of a schema other than `public`
    (`CREATE TABLE scratch.x AS ...`, `UPDATE scratch.x ... FROM ticket`). If a migration needs
    a working copy, create a tenant table the normal way in one migration (`tenant_id`, the
    policy, its line in `tables.ts`), fill it in a later migration inside the block (rule 7),
    and drop it in a later one still.

**Rule 11, wrong and right.** Both statements pass the lint and the guard when `tenant_settings`
and `ticket` are in the block. Run on Postgres 18.7 with two tenants whose defaults are `de` and `fr`:

```sql
-- WRONG: nothing ties the two tables together, so every ticket of every tenant takes the default
-- locale of one tenant_settings row that Postgres picks. Tenant B's tickets got tenant A's 'de'.
UPDATE ticket t SET locale = s.default_locale
  FROM tenant_settings s
 WHERE t.locale IS NULL;

-- RIGHT: each ticket takes its own tenant's default.
UPDATE ticket t SET locale = s.default_locale
  FROM tenant_settings s
 WHERE s.tenant_id = t.tenant_id AND t.locale IS NULL;
```

**Rule 12, wrong and right.** Wrong, and refused by the lint also inside the block:
`CREATE TABLE ticket_backup AS SELECT * FROM ticket;` (every tenant's tickets in a table with no
policy). Also refused: `UPDATE tenant g SET subdomain = t.subject FROM ticket t WHERE ...` (a
tenant's value in a global table). Right: create `ticket_backup` as a tenant table in one
migration, and in the next one, inside the block with `ticket` and `ticket_backup` listed, fill it
with `INSERT INTO ticket_backup (tenant_id, ...) SELECT t.tenant_id, ... FROM ticket t;`.

## 3. Worked example: adding a foreign key

The full file is `packages/db/src/__fixtures__/migrations/template/add-foreign-key.sql`; the
integration test `migrations-forced-rls.integration.test.ts` runs it with an orphan row and expects `23503`.

```sql
-- Migration 0015_<slug> (<story ID>, ADR 0002).
-- Phase: contract. Reversible: yes, lossless. The down drops view_visibility_user_fkey.
-- Tenant tables read or changed: "user", view (forced RLS lifted inside this transaction only).
--
-- Adds the foreign key from a personal view to its owner. A view row whose owner is missing fails
-- the migration with 23503, and the whole file rolls back.

SET LOCAL row_security = off; -- guard: a filtered statement raises 42501

SET LOCAL lock_timeout = '5s';
-- Why NO FORCE: the key check must see every tenant's rows on both sides; with only one side
-- lifted the guard stops the migration with 42501. Undone below in this transaction.
ALTER TABLE "user" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE view NO FORCE ROW LEVEL SECURITY;

ALTER TABLE view
  ADD CONSTRAINT view_visibility_user_fkey FOREIGN KEY (tenant_id, visibility_user_id)
  REFERENCES "user" (tenant_id, id) ON DELETE CASCADE;

ALTER TABLE "user" FORCE ROW LEVEL SECURITY;
ALTER TABLE view FORCE ROW LEVEL SECURITY;
```

Its down (`0015_<slug>.down.sql`), which reads no rows, so it has the guard and no block:

```sql
-- Down for 0015_<slug>. Loses nothing.
SET LOCAL row_security = off; -- guard: a filtered statement raises 42501
ALTER TABLE view DROP CONSTRAINT IF EXISTS view_visibility_user_fkey;
DELETE FROM schema_migration WHERE name = '0015_<slug>';
```

## 4. Worked example: a backfill

The full file is `packages/db/src/__fixtures__/migrations/template/backfill.sql`; the test checks
that every ticket of tenant A and of tenant B changed.

```sql
-- Migration 0016_<slug> (<story ID>, ADR 0002).
-- Phase: backfill. Reversible: yes, destructive: which tickets had no locale before is lost; the
-- down leaves 'en' on them.
-- Tenant tables read or changed: ticket (forced RLS lifted inside this transaction only).
--
-- Gives every ticket with no locale the default 'en', in every tenant, in one transaction.
-- Fires ticket_set_updated_at, so updated_at moves on the changed rows.

SET LOCAL row_security = off; -- guard: a filtered statement raises 42501

SET LOCAL lock_timeout = '5s';
-- Why NO FORCE: the UPDATE must reach every tenant's tickets. Never change tenant_id here.
ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY;

UPDATE ticket SET locale = 'en' WHERE locale IS NULL;

ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
```

Its down changes no rows (the earlier `NULL`s are not recorded), so it is only:

```sql
-- Down for 0016_<slug>. Leaves 'en' on the backfilled tickets (see the up file's header).
SET LOCAL row_security = off; -- guard: a filtered statement raises 42501
DELETE FROM schema_migration WHERE name = '0016_<slug>';
```

## 5. What the lint cannot see

The lint reads the text of the file. It is an early warning, not proof. This table says what
covers each gap. "Review only" means no tool stops the mistake. Checked against
`packages/db/src/migration-lint.ts` at commit `9cf4998`; a change to the lint updates this table
in the same PR.

| The lint does not check | What covers it |
| --- | --- |
| The `tenant_id` match of rule 11 (joins, subqueries, `FROM` and `USING` lists, `GROUP BY`, windows) | **Review only** (section 6). |
| Statements inside a `DO` block, a function the migration calls, or a trigger; a read through a view; the referenced table of a `VALIDATE CONSTRAINT`; and, in a statement that is not one of rule 12's refused copies (a plain `SELECT`, or an `UPDATE`, `DELETE`, `INSERT` or `MERGE` on a tenant table), `TABLE <t>` and a tenant table that does not come straight after `FROM`, `JOIN` or `USING` (after a subquery or a function in a `FROM` list, or inside a bracketed join) | The guard, when the table is not lifted: the migration fails with `42501` naming the table, also on an empty database, so the round-trip test in CI fails. Rules 11 and 12 inside them: **review only**. The one thing the lint does read inside a `DO` block, a `$$` body or a string is row security being switched off: it refuses `NO FORCE` and `DISABLE ROW LEVEL SECURITY` there (rule 2). |
| `NO FORCE` or `DISABLE ROW LEVEL SECURITY` inside a body or a string when the words are not written out next to each other: joined from pieces (`EXECUTE 'NO ' \|\| 'FORCE ...'`), or with a comment between the words | **Review only** (section 6): the reviewer reads every `DO` block and function body. `lintRls()` in the CI round trip catches a table left unforced, not one that was lifted and forced again. |
| A copy of tenant rows (rule 12) in a form the lint does not refuse (rule 12 lists the refused ones). There are five: (a) `COPY ... TO`; (b) any copy inside a `DO` block or a function, or one that reads the tenant table through a view; (c) a `SELECT ... INTO` or `CREATE TABLE ... AS` that is not the start of the statement: `WITH ... SELECT ... INTO`, `EXPLAIN ANALYZE CREATE TABLE ... AS`; (d) a copy into a table of a schema other than `public`: `CREATE TABLE scratch.x AS ...`, `UPDATE scratch.x ... FROM ticket`, `MERGE INTO scratch.x ...`, `WITH ... INSERT INTO scratch.x ...`, `INSERT INTO scratch.x TABLE ticket` (a statement that starts with `INSERT INTO scratch.x` and has a `SELECT` is refused, and so are `SELECT ... INTO scratch.x` and a materialized view in any schema); (e) a copy **from** a tenant table created in the same file | **Review only** (section 6). Inside the block the guard does not stop it: the source table is lifted and the target has no policy. Partial net: `tables.integration.test.ts` fails on a new permanent table in `public` that is in neither list of `tables.ts`, so a table without RLS needs a `GLOBAL_TABLES` line with a reason, which the reviewer sees. A temporary table, a materialized view and a table outside `public` have no net. |
| Whether a word is a table. In the statements rule 12 lists as refused (both kinds), every word that is the name of an existing tenant table is reported as a copy: also a column or an alias called `comment`, `view` or `trigger`. So every `CREATE MATERIALIZED VIEW` is reported for the table `view`, whatever it reads. Two names are treated as keywords: `group` and `user` count as tables only when the statement has them in double quotes (the tables are always written `"group"` and `"user"`; a quoted column of that name counts too) or when they come directly after `FROM`, `JOIN`, `USING`, `INTO` or `UPDATE`. An unquoted `GROUP BY`, `user` or `current_user` is not reported | No risk, only a false report, and only in such a statement; statements that write to an existing tenant table are not searched this way. Qualifying the name (`tenant.comment`) does not help. If the word is an alias you chose, choose another. If it is a real column, or the `VIEW` of a materialized view that reads no tenant table, do not bend the statement to get past the lint: stop and tell the orchestrator (the lint needs the change, not the migration). |
| Whether the words `row_security`, `NO FORCE ROW LEVEL SECURITY` or `DISABLE ROW LEVEL SECURITY` in a string or a `$$` body are SQL. They are refused also in a `RAISE` message, a `COMMENT ON` text and a comment inside a `$$` body | No risk, only a false report. Reword the text. |
| The `SET LOCAL lock_timeout` line, and a `statement_timeout` line | **Review only** (section 6). |
| What a `FROM` belongs to. The word after `FROM`, `JOIN` or `USING` is read as a table name, also in `extract(year FROM x)`, `substring(x FROM y)`, `trim(both FROM x)` and `IS DISTINCT FROM x` | No risk, only a false report, and only when that word is the name of a tenant table (a column called `comment`, `view` or `trigger`, for example). Write the column with its table name (`IS DISTINCT FROM note.comment`) or swap the two sides. A function in `FROM` that reads a tenant table is covered by the guard. |
| How a down file is run. By hand and outside a transaction, `SET LOCAL` only warns, and a failure after `NO FORCE` leaves the table unforced | Rule 9 (the exact command, then `lint:rls`), until TEN-02 (#14) builds the down runner. |

## 6. Review checklist (paste into the PR)

The author pastes this under "Notes for reviewers" in the PR of every migration and ticks it. The
code-reviewer and the security-reviewer check each line against the SQL, and do not approve while
a line is open. In a migration with no block, write "no block" after the lines marked (block).

```markdown
### Migration review (docs/architecture/templates/migration.md)

- [ ] The guard is the first statement of the up file and of the down file, and `row_security` appears nowhere else.
- [ ] The header has the phase, one reversibility label, and the same tenant tables as the blocks.
- [ ] (block) Each block starts with `SET LOCAL lock_timeout = '5s';` (the lint does not check this), has one `NO FORCE` and one `FORCE` line per table, parents first, each a top-level statement (none inside a `DO` block, a function or a string; rule 2), and nothing slow follows it in the file.
- [ ] (block) **Tenant match (rule 11; the lint cannot check this).** I read every statement inside a block, and every `DO` block and function it runs. Each join, subquery, `FROM` list and `USING` list between tenant tables matches on `tenant_id` or on the composite key, and each `GROUP BY`, `DISTINCT ON` and window includes `tenant_id`.
- [ ] (block) **No copy out of RLS (rule 12).** Tenant rows and values are written only into tables in `TENANT_TABLES`, with the `tenant_id` of the row they were read from, and no `tenant_id` is changed. The lint refuses most top-level copies; I also checked the forms it misses (section 5): `COPY ... TO`, every `DO` block, function and view, `WITH ... SELECT ... INTO`, and every statement that names a schema other than `public`.
- [ ] A change to rows of `ticket_event` or `audit_event` is justified in the header (rule 6), or there is none.
- [ ] The down file was run as in rule 9, and `pnpm --filter @helpdesk/db lint:rls` is clean afterwards.
```
