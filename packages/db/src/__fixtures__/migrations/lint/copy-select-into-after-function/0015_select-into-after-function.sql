-- Lint fixture (ARCH-01c). Text only, never applied.
-- Copy rule: SELECT INTO reads ticket after a function in FROM (round 2 gap).
SET LOCAL row_security = off;
ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY;
SELECT t.id INTO x FROM unnest(ARRAY[1]) u, ticket t;
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
