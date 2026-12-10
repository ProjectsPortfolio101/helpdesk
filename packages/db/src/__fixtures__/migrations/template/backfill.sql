-- Migration 0016_template-backfill (worked example 2 of docs/architecture/templates/migration.md;
-- ARCH-01c, ADR 0002 "Migrations under forced RLS"). Test fixture only: never copied into
-- packages/db/migrations as it is. migrations-forced-rls.integration.test.ts applies it as 0016.
-- Phase: backfill. Reversible: yes, destructive: which tickets had no locale before is lost; the
-- down leaves 'en' on them.
-- Tenant tables read or changed: ticket (forced RLS lifted inside this transaction only).
--
-- Gives every ticket of every tenant with no locale the default 'en'. One statement, one
-- transaction (migrate()): every tenant's rows change, or none do. Fires ticket_set_updated_at,
-- so updated_at moves on the changed rows.

-- Guard, the first statement of every migration from 0015: from here to the commit, a statement
-- that forced RLS would filter raises 42501 instead of silently changing no rows. It gives no
-- access; it catches a tenant table left out of the list below.
SET LOCAL row_security = off;

-- Fail fast instead of queueing the app's traffic behind this migration's locks.
SET LOCAL lock_timeout = '5s';

-- Why NO FORCE: the migrator owns ticket but is not a superuser. With FORCE on and no
-- app.tenant_id, the UPDATE would see no row and change nothing. NO FORCE exempts only the owner,
-- takes an ACCESS EXCLUSIVE lock held until commit, and is undone below in this same transaction,
-- so no committed state and no other session ever sees it off.
-- With FORCE off the policy's WITH CHECK does not apply either: never change tenant_id here.
ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY;

UPDATE ticket SET locale = 'en' WHERE locale IS NULL;

-- Sealed again before commit: lintRls() must find every tenant table forced.
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
