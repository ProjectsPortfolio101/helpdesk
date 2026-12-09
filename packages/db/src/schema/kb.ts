// Knowledge base (ARCH-01a, ADR 0002). SQL source of truth: migrations/0008_kb.sql.
import { sql } from 'drizzle-orm';
import { boolean, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { createdAt, id, tenantId, tsvector, updatedAt } from '../columns.ts';

/** Top level of the help centre. */
export const kbCategories = pgTable('kb_category', {
  tenantId: tenantId(),
  id: id(),
  slug: text('slug').notNull(),
  name: text('name').notNull(),
  position: integer('position').notNull().default(0),
  visibility: text('visibility').notNull().default('public'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Second level, inside a category. */
export const kbSections = pgTable('kb_section', {
  tenantId: tenantId(),
  id: id(),
  categoryId: uuid('category_id').notNull(),
  slug: text('slug').notNull(),
  name: text('name').notNull(),
  position: integer('position').notNull().default(0),
  visibility: text('visibility').notNull().default('public'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** One help article; its text lives in `kb_translation`, one row per locale. */
export const kbArticles = pgTable('kb_article', {
  tenantId: tenantId(),
  id: id(),
  sectionId: uuid('section_id').notNull(),
  authorId: uuid('author_id'),
  slug: text('slug').notNull(),
  position: integer('position').notNull().default(0),
  visibility: text('visibility').notNull().default('public'),
  status: text('status').notNull().default('draft'),
  tags: text('tags')
    .array()
    .notNull()
    .default(sql`'{}'`),
  sourceLocale: text('source_locale').notNull().default('en'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** A saved version of an article in one locale. Never edited after insert. */
export const kbRevisions = pgTable('kb_revision', {
  tenantId: tenantId(),
  id: id(),
  articleId: uuid('article_id').notNull(),
  locale: text('locale').notNull(),
  title: text('title').notNull(),
  bodyMd: text('body_md').notNull(),
  authorId: uuid('author_id'),
  createdAt: createdAt(),
});

/** The current text of an article in one locale, and which revision is published. */
export const kbTranslations = pgTable('kb_translation', {
  tenantId: tenantId(),
  articleId: uuid('article_id').notNull(),
  locale: text('locale').notNull(),
  title: text('title').notNull(),
  bodyMd: text('body_md').notNull(),
  status: text('status').notNull().default('draft'),
  publishedRevisionId: uuid('published_revision_id'),
  searchVector: tsvector('search_vector'),
  updatedAt: updatedAt(),
});

/** "Was this helpful?" votes, from a signed-in user or an anonymous visitor. */
export const kbFeedback = pgTable('kb_feedback', {
  tenantId: tenantId(),
  id: id(),
  articleId: uuid('article_id').notNull(),
  locale: text('locale').notNull(),
  helpful: boolean('helpful').notNull(),
  comment: text('comment'),
  userId: uuid('user_id'),
  visitorHash: text('visitor_hash'),
  createdAt: createdAt(),
});
