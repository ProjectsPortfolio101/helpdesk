// Help centre structure: categories, sections, search and article feedback (PRD section 15,
// KB-01, KB-05, KB-07). ARCH-02a, ADR 0008. Fields follow `kb_category` and `kb_section` (PRD
// section 14). Articles are in help-center-articles.schema.ts.
// Reads and search are public (named public list, protection `rate_limit`) with
// `session: 'optional'`: no session is needed, but a valid session, when sent, widens what the
// caller sees (a signed-in end user also sees `signed_in` sections, an agent also sees `agents`
// sections, KB-01). An expired or unknown session cookie counts as no session, never as a 401.
// What a caller may not see, by ID (KB-01 "Section visibility"):
// - `agents` content is a 404 for everyone else, never a 403, so it cannot be told apart from a
//   missing page;
// - `signed_in` content is a 401 for a caller with no session, so the page can ask them to sign
//   in. This tells a stranger that the page exists; the PRD asks for exactly that.
// Lists and search simply leave hidden content out. Changing the structure needs
// `kb.manage_structure` (admins), not just `kb.edit` (KB-01).
import { z } from 'zod';
import { listQuery, listResponse, Timestamp, unsafeHeaders, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';

/** Who may read a category, section or article. */
export const HelpCenterVisibility = z.enum(['public', 'signed_in', 'agents']);

/** A URL-safe address part, unique inside its parent: lower case, digits and hyphens. */
export const Slug = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .describe('Lower case letters, digits and single hyphens');

/** A locale tag such as `en` or `fr`; the use case checks it is enabled for the workspace (KB-04). */
export const Locale = z
  .string()
  .regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/)
  .max(20);

/** A category in a path. */
export const categoryParams = z.object({ id: Uuid });
/** A section in a path. */
export const sectionParams = z.object({ id: Uuid });
/** An article in a path. */
export const articleParams = z.object({ id: Uuid });

/** A category of the help centre. */
export const HelpCenterCategory = named(
  'HelpCenterCategory',
  z.object({
    id: Uuid,
    slug: z.string(),
    name: z.string(),
    position: z.number().int().min(0),
    visibility: HelpCenterVisibility,
    created_at: Timestamp,
    updated_at: Timestamp,
  }),
  'A top-level group of help sections.',
);

/** A section of the help centre, inside one category. */
export const HelpCenterSection = named(
  'HelpCenterSection',
  z.object({
    id: Uuid,
    category_id: Uuid,
    slug: z.string(),
    name: z.string(),
    position: z.number().int().min(0),
    visibility: HelpCenterVisibility,
    created_at: Timestamp,
    updated_at: Timestamp,
  }),
  'A group of articles inside a category.',
);

/** `POST /help_center/categories`. A blank name is a 400 ("Enter a name"). */
export const CreateCategoryRequest = named(
  'CreateCategoryRequest',
  z.strictObject({
    name: z.string().trim().min(1).max(200),
    slug: Slug.optional().describe('Made from the name when left out'),
    visibility: HelpCenterVisibility.optional(),
  }),
  'Creates a help centre category. It goes last in the order.',
);

/** `PATCH /help_center/categories/{id}`. `position` is where it moves to (A11Y-06). */
export const UpdateCategoryRequest = named(
  'UpdateCategoryRequest',
  z
    .strictObject({
      name: z.string().trim().min(1).max(200).optional(),
      slug: Slug.optional(),
      visibility: HelpCenterVisibility.optional(),
      position: z.number().int().min(0).max(10_000).optional(),
    })
    .refine((body) => Object.keys(body).length > 0, { message: 'Change at least one field' }),
  'Changes or moves a category.',
);

/** `POST /help_center/sections`. */
export const CreateSectionRequest = named(
  'CreateSectionRequest',
  z.strictObject({
    category_id: Uuid,
    name: z.string().trim().min(1).max(200),
    slug: Slug.optional().describe('Made from the name when left out'),
    visibility: HelpCenterVisibility.optional(),
  }),
  'Creates a section. It goes last in its category.',
);

/** `PATCH /help_center/sections/{id}`. */
export const UpdateSectionRequest = named(
  'UpdateSectionRequest',
  z
    .strictObject({
      category_id: Uuid.optional().describe('Moves the section to another category'),
      name: z.string().trim().min(1).max(200).optional(),
      slug: Slug.optional(),
      visibility: HelpCenterVisibility.optional(),
      position: z.number().int().min(0).max(10_000).optional(),
    })
    .refine((body) => Object.keys(body).length > 0, { message: 'Change at least one field' }),
  'Changes or moves a section.',
);

/** One category. */
export const CategoryResponse = named(
  'CategoryResponse',
  z.object({ category: HelpCenterCategory }),
  'One help centre category.',
);

/** A page of categories, in position order. */
export const CategoryListResponse = named(
  'CategoryListResponse',
  listResponse('categories', HelpCenterCategory),
  'A page of the categories the caller may see.',
);

/** One section. */
export const SectionResponse = named(
  'SectionResponse',
  z.object({ section: HelpCenterSection }),
  'One help centre section.',
);

/** A page of sections, in position order. */
export const SectionListResponse = named(
  'SectionListResponse',
  listResponse('sections', HelpCenterSection),
  'A page of the sections the caller may see.',
);

/** One hit of a help centre search (KB-05). The snippet is plain text. */
export const HelpCenterSearchResult = named(
  'HelpCenterSearchResult',
  z.object({
    article_id: Uuid,
    section_id: Uuid,
    locale: Locale,
    title: z.string(),
    snippet: z.string().max(500).describe('Plain text around the match, never HTML'),
  }),
  'One article found by a help centre search.',
);

/** A page of search results, best match first. */
export const HelpCenterSearchResponse = named(
  'HelpCenterSearchResponse',
  listResponse('results', HelpCenterSearchResult),
  'A page of published articles the caller may read, best match first.',
);

/** `POST /help_center/articles/{id}/feedback` (KB-07). */
export const ArticleFeedbackRequest = named(
  'ArticleFeedbackRequest',
  z.strictObject({
    helpful: z.boolean(),
    locale: Locale.optional().describe('The language that was read; the source locale if left out'),
    comment: z
      .string()
      .trim()
      .min(1)
      .max(1000)
      .optional()
      .describe('Plain text, 1,000 characters at most; asked after a "No"'),
  }),
  'Whether an article helped.',
);

export const listHelpCenterCategories = defineOperation({
  operationId: 'listHelpCenterCategories',
  method: 'GET',
  path: '/help_center/categories',
  tag: 'Help centre',
  summary: 'List help centre categories',
  description: 'Only categories the caller may see, in position order. No session is needed.',
  access: { kind: 'public', session: 'optional' },
  query: listQuery(null),
  responses: { 200: { description: 'A page of categories', schema: CategoryListResponse } },
});

export const createHelpCenterCategory = defineOperation({
  operationId: 'createHelpCenterCategory',
  method: 'POST',
  path: '/help_center/categories',
  tag: 'Help centre',
  summary: 'Create a category',
  access: { kind: 'session', capability: 'kb.manage_structure' },
  headers: unsafeHeaders,
  body: CreateCategoryRequest,
  responses: { 201: { description: 'The new category', schema: CategoryResponse } },
  errors: [409, 422],
});

export const getHelpCenterCategory = defineOperation({
  operationId: 'getHelpCenterCategory',
  method: 'GET',
  path: '/help_center/categories/{id}',
  tag: 'Help centre',
  summary: 'Get a category',
  description:
    'An agents-only category is a 404 for anyone else; a signed-in-only one is a 401 without a ' +
    'session. No session is needed for a public one.',
  access: { kind: 'public', session: 'optional' },
  params: categoryParams,
  responses: { 200: { description: 'The category', schema: CategoryResponse } },
  errors: [401],
});

export const updateHelpCenterCategory = defineOperation({
  operationId: 'updateHelpCenterCategory',
  method: 'PATCH',
  path: '/help_center/categories/{id}',
  tag: 'Help centre',
  summary: 'Update or move a category',
  access: { kind: 'session', capability: 'kb.manage_structure' },
  params: categoryParams,
  headers: unsafeHeaders,
  body: UpdateCategoryRequest,
  responses: { 200: { description: 'The updated category', schema: CategoryResponse } },
  errors: [409, 422],
});

export const deleteHelpCenterCategory = defineOperation({
  operationId: 'deleteHelpCenterCategory',
  method: 'DELETE',
  path: '/help_center/categories/{id}',
  tag: 'Help centre',
  summary: 'Delete a category',
  description: 'A category that still has sections is refused with 409.',
  access: { kind: 'session', capability: 'kb.manage_structure' },
  params: categoryParams,
  headers: unsafeHeaders,
  responses: { 204: { description: 'The category is deleted' } },
});

export const listHelpCenterSections = defineOperation({
  operationId: 'listHelpCenterSections',
  method: 'GET',
  path: '/help_center/sections',
  tag: 'Help centre',
  summary: 'List help centre sections',
  description: 'Only sections the caller may see. No session is needed.',
  access: { kind: 'public', session: 'optional' },
  query: listQuery(null, { category_id: Uuid.optional() }),
  responses: { 200: { description: 'A page of sections', schema: SectionListResponse } },
});

export const createHelpCenterSection = defineOperation({
  operationId: 'createHelpCenterSection',
  method: 'POST',
  path: '/help_center/sections',
  tag: 'Help centre',
  summary: 'Create a section',
  description: 'A slug already used by another section is refused: "This address is already used".',
  access: { kind: 'session', capability: 'kb.manage_structure' },
  headers: unsafeHeaders,
  body: CreateSectionRequest,
  responses: { 201: { description: 'The new section', schema: SectionResponse } },
  errors: [409, 422],
});

export const getHelpCenterSection = defineOperation({
  operationId: 'getHelpCenterSection',
  method: 'GET',
  path: '/help_center/sections/{id}',
  tag: 'Help centre',
  summary: 'Get a section',
  description:
    'An agents-only section is a 404 for anyone else; a signed-in-only one is a 401 without a ' +
    'session. No session is needed for a public one.',
  access: { kind: 'public', session: 'optional' },
  params: sectionParams,
  responses: { 200: { description: 'The section', schema: SectionResponse } },
  errors: [401],
});

export const updateHelpCenterSection = defineOperation({
  operationId: 'updateHelpCenterSection',
  method: 'PATCH',
  path: '/help_center/sections/{id}',
  tag: 'Help centre',
  summary: 'Update or move a section',
  access: { kind: 'session', capability: 'kb.manage_structure' },
  params: sectionParams,
  headers: unsafeHeaders,
  body: UpdateSectionRequest,
  responses: { 200: { description: 'The updated section', schema: SectionResponse } },
  errors: [409, 422],
});

export const deleteHelpCenterSection = defineOperation({
  operationId: 'deleteHelpCenterSection',
  method: 'DELETE',
  path: '/help_center/sections/{id}',
  tag: 'Help centre',
  summary: 'Delete a section',
  description:
    'A section with articles is refused with 409: "Move this section\'s articles first".',
  access: { kind: 'session', capability: 'kb.manage_structure' },
  params: sectionParams,
  headers: unsafeHeaders,
  responses: { 204: { description: 'The section is deleted' } },
});

export const searchHelpCenter = defineOperation({
  operationId: 'searchHelpCenter',
  method: 'GET',
  path: '/help_center/search',
  tag: 'Help centre',
  summary: 'Search the help centre',
  description:
    'Published articles the caller may read, in one language, best match first. The query is 1 ' +
    'to 200 characters. The workspace comes from the host, never from the request (KB-05). A ' +
    'search with no hit is recorded for the admin report.',
  access: { kind: 'public', session: 'optional' },
  query: listQuery(null, {
    query: z.string().trim().min(1).max(200).describe('Search words'),
    locale: Locale.optional().describe('Search this language; the workspace default if left out'),
  }),
  responses: { 200: { description: 'A page of results', schema: HelpCenterSearchResponse } },
});

export const sendArticleFeedback = defineOperation({
  operationId: 'sendArticleFeedback',
  method: 'POST',
  path: '/help_center/articles/{id}/feedback',
  tag: 'Help centre',
  summary: 'Say whether an article helped',
  description:
    'One vote per article per visitor cookie per UTC day; a later vote replaces the earlier one ' +
    '(KB-07). No session is needed for a public article; the same 404 and 401 rules as reading ' +
    'it. When a session cookie is sent, the CSRF header is required like on any unsafe request.',
  access: { kind: 'public', session: 'optional' },
  params: articleParams,
  headers: unsafeHeaders,
  body: ArticleFeedbackRequest,
  responses: { 204: { description: 'The vote is recorded' } },
  errors: [401],
});

/** Every Help centre structure and search operation, in the order of PRD section 15. */
export const helpCenterOperations = [
  listHelpCenterCategories,
  createHelpCenterCategory,
  getHelpCenterCategory,
  updateHelpCenterCategory,
  deleteHelpCenterCategory,
  listHelpCenterSections,
  createHelpCenterSection,
  getHelpCenterSection,
  updateHelpCenterSection,
  deleteHelpCenterSection,
  searchHelpCenter,
  sendArticleFeedback,
] as const;
