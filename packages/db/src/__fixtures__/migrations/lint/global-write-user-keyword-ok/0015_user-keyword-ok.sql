-- Lint fixture (ARCH-01c). Text only, never applied.
-- No false report: unquoted user and current_user are keywords, not the tenant table user.
SET LOCAL row_security = off;
ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY;
UPDATE tenant SET subdomain = current_user || user WHERE id = 1;
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
