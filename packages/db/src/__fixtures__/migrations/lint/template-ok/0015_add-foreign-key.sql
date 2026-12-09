-- Migration 0015_add-foreign-key (ARCH-01c, ADR 0002).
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
