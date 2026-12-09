-- Lint fixture (ARCH-01c). Text only, never applied.
-- Turns FORCE off on a tenant table and never turns it back on.
ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY;
ALTER TABLE ticket ADD COLUMN note text;
