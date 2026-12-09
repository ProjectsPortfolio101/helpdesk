-- Migration 0016_backfill (ARCH-01c, ADR 0002).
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
