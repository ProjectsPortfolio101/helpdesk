-- Lint fixture (ARCH-01c). Text only, never applied.
-- Migrations numbered 0001 to 0014 are exempt (they ran only on empty or demo data).
UPDATE ticket SET locale = 'en' WHERE locale IS NULL;
