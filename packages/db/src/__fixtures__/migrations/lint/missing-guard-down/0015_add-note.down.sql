-- Lint fixture (ARCH-01c). Text only, never applied.
-- The down file has no guard: down files need it too.
ALTER TABLE ticket DROP COLUMN note;
DELETE FROM schema_migration WHERE name = '0015_add-note';
