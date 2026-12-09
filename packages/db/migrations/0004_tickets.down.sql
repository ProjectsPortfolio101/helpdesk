-- Down for 0004_tickets. Destroys tickets, comments and attachment rows (stored files are NOT
-- deleted: remove them from object storage first, ADR 0004). Run after 0005 and later are rolled back.
DROP TABLE IF EXISTS ticket_metrics;
DROP TABLE IF EXISTS ticket_cc;
DROP TABLE IF EXISTS ticket_field_value;
DROP TABLE IF EXISTS ticket_field;
DROP TABLE IF EXISTS attachment;
DROP TABLE IF EXISTS comment;
DROP TABLE IF EXISTS ticket;
DROP FUNCTION IF EXISTS next_ticket_number();
DROP TABLE IF EXISTS ticket_counter;
DELETE FROM schema_migration WHERE name = '0004_tickets';
