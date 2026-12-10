-- Lint fixture (ARCH-01c). Text only, never applied.
-- Frozen list: 0004_tickets is one of the 14 existing migrations, exempt by name (no guard needed).
UPDATE ticket SET locale = 'en' WHERE locale IS NULL;
