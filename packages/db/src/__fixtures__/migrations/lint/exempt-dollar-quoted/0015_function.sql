-- Lint fixture (ARCH-01c). Text only, never applied.
-- Statements inside a dollar-quoted body are not top-level statements, so the lint ignores them.
SET LOCAL row_security = off;
CREATE FUNCTION purge_old_feedback() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM kb_feedback WHERE created_at < now() - interval '1 year';
  UPDATE ticket SET locale = 'en' WHERE locale IS NULL;
END
$$;
