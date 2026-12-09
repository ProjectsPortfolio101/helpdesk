-- Down for 0012_ticket-events. Destroys every ticket's history. Run after 0013 and later are
-- rolled back.
DROP TABLE IF EXISTS ticket_event;
DROP FUNCTION IF EXISTS ticket_event_assign_seq();
DELETE FROM schema_migration WHERE name = '0012_ticket-events';
