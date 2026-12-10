-- Migration 0015_template-add-foreign-key (worked example 1 of docs/architecture/templates/migration.md;
-- ARCH-01c, ADR 0002 "Migrations under forced RLS"). Test fixture only: never copied into
-- packages/db/migrations as it is. migrations-forced-rls.integration.test.ts applies it as 0015.
-- Phase: contract. Reversible: yes, lossless. The down drops view_visibility_user_fkey.
-- Tenant tables read or changed: "user", view (forced RLS lifted inside this transaction only).
--
-- Adds the foreign key from a personal view to its owner. Postgres checks every existing view row
-- against "user" before it marks the key valid, and a row whose owner is missing fails the
-- migration with 23503. The whole file is one transaction (migrate()), so a failure rolls it all back.

-- Guard, the first statement of every migration from 0015: from here to the commit, a statement
-- that forced RLS would filter raises 42501 instead of silently seeing no rows. It gives no
-- access; it catches a tenant table left out of the list below.
SET LOCAL row_security = off;

-- Fail fast instead of queueing the app's traffic behind this migration's locks.
SET LOCAL lock_timeout = '5s';

-- Why NO FORCE: the migrator owns these tables but is not a superuser. With FORCE on and no
-- app.tenant_id, the key check would see no row on either side and accept orphans. NO FORCE
-- exempts only the owner, takes an ACCESS EXCLUSIVE lock held until commit, and is undone below in
-- this same transaction, so no committed state and no other session ever sees it off.
-- Both sides of the key, parents first ("user" is referenced, so it comes before view): with only
-- one side lifted the guard stops the migration with 42501.
ALTER TABLE "user" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE view NO FORCE ROW LEVEL SECURITY;

ALTER TABLE view
  ADD CONSTRAINT view_visibility_user_fkey FOREIGN KEY (tenant_id, visibility_user_id)
  REFERENCES "user" (tenant_id, id) ON DELETE CASCADE;

-- Sealed again before commit: lintRls() must find every tenant table forced.
ALTER TABLE "user" FORCE ROW LEVEL SECURITY;
ALTER TABLE view FORCE ROW LEVEL SECURITY;
