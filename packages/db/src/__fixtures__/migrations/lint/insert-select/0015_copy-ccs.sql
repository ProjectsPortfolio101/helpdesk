-- Lint fixture (ARCH-01c). Text only, never applied.
-- An INSERT ... SELECT into an existing tenant table without the template.
SET LOCAL row_security = off;
INSERT INTO ticket_cc (tenant_id, ticket_id, user_id)
SELECT tenant_id, id, requester_id FROM ticket
ON CONFLICT DO NOTHING;
