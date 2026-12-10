-- Lint fixture (ARCH-01c). Text only, never applied.
-- Even inside the template the copy is refused: the new table has no tenant_id policy.
SET LOCAL row_security = off;
ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY;
CREATE TABLE ticket_dup AS SELECT * FROM ticket;
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
