-- Lint fixture (ARCH-01c). Text only, never applied.
-- UPDATE ... FROM a JOIN b, all unaliased: ticket, ticket_cc and ticket_event are all read or changed.
SET LOCAL row_security = off;
UPDATE ticket SET locale = 'en' FROM ticket_cc JOIN ticket_event ON ticket_event.ticket_id = ticket_cc.ticket_id WHERE ticket_cc.ticket_id = ticket.id;
