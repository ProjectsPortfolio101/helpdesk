-- Lint fixture (ARCH-01c). Text only, never applied.
-- A DELETE from an existing tenant table without the template.
DELETE FROM kb_feedback WHERE comment IS NOT NULL;
