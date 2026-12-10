-- Lint fixture (ARCH-01c). Text only, never applied.
-- Adds a foreign key on an existing tenant table without the template.
SET LOCAL row_security = off;
ALTER TABLE ai_call_log
  ADD CONSTRAINT ai_call_log_ticket_again_fkey FOREIGN KEY (tenant_id, ticket_id)
  REFERENCES ticket (tenant_id, id) ON DELETE SET NULL (ticket_id);
