-- Lint fixture (ARCH-01c). Text only, never applied.
-- The up file is schema only and is fine.
SET LOCAL row_security = off;
ALTER TABLE ticket ADD COLUMN note text;
