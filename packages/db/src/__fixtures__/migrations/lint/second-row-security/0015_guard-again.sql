-- Lint fixture (ARCH-01c). Text only, never applied.
-- A later statement names row_security: the guard must stay on until the commit.
SET LOCAL row_security = off;
ALTER TABLE ticket ADD COLUMN note text;
SET LOCAL row_security = on;
