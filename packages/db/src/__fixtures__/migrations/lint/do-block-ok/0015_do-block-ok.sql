-- Lint fixture (ARCH-01c). Text only, never applied.
-- Clean: a DO block with no row-security text that touches no tenant table.
SET LOCAL row_security = off;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm') THEN
    CREATE EXTENSION pg_trgm;
  END IF;
END $$;
