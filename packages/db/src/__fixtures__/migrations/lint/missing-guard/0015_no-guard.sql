-- Lint fixture (ARCH-01c). Text only, never applied.
-- The first statement is not the guard (this schema-only file has none at all).
SET LOCAL lock_timeout = '5s';
ALTER TABLE ticket ADD COLUMN note text;
