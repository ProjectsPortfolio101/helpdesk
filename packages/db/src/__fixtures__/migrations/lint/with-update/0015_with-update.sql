-- Lint fixture (ARCH-01c). Text only, never applied.
-- A statement that starts with WITH changes an existing tenant table without the template.
SET LOCAL row_security = off;
WITH defaults AS (SELECT 'en'::text AS locale)
UPDATE ticket SET locale = defaults.locale FROM defaults
 WHERE ticket.locale IS NULL;
