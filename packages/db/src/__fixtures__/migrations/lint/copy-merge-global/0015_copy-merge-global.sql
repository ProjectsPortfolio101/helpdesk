-- Lint fixture (ARCH-01c). Text only, never applied.
-- MERGE into the global tenant table (no RLS) reads ticket through USING (security finding M1).
-- Refused even with the template lifted around ticket.
SET LOCAL row_security = off;
ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY;
MERGE INTO tenant g USING ticket t ON t.tenant_id = g.id
  WHEN MATCHED THEN UPDATE SET subdomain = t.subject;
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
