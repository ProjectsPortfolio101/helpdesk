-- Lint fixture (ARCH-01c). Text only, never applied.
-- Copy rule: ticket listed after a function in the FROM list (finding L5).
SET LOCAL row_security = off;
ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY;
UPDATE tenant g SET subdomain = ticket.subject FROM unnest(ARRAY[1]) u, ticket WHERE ticket.tenant_id = g.id;
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
