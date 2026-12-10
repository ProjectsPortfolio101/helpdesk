-- Lint fixture (ARCH-01c). Text only, never applied.
-- NO FORCE inside a DO block, plain statements (finding L6).
SET LOCAL row_security = off;
DO $$ BEGIN
  ALTER TABLE ticket NO FORCE ROW LEVEL SECURITY;
  INSERT INTO tenant (id, subdomain) SELECT gen_random_uuid(), t.subject FROM ticket t;
  ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
END $$;
