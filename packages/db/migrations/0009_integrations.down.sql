-- Down for 0009_integrations. Destroys webhooks, their delivery history and Slack connections.
DROP TABLE IF EXISTS slack_connection;
DROP TABLE IF EXISTS webhook_delivery;
DROP TABLE IF EXISTS webhook;
DELETE FROM schema_migration WHERE name = '0009_integrations';
