-- Lint fixture (ARCH-01c). Text only, never applied.
-- A data-modifying CTE moves ticket rows into a plain table, which has no RLS (security finding M1).
-- Refused even with the template lifted around ticket.
SET LOCAL row_security = off;
ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY;
CREATE TABLE archive (id uuid, subject text);
WITH moved AS (DELETE FROM ticket WHERE status = 'closed' RETURNING id, subject)
INSERT INTO archive SELECT id, subject FROM moved;
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
