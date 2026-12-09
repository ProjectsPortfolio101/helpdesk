-- Lint fixture (ARCH-01c). Text only, never applied.
-- IF EXISTS form of NO FORCE; never forced again.
SET LOCAL row_security = off;
ALTER TABLE IF EXISTS ticket NO FORCE ROW LEVEL SECURITY;
