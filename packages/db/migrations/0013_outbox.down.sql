-- Down for 0013_outbox. Destroys every outbox event, including ones not yet relayed; their side
-- effects never happen. webhook_delivery keeps its rows, without the foreign key. Run after 0014
-- and later are rolled back.
ALTER TABLE webhook_delivery DROP CONSTRAINT IF EXISTS webhook_delivery_event_fkey;
DROP TABLE IF EXISTS outbox_event;
DROP FUNCTION IF EXISTS outbox_event_notify();
DELETE FROM schema_migration WHERE name = '0013_outbox';
