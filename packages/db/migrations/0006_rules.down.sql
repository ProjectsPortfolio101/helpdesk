-- Down for 0006_rules. Destroys views, macros, triggers, automations and their run records.
DROP TABLE IF EXISTS automation_fire;
DROP TABLE IF EXISTS automation;
DROP TABLE IF EXISTS trigger;
DROP TABLE IF EXISTS macro;
DROP TABLE IF EXISTS view;
DELETE FROM schema_migration WHERE name = '0006_rules';
