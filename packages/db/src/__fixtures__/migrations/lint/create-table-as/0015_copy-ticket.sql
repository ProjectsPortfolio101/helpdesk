-- Lint fixture (ARCH-01c). Text only, never applied.
-- Copies tenant rows into a new table that has no RLS.
SET LOCAL row_security = off;
CREATE TABLE ticket_dup AS SELECT * FROM ticket;
