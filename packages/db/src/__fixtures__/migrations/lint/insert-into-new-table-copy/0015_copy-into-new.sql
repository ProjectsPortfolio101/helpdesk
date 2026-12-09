-- Lint fixture (ARCH-01c). Text only, never applied.
-- Copies tenant rows into a table created here, which has no RLS (security finding M1).
-- Refused even with the template lifted around ticket.
SET LOCAL row_security = off;
ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY;
CREATE TABLE ticket_dup (id uuid);
INSERT INTO ticket_dup SELECT id FROM ticket;
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
