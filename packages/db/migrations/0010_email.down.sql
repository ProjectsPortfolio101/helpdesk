-- Down for 0010_email. Destroys email domains, sender rules and suspended email rows (raw messages
-- in object storage are NOT deleted: remove them first, ADR 0004).
DROP TABLE IF EXISTS suspended_email;
DROP TABLE IF EXISTS allow_block_rule;
DROP TABLE IF EXISTS email_domain;
DELETE FROM schema_migration WHERE name = '0010_email';
