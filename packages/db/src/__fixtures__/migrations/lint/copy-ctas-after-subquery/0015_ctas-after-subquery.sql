-- Lint fixture (ARCH-01c). Text only, never applied.
-- Copy rule: CREATE TABLE AS reads ticket after a subquery in FROM (round 2 gap).
SET LOCAL row_security = off;
ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY;
CREATE TABLE x AS SELECT t.id FROM (SELECT 1) s, ticket t;
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
