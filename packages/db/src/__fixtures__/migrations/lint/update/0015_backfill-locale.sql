-- Lint fixture (ARCH-01c). Text only, never applied.
-- An UPDATE of an existing tenant table without the template.
UPDATE ticket SET locale = 'en' WHERE locale IS NULL;
