-- Lint fixture (ARCH-01c). Text only, never applied.
-- FORCE is lifted and put back BEFORE the UPDATE, so the UPDATE runs while the table is forced.
SET LOCAL row_security = off;
ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY;
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
UPDATE ticket SET locale = 'en' WHERE locale IS NULL;
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
