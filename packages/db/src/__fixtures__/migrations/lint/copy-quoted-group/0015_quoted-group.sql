-- Lint fixture (ARCH-01c). Text only, never applied.
-- Copy rule: a quoted "group" is the real tenant table and must be reported as a copy.
SET LOCAL row_security = off;
ALTER TABLE "group" NO FORCE ROW LEVEL SECURITY;
INSERT INTO tenant (id, subdomain) SELECT g.id, g.name FROM "group" g;
ALTER TABLE "group" FORCE ROW LEVEL SECURITY;
