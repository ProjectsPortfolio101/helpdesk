-- Lint fixture (ARCH-01c). Text only, never applied.
-- The down file changes data without the template, so it is reported too (down files are linted).
UPDATE ticket SET note = NULL WHERE note IS NOT NULL;
ALTER TABLE ticket DROP COLUMN note;
DELETE FROM schema_migration WHERE name = '0015_add-note';
