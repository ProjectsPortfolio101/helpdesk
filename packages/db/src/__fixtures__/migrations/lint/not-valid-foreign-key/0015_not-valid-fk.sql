-- Lint fixture (ARCH-01c). Text only, never applied.
-- A NOT VALID foreign key still needs the template; public. and double quotes are ignored when
SET LOCAL row_security = off;
-- matching table names.
ALTER TABLE public."ticket_cc"
  ADD CONSTRAINT ticket_cc_requester_fkey FOREIGN KEY (tenant_id, user_id)
  REFERENCES public."user" (tenant_id, id) NOT VALID;
