-- Lint fixture (ARCH-01c). Text only, never applied.
-- A materialized view stores tenant rows with no RLS.
SET LOCAL row_security = off;
CREATE MATERIALIZED VIEW ticket_mv AS SELECT id, subject FROM ticket;
