-- Lint fixture (ARCH-01c). Text only, never applied.
-- DISABLE ROW LEVEL SECURITY turns the policies off; never enabled and forced again.
SET LOCAL row_security = off;
ALTER TABLE ticket DISABLE ROW LEVEL SECURITY;
