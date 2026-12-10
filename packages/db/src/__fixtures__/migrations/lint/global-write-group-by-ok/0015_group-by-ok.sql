-- Lint fixture (ARCH-01c). Text only, never applied.
-- No false report: GROUP BY is a keyword, not the tenant table group; the subquery reads only the global tenant table.
SET LOCAL row_security = off;
ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY;
UPDATE tenant g SET subdomain = q.s FROM (SELECT min(subdomain) s, id FROM tenant GROUP BY id) q WHERE q.id = g.id;
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
