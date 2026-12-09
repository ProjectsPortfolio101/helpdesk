-- Down for 0005_chat. Destroys live chat state (the chat tickets and messages stay).
DROP TABLE IF EXISTS chat_session;
DELETE FROM schema_migration WHERE name = '0005_chat';
