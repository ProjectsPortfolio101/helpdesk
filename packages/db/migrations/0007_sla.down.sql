-- Down for 0007_sla. Destroys SLA policy, business hours, holidays and per-ticket timers.
DROP TABLE IF EXISTS ticket_sla_timer;
DROP TABLE IF EXISTS holiday;
DROP TABLE IF EXISTS schedule;
DROP TABLE IF EXISTS sla_policy;
DELETE FROM schema_migration WHERE name = '0007_sla';
