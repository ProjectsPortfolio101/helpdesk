-- Lint fixture (ARCH-01c). Text only, never applied.
-- A table created in this very file is empty, so no template is needed for it. The names are
SET LOCAL row_security = off;
-- real TENANT_TABLES entries because the lint only looks at the text.
CREATE TABLE intent (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  label text,
  PRIMARY KEY (tenant_id, id)
);
UPDATE intent SET label = 'x';
DELETE FROM intent WHERE label IS NULL;
