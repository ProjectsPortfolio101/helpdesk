-- Migration 0008_kb (ARCH-01a, ADR 0002).
-- Phase: expand. Reversible: yes, 0008_kb.down.sql (drops the tables; their data is lost).
--
-- Knowledge base: categories hold sections, sections hold articles, an article has one
-- translation per locale and an append-only list of revisions (KB-01 to KB-07).
-- Published articles are public on the help centre, but they are still read through RLS: the help
-- centre resolves the tenant from the host first, so one tenant's drafts never show on another's site.
-- Every policy below is the ADR 0002 rule: only rows of the tenant in app.tenant_id; unset or ''
-- matches no row.

-- kb_category: top level of the help centre.
CREATE TABLE kb_category (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  slug text NOT NULL,
  name text NOT NULL,
  position integer NOT NULL DEFAULT 0,
  visibility text NOT NULL DEFAULT 'public',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, slug)
);
COMMENT ON TABLE kb_category IS 'Help centre categories. Tenant-owned (ADR 0002).';
CREATE TRIGGER kb_category_set_updated_at BEFORE UPDATE ON kb_category
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE kb_category ENABLE ROW LEVEL SECURITY;
ALTER TABLE kb_category FORCE ROW LEVEL SECURITY;
-- Protects unpublished help centre structure.
CREATE POLICY kb_category_tenant_isolation ON kb_category
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON kb_category TO helpdesk_api, helpdesk_worker;

-- kb_section: second level, inside a category.
CREATE TABLE kb_section (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  category_id uuid NOT NULL,
  slug text NOT NULL,
  name text NOT NULL,
  position integer NOT NULL DEFAULT 0,
  visibility text NOT NULL DEFAULT 'public',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, slug),
  -- No ON DELETE action: a category with sections cannot be deleted by accident.
  FOREIGN KEY (tenant_id, category_id) REFERENCES kb_category (tenant_id, id)
);
COMMENT ON TABLE kb_section IS 'Help centre sections. Tenant-owned (ADR 0002).';
CREATE INDEX kb_section_category_idx ON kb_section (tenant_id, category_id, position);
CREATE TRIGGER kb_section_set_updated_at BEFORE UPDATE ON kb_section
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE kb_section ENABLE ROW LEVEL SECURITY;
ALTER TABLE kb_section FORCE ROW LEVEL SECURITY;
-- Protects unpublished and signed-in-only help centre structure.
CREATE POLICY kb_section_tenant_isolation ON kb_section
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON kb_section TO helpdesk_api, helpdesk_worker;

-- kb_article: one help article; its text lives in kb_translation, one row per locale.
CREATE TABLE kb_article (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  section_id uuid NOT NULL,
  author_id uuid,
  slug text NOT NULL,
  position integer NOT NULL DEFAULT 0,
  visibility text NOT NULL DEFAULT 'public',
  status text NOT NULL DEFAULT 'draft',
  tags text[] NOT NULL DEFAULT '{}',
  source_locale text NOT NULL DEFAULT 'en',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, slug),
  FOREIGN KEY (tenant_id, section_id) REFERENCES kb_section (tenant_id, id),
  FOREIGN KEY (tenant_id, author_id) REFERENCES "user" (tenant_id, id) ON DELETE SET NULL (author_id)
);
COMMENT ON TABLE kb_article IS 'Help articles (structure and status). Tenant-owned (ADR 0002).';
CREATE INDEX kb_article_section_idx ON kb_article (tenant_id, section_id, position);
CREATE TRIGGER kb_article_set_updated_at BEFORE UPDATE ON kb_article
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE kb_article ENABLE ROW LEVEL SECURITY;
ALTER TABLE kb_article FORCE ROW LEVEL SECURITY;
-- Protects draft and signed-in-only articles.
CREATE POLICY kb_article_tenant_isolation ON kb_article
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON kb_article TO helpdesk_api, helpdesk_worker;

-- kb_revision: a saved version of an article in one locale (KB-03). Never edited after insert.
CREATE TABLE kb_revision (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  article_id uuid NOT NULL,
  locale text NOT NULL,
  title text NOT NULL,
  body_md text NOT NULL,
  author_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, article_id) REFERENCES kb_article (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, author_id) REFERENCES "user" (tenant_id, id) ON DELETE SET NULL (author_id)
);
COMMENT ON TABLE kb_revision IS 'Article history, one row per saved version. Tenant-owned (ADR 0002).';
CREATE INDEX kb_revision_article_idx ON kb_revision (tenant_id, article_id, locale, created_at);
ALTER TABLE kb_revision ENABLE ROW LEVEL SECURITY;
ALTER TABLE kb_revision FORCE ROW LEVEL SECURITY;
-- Protects earlier and unpublished wording of a tenant's articles.
CREATE POLICY kb_revision_tenant_isolation ON kb_revision
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON kb_revision TO helpdesk_api, helpdesk_worker;

-- kb_translation: the current text of an article in one locale, and which revision is published.
CREATE TABLE kb_translation (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  article_id uuid NOT NULL,
  locale text NOT NULL,
  title text NOT NULL,
  body_md text NOT NULL,
  status text NOT NULL DEFAULT 'draft',
  published_revision_id uuid,
  -- Filled by the search story (KB-05). No GIN index: the @@ operator is not leakproof, so under
  -- RLS the index would never be used (ADR 0002). A tenant's articles are few enough to scan.
  search_vector tsvector,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, article_id, locale),
  FOREIGN KEY (tenant_id, article_id) REFERENCES kb_article (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, published_revision_id) REFERENCES kb_revision (tenant_id, id)
    ON DELETE SET NULL (published_revision_id)
);
COMMENT ON TABLE kb_translation IS 'Article text per locale. Tenant-owned (ADR 0002).';
CREATE TRIGGER kb_translation_set_updated_at BEFORE UPDATE ON kb_translation
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE kb_translation ENABLE ROW LEVEL SECURITY;
ALTER TABLE kb_translation FORCE ROW LEVEL SECURITY;
-- Protects draft article text.
CREATE POLICY kb_translation_tenant_isolation ON kb_translation
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON kb_translation TO helpdesk_api, helpdesk_worker;

-- kb_feedback: "was this helpful?" votes (KB-07), from a signed-in user or an anonymous visitor.
CREATE TABLE kb_feedback (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  article_id uuid NOT NULL,
  locale text NOT NULL,
  helpful boolean NOT NULL,
  comment text,
  user_id uuid,
  visitor_hash text, -- salted hash, never an IP address (PRIV-01)
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, article_id) REFERENCES kb_article (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, user_id) REFERENCES "user" (tenant_id, id) ON DELETE SET NULL (user_id)
);
COMMENT ON TABLE kb_feedback IS 'Article helpfulness votes; comments may hold personal data. Tenant-owned (ADR 0002).';
CREATE INDEX kb_feedback_article_idx ON kb_feedback (tenant_id, article_id, locale);
ALTER TABLE kb_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE kb_feedback FORCE ROW LEVEL SECURITY;
-- Protects readers' free-text feedback.
CREATE POLICY kb_feedback_tenant_isolation ON kb_feedback
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON kb_feedback TO helpdesk_api, helpdesk_worker;

-- attachment.article_id can now point at its article. No ON DELETE action, for the same reason as
-- attachment.comment_id: the stored file must be deleted before its row (ADR 0004).
ALTER TABLE attachment
  ADD CONSTRAINT attachment_article_fk
  FOREIGN KEY (tenant_id, article_id) REFERENCES kb_article (tenant_id, id);
