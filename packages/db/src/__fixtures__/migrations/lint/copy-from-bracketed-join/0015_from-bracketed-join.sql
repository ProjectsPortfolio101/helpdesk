-- Lint fixture (ARCH-01c). Text only, never applied.
-- Copy rule: ticket inside a bracketed join in the FROM list (finding L5).
SET LOCAL row_security = off;
ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY;
UPDATE tenant g SET subdomain = t.subject FROM (ticket t JOIN tenant_settings s ON s.tenant_id = t.tenant_id) WHERE t.tenant_id = g.id;
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
