# Template: SQL migration

**Copy to:** `packages/db/migrations/NNNN_<slug>.sql` and `packages/db/migrations/NNNN_<slug>.down.sql`
(`NNNN` is the next free number; `<slug>` is kebab-case).
**Test:** the story's `*.integration.test.ts` in `packages/db/src` (Testcontainers Postgres 18, migrated
as a migrator that is **not** a superuser). A new tenant table also needs its line in `tables.ts`.
**Rules:** ADR 0002 (tenancy, and its section "Migrations under forced RLS"). Hand-written SQL, never
edited after merge, run by `migrate()` in **one transaction per file**, so the up file has no
`BEGIN` or `COMMIT`. Every file is security-reviewed (CLAUDE.md rule 5).
**Checked by:** `pnpm --filter @helpdesk/db lint:migrations` (in `pnpm verify`) and `lintRls()`.

## 1. The header (every up and down file)

```sql
-- Migration NNNN_<slug> (<story ID>, ADR <NNNN>).
-- Phase: <expand | backfill | contract>. Reversible: <one label from the list below>.
-- Tenant tables read or changed: <table, table> (forced RLS lifted inside this transaction only).
--   or: Tenant tables read or changed: none (schema only).
--
-- <What this migration does and why, in plain words.>
```

- **Phase.** `expand` adds things old code ignores (tables, nullable columns, indexes). `backfill`
  changes existing rows. `contract` removes or tightens (drops, `NOT NULL`, foreign keys, CHECKs).
  Never expand and contract the same column in one file.
- **Reversible:** use exactly one of these labels:
  - `Reversible: yes, lossless.` The down restores the earlier state and loses no data.
  - `Reversible: yes, destructive: <what is lost>.` The down runs but loses data. Name it, for
    example `destructive: drops pending outbox events and empties webhook_delivery in every tenant`.
    Before running such a down outside a test, take a backup (G4 runbook).
  - `Reversible: no, <why>.` Only with Mohsin's approval in the PR. The down file holds only
    `DO $$ BEGIN RAISE EXCEPTION 'NNNN_<slug> cannot be reversed: restore from backup'; END $$;`.
- The down file's first line: `-- Down for NNNN_<slug>. <What it loses, or "Loses nothing.">`
  Its last statement: `DELETE FROM schema_migration WHERE name = 'NNNN_<slug>';`

## 2. The forced-RLS block (any change that reads existing tenant rows)

**When it is required.** In a migration numbered `0015` or later, for each top-level statement that
does one of these on a tenant table (`TENANT_TABLES`) that this file does not create:

| Statement | Tables to list |
| --- | --- |
| `ALTER TABLE ... ADD ... FOREIGN KEY` (also with `NOT VALID`) | the table **and** the referenced table |
| `ALTER TABLE ... VALIDATE CONSTRAINT` | the table, and the referenced table if it is a foreign key |
| `UPDATE` | the table, and every tenant table in `FROM` or a subquery |
| `DELETE` | the table, and every tenant table in `USING` or a subquery |
| `INSERT ... SELECT` | the target and every tenant table the `SELECT` reads |
| any of the above inside a `DO` block or a function the migration calls | the same; the lint cannot see these, the reviewer and the guard can |

Not required (Postgres reads the table directly, not through a query): `ADD CHECK`, `SET NOT NULL`,
`CREATE INDEX`, `ADD UNIQUE`, `ADD COLUMN`, `TRUNCATE`, and any change to a table created in the
same file (it is empty). Down files follow the same rule.

**Why.** The migrator owns the tables but is not a superuser (managed Postgres). Every tenant table
has `FORCE ROW LEVEL SECURITY` and a migration sets no `app.tenant_id`, so without the block the
statement sees **no rows**: a foreign key accepts orphans and is marked valid, and an `UPDATE`,
`DELETE` or `INSERT ... SELECT` changes nothing. No error is raised.

**The block, in this order, with nothing else between its parts:**

```sql
-- Fail fast instead of queueing the app's traffic behind this migration's locks.
SET LOCAL lock_timeout = '5s';
-- Guard: from here to the commit, a statement that forced RLS would filter raises 42501 instead
-- of silently seeing no rows. It catches a tenant table left out of the list below.
SET LOCAL row_security = off;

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
2. Every `FORCE` line is in the **same file** as its `NO FORCE` line, after the statement. Never
   `COMMIT` in between (an up file has no `COMMIT` at all).
3. The two `SET LOCAL` lines stay on until the file commits. A `LANGUAGE sql` function that reads a
   tenant table fails to be created after the guard (Postgres checks its body at once): create
   it **before** the block, or in its own migration.
4. While `FORCE` is off the policy's `WITH CHECK` does not apply to the migrator. **Never change
   `tenant_id`**, and an `INSERT ... SELECT` copies `tenant_id` from the row it reads, never a literal.
5. Triggers fire as usual (for example `set_updated_at`). Say so in the header if it matters.
6. A down file that uses the block is run as one transaction: `psql --single-transaction -f <file>`.
   `SET LOCAL` does nothing outside a transaction, and a half-run down would leave `FORCE` off.
7. Large tables: the block blocks the app's reads and writes on every listed table until commit.
   If that would take more than a few seconds, stop and ask the architect (ADR 0002, "The cost").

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

SET LOCAL lock_timeout = '5s';
SET LOCAL row_security = off; -- guard: a filtered statement raises 42501
-- Why NO FORCE: the key check must see every tenant's rows on both sides; with only view lifted,
-- every view row would look like an orphan. Undone below in this transaction.
ALTER TABLE "user" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE view NO FORCE ROW LEVEL SECURITY;

ALTER TABLE view
  ADD CONSTRAINT view_visibility_user_fkey FOREIGN KEY (tenant_id, visibility_user_id)
  REFERENCES "user" (tenant_id, id) ON DELETE CASCADE;

ALTER TABLE "user" FORCE ROW LEVEL SECURITY;
ALTER TABLE view FORCE ROW LEVEL SECURITY;
```

Its down (`0015_<slug>.down.sql`), which reads no rows, so it needs no block:

```sql
-- Down for 0015_<slug>. Loses nothing.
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

SET LOCAL lock_timeout = '5s';
SET LOCAL row_security = off; -- guard: a filtered statement raises 42501
-- Why NO FORCE: the UPDATE must reach every tenant's tickets. Never change tenant_id here.
ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY;

UPDATE ticket SET locale = 'en' WHERE locale IS NULL;

ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
```

Its down changes no rows (the earlier `NULL`s are not recorded), so it is only:

```sql
-- Down for 0016_<slug>. Leaves 'en' on the backfilled tickets (see the up file's header).
DELETE FROM schema_migration WHERE name = '0016_<slug>';
```
