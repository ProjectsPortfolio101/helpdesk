-- Lint fixture (ARCH-01c). Text only, never applied.
-- migrate() owns the transaction: a file must not begin or commit one.
SET LOCAL row_security = off;
BEGIN;
ALTER TABLE ticket ADD COLUMN note text;
COMMIT;
