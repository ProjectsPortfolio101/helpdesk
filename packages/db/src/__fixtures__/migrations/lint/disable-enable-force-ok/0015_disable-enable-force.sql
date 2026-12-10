-- Lint fixture (ARCH-01c). Text only, never applied.
-- DISABLE, then ENABLE, then FORCE restores protection; nothing in between needs the table.
SET LOCAL row_security = off;
ALTER TABLE ticket DISABLE ROW LEVEL SECURITY;
ALTER TABLE ticket ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
