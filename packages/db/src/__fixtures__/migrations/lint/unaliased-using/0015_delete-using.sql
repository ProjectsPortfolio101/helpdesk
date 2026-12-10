-- Lint fixture (ARCH-01c). Text only, never applied.
-- Second table after an unaliased first table: both ticket_event and ticket need the template.
SET LOCAL row_security = off;
DELETE FROM ticket_event USING ticket WHERE ticket_event.ticket_id = ticket.id AND ticket.status = 'closed';
