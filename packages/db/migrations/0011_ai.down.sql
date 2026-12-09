-- Down for 0011_ai. Destroys the AI call log and the intent list.
DROP TABLE IF EXISTS intent;
DROP TABLE IF EXISTS ai_call_log;
DELETE FROM schema_migration WHERE name = '0011_ai';
