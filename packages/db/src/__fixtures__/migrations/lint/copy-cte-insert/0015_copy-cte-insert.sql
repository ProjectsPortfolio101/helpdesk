-- Lint fixture (ARCH-01c). Text only, never applied.
-- A WITH-led INSERT copies ticket rows into a plain table, which has no RLS (security finding M1).
-- Refused even with the template lifted around ticket.
SET LOCAL row_security = off;
ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY;
CREATE TABLE scratch_copy (id uuid, subject text);
WITH src AS (SELECT id, subject FROM ticket)
INSERT INTO scratch_copy SELECT id, subject FROM src;
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
