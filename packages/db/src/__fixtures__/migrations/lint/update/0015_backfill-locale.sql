-- Lint fixture (ARCH-01c). Text only, never applied.
-- An UPDATE of an existing tenant table without the template.
SET LOCAL row_security = off;
UPDATE ticket SET locale = 'en' WHERE locale IS NULL;
