-- Down for 0013_outbox. Reversible: yes, loses the webhook delivery log. Run after 0014 and later
-- are rolled back.
-- Destroys every outbox event, including ones not yet relayed; their side effects never happen.
-- Also empties webhook_delivery in every tenant: each attempt points at an outbox event, and once
-- those are gone the rows are orphans that would make 0013_outbox.sql fail its VALIDATE on the way
-- back up. Export the delivery log first if it must be kept.
-- TRUNCATE, not DELETE: RLS is forced on webhook_delivery, so a DELETE by the migrator (the owner,
-- not a superuser) with app.tenant_id unset would match no row. TRUNCATE is not subject to RLS.
ALTER TABLE webhook_delivery DROP CONSTRAINT IF EXISTS webhook_delivery_event_fkey;
DROP INDEX IF EXISTS webhook_delivery_event_idx;
TRUNCATE webhook_delivery;
DROP TABLE IF EXISTS outbox_event;
DROP FUNCTION IF EXISTS outbox_event_notify();
DELETE FROM schema_migration WHERE name = '0013_outbox';
