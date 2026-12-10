-- Lint fixture (ARCH-01c). Text only, never applied.
-- Not one of the 14 existing migrations, so it is not exempt, and it has no guard.
ALTER TABLE ticket ADD COLUMN note text;
