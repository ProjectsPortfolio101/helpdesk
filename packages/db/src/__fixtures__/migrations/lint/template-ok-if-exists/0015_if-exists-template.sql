-- Lint fixture (ARCH-01c). Text only, never applied.
-- Clean: the IF EXISTS form is recognised on both the NO FORCE and the FORCE line.
SET LOCAL row_security = off;
ALTER TABLE IF EXISTS ticket NO FORCE ROW LEVEL SECURITY;
UPDATE ticket SET locale = 'en' WHERE locale IS NULL;
ALTER TABLE IF EXISTS ticket FORCE ROW LEVEL SECURITY;
