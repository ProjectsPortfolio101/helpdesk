// Exemplar resource: Comments on a ticket (PRD section 15, TKT-03). ARCH-02a, ADR 0008.
// Shows a nested resource: a list with cursor pagination and side-loading, and a create with
// Idempotency-Key whose extra capability depends on the body (public reply or internal note).
import { z } from 'zod';
import { listQuery, listResponse, Timestamp, unsafeHeaders, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';
import { SideloadedUser } from './sideloads.schema.ts';
import { CommentInput, ticketParams } from './tickets.schema.ts';

/** How the comment was written. */
export const CommentChannel = z.enum(['agent', 'api', 'chat', 'email', 'portal', 'web_form']);

/** A file on a comment (ADR 0004). Download only when `scan_status` is `clean`. */
export const CommentAttachment = named(
  'CommentAttachment',
  z.object({
    id: Uuid,
    filename: z.string(),
    content_type: z.string(),
    size: z.number().int().min(0).describe('Bytes'),
    scan_status: z.enum(['pending', 'clean', 'infected']),
  }),
  'A file attached to a comment.',
);

/** A public reply, an internal note or a chat message. */
export const Comment = named(
  'Comment',
  z.object({
    id: Uuid,
    ticket_id: Uuid,
    author_id: Uuid.nullable(),
    public: z.boolean().describe('False for an internal note; never returned to end users'),
    body_md: z.string(),
    body_html: z.string().describe('Sanitised HTML rendered from body_md'),
    channel: CommentChannel,
    ai_assisted: z.boolean(),
    chat_seq: z.number().int().min(1).nullable().describe('Order within a chat; null otherwise'),
    attachments: z.array(CommentAttachment),
    created_at: Timestamp,
  }),
  'A comment on a ticket.',
);

/** One comment. */
export const CommentResponse = named(
  'CommentResponse',
  z.object({ comment: Comment }),
  'One comment.',
);

/** A page of comments, oldest first. */
export const CommentListResponse = named(
  'CommentListResponse',
  listResponse('comments', Comment, { users: SideloadedUser }),
  'A page of comments and their authors.',
);

export const listTicketComments = defineOperation({
  operationId: 'listTicketComments',
  method: 'GET',
  path: '/tickets/{id}/comments',
  tag: 'Comments',
  summary: 'List the comments on a ticket',
  description:
    'Oldest first. Internal notes are left out unless the caller holds ticket.comment.internal ' +
    '(TKT-03).',
  access: { kind: 'session', capability: 'ticket.read' },
  params: ticketParams,
  query: listQuery(['users']),
  responses: { 200: { description: 'A page of comments', schema: CommentListResponse } },
});

export const createTicketComment = defineOperation({
  operationId: 'createTicketComment',
  method: 'POST',
  path: '/tickets/{id}/comments',
  tag: 'Comments',
  summary: 'Add a comment to a ticket',
  description:
    'An internal note (public: false) also needs ticket.comment.internal, checked by the use case. ' +
    'Comments by end users are always public (TKT-03). Adding a comment does not need If-Match: ' +
    'it overwrites nothing.',
  access: { kind: 'session', capability: 'ticket.comment.public' },
  params: ticketParams,
  headers: unsafeHeaders,
  body: CommentInput,
  responses: { 201: { description: 'The new comment', schema: CommentResponse } },
  errors: [409, 422],
});

/** Every Comments operation. */
export const commentOperations = [listTicketComments, createTicketComment] as const;
