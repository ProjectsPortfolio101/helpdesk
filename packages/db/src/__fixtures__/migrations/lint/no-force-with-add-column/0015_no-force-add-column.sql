-- Lint fixture (ARCH-01c). Text only, never applied.
-- NO FORCE combined with another action in one ALTER TABLE; never forced again.
SET LOCAL row_security = off;
ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY, ADD COLUMN y int;
