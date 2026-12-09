-- Lint fixture (ARCH-01c). Text only, never applied.
-- Copy rule: INSERT into a schema-qualified non-tenant table is a copy (round 2 gap).
SET LOCAL row_security = off;
ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY;
INSERT INTO scratch.x SELECT id FROM ticket;
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
