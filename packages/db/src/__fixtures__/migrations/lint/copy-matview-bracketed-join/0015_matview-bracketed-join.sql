-- Lint fixture (ARCH-01c). Text only, never applied.
-- Copy rule: MATERIALIZED VIEW reads ticket inside a bracketed join (round 2 gap).
SET LOCAL row_security = off;
ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY;
CREATE MATERIALIZED VIEW x AS SELECT t.id FROM (ticket t JOIN tenant_settings s ON s.tenant_id = t.tenant_id);
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
