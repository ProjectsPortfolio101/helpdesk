-- Down for 0015_add-foreign-key. Loses nothing.
ALTER TABLE view DROP CONSTRAINT IF EXISTS view_visibility_user_fkey;
DELETE FROM schema_migration WHERE name = '0015_add-foreign-key';
