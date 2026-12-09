-- Down for 0014_audit. Destroys every workspace's audit trail: export it first if it must be kept
-- (PRV-04). Run after 0015 and later are rolled back.
DROP TABLE IF EXISTS audit_event;
DROP FUNCTION IF EXISTS audit_event_stamp();
DELETE FROM schema_migration WHERE name = '0014_audit';
