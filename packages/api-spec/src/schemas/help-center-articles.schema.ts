// Help centre articles: reading, writing, translations and revisions (PRD section 15, KB-02, KB-03,
// KB-04, KB-06). ARCH-02a, ADR 0008. Fields follow `kb_article`, `kb_translation` and
// `kb_revision` (PRD section 14). Reads are public (named public list, protection `rate_limit`) and
// return published content only; an editor with a session also sees drafts. A revision is never
// edited: every save adds one, and a restore adds a new one copied from the old (KB-03). Saving
// needs `kb.edit`; making a revision live also needs `kb.publish`, which the use case checks. A
// workspace-wide language list is part of `/tenant` (`locales`), not here (KB-04).
import { z } from 'zod';
import { listQuery, listResponse, Timestamp, unsafeHeaders, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { articleParams, Locale } from './help-center.schema.ts';
import { named } from './registry.ts';
import { Tag } from './tickets.schema.ts';

/** An article's overall state: `archived` hides it everywhere and its address answers 410 (KB-02). */
export const ArticleStatus = z.enum(['draft', 'published', 'archived']);

/** A translation's state (KB-04): `outdated` when the source was republished after it. */
export const TranslationStatus = z.enum(['missing', 'draft', 'published', 'outdated']);

/** An article and one language in a path. */
export const translationParams = z.object({ id: Uuid, locale: Locale });

/** An article and one revision in a path. */
export const revisionParams = z.object({ id: Uuid, revision_id: Uuid });

/** One language of an article. `body_html` is sanitised from `body_md` on save (SEC-06). */
export const ArticleTranslation = named(
  'ArticleTranslation',
  z.object({
    article_id: Uuid,
    locale: Locale,
    title: z.string(),
    body_md: z.string(),
    body_html: z.string().describe('Sanitised HTML rendered from body_md'),
    status: TranslationStatus,
    published_revision_id: Uuid.nullable().describe('The revision that is live; null if none'),
    updated_at: Timestamp,
  }),
  'One language version of an article.',
);

/** An article, with the language version asked for (or the live one in the source language). */
export const Article = named(
  'Article',
  z.object({
    id: Uuid,
    section_id: Uuid,
    author_id: Uuid.nullable(),
    status: ArticleStatus,
    tags: z.array(z.string()),
    source_locale: Locale,
    translation: ArticleTranslation.nullable().describe(
      'The version in the asked locale; null when it has none',
    ),
    created_at: Timestamp,
    updated_at: Timestamp,
  }),
  'A help centre article.',
);

/** One saved version of one language of an article. Never edited after it is written. */
export const ArticleRevision = named(
  'ArticleRevision',
  z.object({
    id: Uuid,
    article_id: Uuid,
    locale: Locale,
    title: z.string(),
    body_md: z.string(),
    author_id: Uuid.nullable(),
    published: z.boolean().describe('True for the revision that is live now'),
    created_at: Timestamp,
  }),
  'One saved version of an article language.',
);

/** `POST /help_center/articles`: the first revision, as a draft in `locale`. */
export const CreateArticleRequest = named(
  'CreateArticleRequest',
  z.strictObject({
    section_id: Uuid,
    title: z.string().trim().min(1).max(250),
    body_md: z.string().max(65_536).describe('Markdown; sanitised on save'),
    tags: z.array(Tag).max(50).optional(),
    locale: Locale.optional().describe('The source language; the workspace default if left out'),
  }),
  'Creates an article with a draft in its source language.',
);

/** `PATCH /help_center/articles/{id}`: what belongs to the article, not to one language. */
export const UpdateArticleRequest = named(
  'UpdateArticleRequest',
  z
    .strictObject({
      section_id: Uuid.optional().describe('Moves the article to another section'),
      tags: z.array(Tag).max(50).optional(),
      archived: z.boolean().optional().describe('True archives it; false brings it back'),
    })
    .refine((body) => Object.keys(body).length > 0, { message: 'Change at least one field' }),
  'Changes an article, moves it or archives it.',
);

/**
 * `PUT /help_center/articles/{id}/translations/{locale}`: saves a new revision of that language.
 * With `publish` true the new revision also becomes the live one (needs `kb.publish`).
 */
export const SaveTranslationRequest = named(
  'SaveTranslationRequest',
  z.strictObject({
    title: z.string().trim().min(1).max(250),
    body_md: z.string().max(65_536).describe('Markdown; sanitised on save'),
    publish: z.boolean().optional().describe('True makes this revision live'),
  }),
  'Saves, and optionally publishes, one language of an article.',
);

/** One article. */
export const ArticleResponse = named(
  'ArticleResponse',
  z.object({ article: Article }),
  'One help centre article.',
);

/** A page of articles. */
export const ArticleListResponse = named(
  'ArticleListResponse',
  listResponse('articles', Article),
  'A page of the articles the caller may read.',
);

/** One translation. */
export const ArticleTranslationResponse = named(
  'ArticleTranslationResponse',
  z.object({ translation: ArticleTranslation }),
  'One language version of an article.',
);

/** A page of revisions, newest first. */
export const ArticleRevisionListResponse = named(
  'ArticleRevisionListResponse',
  listResponse('revisions', ArticleRevision),
  'A page of revisions, newest first.',
);

export const listHelpCenterArticles = defineOperation({
  operationId: 'listHelpCenterArticles',
  method: 'GET',
  path: '/help_center/articles',
  tag: 'Help centre',
  summary: 'List articles',
  description:
    'Published articles in sections the caller may see; an editor with a session can also ask ' +
    'for drafts with status. No session is needed for public sections.',
  access: { kind: 'public', session: 'optional' },
  query: listQuery(null, {
    section_id: Uuid.optional(),
    status: ArticleStatus.optional(),
    locale: Locale.optional().describe('The language of the returned translation'),
  }),
  responses: { 200: { description: 'A page of articles', schema: ArticleListResponse } },
});

export const createHelpCenterArticle = defineOperation({
  operationId: 'createHelpCenterArticle',
  method: 'POST',
  path: '/help_center/articles',
  tag: 'Help centre',
  summary: 'Create an article',
  description: 'Stores a draft revision; the public help centre does not show it (KB-02).',
  access: { kind: 'session', capability: 'kb.edit' },
  headers: unsafeHeaders,
  body: CreateArticleRequest,
  responses: { 201: { description: 'The new article', schema: ArticleResponse } },
  errors: [409, 422],
});

export const getHelpCenterArticle = defineOperation({
  operationId: 'getHelpCenterArticle',
  method: 'GET',
  path: '/help_center/articles/{id}',
  tag: 'Help centre',
  summary: 'Get an article',
  description:
    'A draft, an unpublished or an agents-only article is a 404 for a caller who may not see it; ' +
    'an article in a signed-in-only section is a 401 without a session (KB-01); an archived ' +
    'article that the caller could see before is a 410 with type gone (KB-02, KB-06). With no ' +
    'translation in `locale` the source language is returned (KB-04). No session is needed for ' +
    'public sections.',
  access: { kind: 'public', session: 'optional' },
  params: articleParams,
  query: z.object({ locale: Locale.optional() }),
  responses: { 200: { description: 'The article', schema: ArticleResponse } },
  errors: [401, 410],
});

export const updateHelpCenterArticle = defineOperation({
  operationId: 'updateHelpCenterArticle',
  method: 'PATCH',
  path: '/help_center/articles/{id}',
  tag: 'Help centre',
  summary: 'Update, move or archive an article',
  access: { kind: 'session', capability: 'kb.edit' },
  params: articleParams,
  headers: unsafeHeaders,
  body: UpdateArticleRequest,
  responses: { 200: { description: 'The updated article', schema: ArticleResponse } },
  errors: [409, 422],
});

export const getArticleTranslation = defineOperation({
  operationId: 'getArticleTranslation',
  method: 'GET',
  path: '/help_center/articles/{id}/translations/{locale}',
  tag: 'Help centre',
  summary: 'Get one language of an article, including its draft',
  access: { kind: 'session', capability: 'kb.edit' },
  params: translationParams,
  responses: { 200: { description: 'The translation', schema: ArticleTranslationResponse } },
});

export const saveArticleTranslation = defineOperation({
  operationId: 'saveArticleTranslation',
  method: 'PUT',
  path: '/help_center/articles/{id}/translations/{locale}',
  tag: 'Help centre',
  summary: 'Save or publish one language of an article',
  description:
    'Adds a revision. publish: true also makes it live and needs kb.publish. A locale the ' +
    'workspace has not enabled is a 422 ("Choose a supported language", KB-04).',
  access: { kind: 'session', capability: 'kb.edit' },
  params: translationParams,
  headers: unsafeHeaders,
  body: SaveTranslationRequest,
  responses: { 200: { description: 'The saved translation', schema: ArticleTranslationResponse } },
  errors: [409, 422],
});

export const listArticleRevisions = defineOperation({
  operationId: 'listArticleRevisions',
  method: 'GET',
  path: '/help_center/articles/{id}/revisions',
  tag: 'Help centre',
  summary: 'List the revisions of an article',
  access: { kind: 'session', capability: 'kb.edit' },
  params: articleParams,
  query: listQuery(null, { locale: Locale.optional() }),
  responses: { 200: { description: 'A page of revisions', schema: ArticleRevisionListResponse } },
});

export const restoreArticleRevision = defineOperation({
  operationId: 'restoreArticleRevision',
  method: 'POST',
  path: '/help_center/articles/{id}/revisions/{revision_id}/restore',
  tag: 'Help centre',
  summary: 'Restore an earlier revision',
  description:
    'Adds a new revision copied from this one and keeps the history (KB-03). Restoring the ' +
    'revision that is already current changes nothing and answers 409.',
  access: { kind: 'session', capability: 'kb.edit' },
  params: revisionParams,
  headers: unsafeHeaders,
  responses: {
    200: { description: 'The translation after the restore', schema: ArticleTranslationResponse },
  },
  errors: [409, 422],
});

/** Every Help centre article operation, in the order of PRD section 15. */
export const helpCenterArticleOperations = [
  listHelpCenterArticles,
  createHelpCenterArticle,
  getHelpCenterArticle,
  updateHelpCenterArticle,
  getArticleTranslation,
  saveArticleTranslation,
  listArticleRevisions,
  restoreArticleRevision,
] as const;
