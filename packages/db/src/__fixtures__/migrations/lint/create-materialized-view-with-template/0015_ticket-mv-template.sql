-- Lint fixture (ARCH-01c). Text only, never applied.
-- Even inside the template the materialized view is refused.
SET LOCAL row_security = off;
ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY;
CREATE MATERIALIZED VIEW ticket_mv AS SELECT id, subject FROM ticket;
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
