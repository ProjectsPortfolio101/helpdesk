-- Lint fixture (ARCH-01c). Text only, never applied.
-- An E'...' string holds an escaped quote; the lint must not lose its place after it.
SET LOCAL row_security = off;
COMMENT ON TABLE ticket_cc IS E'it\'s harmless';
UPDATE ticket SET locale = 'en' WHERE locale IS NULL;
