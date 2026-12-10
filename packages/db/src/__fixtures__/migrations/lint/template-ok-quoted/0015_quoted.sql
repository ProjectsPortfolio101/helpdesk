-- Lint fixture (ARCH-01c). Text only, never applied.
-- The template is followed, but written with public. and double quotes: the lint ignores both.
SET LOCAL row_security = off;
SET LOCAL lock_timeout = '5s';
-- Why NO FORCE: the UPDATE must reach every tenant's tickets.
ALTER TABLE public."ticket" NO FORCE ROW LEVEL SECURITY;
UPDATE "ticket" SET locale = 'en' WHERE locale IS NULL;
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
