# Template: SQL migration

**Copy to:** `packages/db/migrations/NNNN_<slug>.sql` and `packages/db/migrations/NNNN_<slug>.down.sql`
(`NNNN` is the next free number; `<slug>` is kebab-case).
**Test:** the story's `*.integration.test.ts` in `packages/db/src` (Testcontainers Postgres 18, migrated
as a migrator that is **not** a superuser). A new tenant table also needs its line in `tables.ts`.
**Rules:** ADR 0002 (tenancy, and its section "Migrations under forced RLS"). Hand-written SQL, never
edited after merge, run by `migrate()` in **one transaction per file**, so no file has `BEGIN`,
`COMMIT` or `ROLLBACK`. Every file is security-reviewed (CLAUDE.md rule 5).
**Checked by:** `pnpm --filter @helpdesk/db lint:migrations` (in `pnpm verify`), `lintRls()`, and the
guard line at run time.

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
  when the file is schema only. Copy the line exactly. It gives no access. From that line to the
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
| `SELECT` and `CREATE TABLE ... AS SELECT` | every tenant table read |
| any of the above after `WITH` | the same |
| a trigger that fires on a row the statement changes and reads a tenant table | that table too. Example: any `INSERT` into `ticket_event` fires `ticket_event_assign_seq()`, which reads `ticket` |
| any of the above inside a `DO` block or a function the migration calls | the same. The lint cannot see these or the trigger case; the guard and the reviewer can |

Not required, because Postgres reads the table directly or checks one row at a time: `ADD CHECK`,
`SET NOT NULL`, `CREATE INDEX`, `ADD UNIQUE`, `ADD COLUMN` without `REFERENCES`, `ALTER COLUMN ...
TYPE`, `TRUNCATE`, `CREATE VIEW`, `CREATE POLICY`, and the foreign-key checks and cascades that an
`UPDATE` or `DELETE` sets off in **other** tables. Down files follow the same rules.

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

1. One `NO FORCE` line and one `FORCE` line per listed table, in the order of `TENANT_TABLES`
   (parents first). Write each name as in the statement (`"user"`, `view`); the lint ignores
   `public.` and double quotes.
2. Every `FORCE` line is in the **same file** as its `NO FORCE` line, after the statement. A file
   never contains `BEGIN`, `COMMIT` or `ROLLBACK`: one would end the transaction with `FORCE` off.
3. If the migration fails with `42501` naming a table, that table is missing from the block. Add
   its two lines. Never remove the guard and never give the migrator `BYPASSRLS`.
4. While `FORCE` is off the policy's `WITH CHECK` does not apply to the migrator. **Never change
   `tenant_id`**, and an `INSERT ... SELECT` copies `tenant_id` from the row it reads, never a literal.
5. Triggers fire as usual (for example `set_updated_at`). Say so in the header if it matters.
6. `ticket_event` and `audit_event` are append-only for the app roles (ADR 0006, 0007), but not for
   the migrator inside the block. A migration that updates or deletes their rows says why in its
   header, and the reviewer checks it against those ADRs.
7. A table created in the same file is empty, so the lint asks for no block. Give it its foreign
   keys inside `CREATE TABLE` (no check runs), and fill it **before** its own `FORCE ROW LEVEL
   SECURITY` line. A key added later with `ALTER TABLE`, or a statement after that line, needs the
   block like any other table.
8. A function that reads a tenant table is written in `LANGUAGE plpgsql`: a `LANGUAGE sql` one
   cannot be created under the guard (Postgres plans its body at once and raises `42501`). Every
   function body is `$$`-quoted, never `BEGIN ATOMIC`: the lint skips `$$` bodies only.
9. A down file is run as one transaction that stops at the first error:
   `psql --single-transaction -v ON_ERROR_STOP=1 -f <file>`, then `pnpm --filter @helpdesk/db lint:rls`.
   Outside a transaction `SET LOCAL` only prints a warning, and a failure after `NO FORCE` leaves
   the table unforced.
10. Large tables: the block stops the app's reads and writes on every listed table until commit.
    `lock_timeout` limits the wait for the lock, not the time it is held. If the statement would
    take more than a few seconds, stop and ask the architect (ADR 0002, "The cost").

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
