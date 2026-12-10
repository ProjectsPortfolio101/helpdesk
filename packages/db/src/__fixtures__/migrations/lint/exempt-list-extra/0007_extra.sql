-- Lint fixture (ARCH-01c). Text only, never applied.
-- A new file numbered below 0015 that is not on the frozen list: not exempt, and it has no guard.
ALTER TABLE ticket ADD COLUMN note text;
