-- Down for 0008_kb. Destroys the knowledge base. Article attachments keep their rows with a dangling
-- article_id: delete those files and rows first (ADR 0004).
ALTER TABLE attachment DROP CONSTRAINT IF EXISTS attachment_article_fk;
DROP TABLE IF EXISTS kb_feedback;
DROP TABLE IF EXISTS kb_translation;
DROP TABLE IF EXISTS kb_revision;
DROP TABLE IF EXISTS kb_article;
DROP TABLE IF EXISTS kb_section;
DROP TABLE IF EXISTS kb_category;
DELETE FROM schema_migration WHERE name = '0008_kb';
