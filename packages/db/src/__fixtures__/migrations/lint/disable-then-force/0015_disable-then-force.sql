-- Lint fixture (ARCH-01c). Text only, never applied.
-- FORCE alone after DISABLE leaves row security off for everyone: ENABLE is needed as well.
SET LOCAL row_security = off;
ALTER TABLE ticket DISABLE ROW LEVEL SECURITY;
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
