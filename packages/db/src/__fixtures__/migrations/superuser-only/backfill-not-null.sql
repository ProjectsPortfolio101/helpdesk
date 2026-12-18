-- Migration 0015_superuser-only-backfill (INFRA-04, ADR 0002 "Migrations under forced RLS"). Test fixture
-- only: never copied into packages/db/migrations. migrations-forced-rls.integration.test.ts applies it as 0015.
-- Phase: backfill. Reversible: no, test fixture only.
-- Tenant tables read or changed: ticket, written WITHOUT the guard line on purpose.
--
-- A migration that only works for a superuser. The owner of forced-RLS tables sees no row without a
-- tenant, so the UPDATE changes 0 rows and SET NOT NULL then stops with 23502 (not null violation).
-- A superuser bypasses RLS, so both statements succeed, which is how this bug stayed hidden (ARCH-01c).
-- There is deliberately no `SET LOCAL row_security = off` and no NO FORCE ... FORCE block here.

UPDATE ticket SET locale = 'en' WHERE locale IS NULL;
ALTER TABLE ticket ALTER COLUMN locale SET NOT NULL;
