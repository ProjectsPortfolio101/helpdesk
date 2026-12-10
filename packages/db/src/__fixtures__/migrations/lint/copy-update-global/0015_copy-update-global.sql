-- Lint fixture (ARCH-01c). Text only, never applied.
-- UPDATE of the global tenant table (no RLS) reads ticket through FROM (security finding M1).
-- Refused even with the template lifted around ticket.
SET LOCAL row_security = off;
ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY;
UPDATE tenant SET subdomain = t.subject FROM ticket t WHERE t.tenant_id = tenant.id;
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
