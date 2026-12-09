-- Migration 0015_guard-do-block (ARCH-01c, ADR 0002 "Migrations under forced RLS"). Test fixture only:
-- never copied into packages/db/migrations. migrations-forced-rls.integration.test.ts applies it as 0015.
-- Phase: backfill. Reversible: no, test fixture only.
-- Tenant tables read or changed: ticket, written WITHOUT the template on purpose.
--
-- Changes every ticket without a locale inside a DO block, which the migration lint cannot see into.
-- It has the guard and no NO FORCE block, so Postgres must stop it with 42501 instead of letting the
-- UPDATE match no row. The test also runs this file without the guard line, as a control.

SET LOCAL row_security = off; -- guard: a filtered statement raises 42501

DO $$
BEGIN
  UPDATE ticket SET locale = 'en' WHERE locale IS NULL;
END
$$;
