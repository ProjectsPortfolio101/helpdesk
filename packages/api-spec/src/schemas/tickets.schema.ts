// Exemplar resource: Tickets (PRD section 15). ARCH-02a, ADR 0008.
// Shows every convention: cursor pagination and side-loading (listTickets, getTicket),
// Idempotency-Key on unsafe operations, If-Match with 412 and 428 (updateTicket), RFC 9457
// errors, and a section 17 capability on each operation. backend-dev copies this file's layout
// for every other resource (ADR 0008 section 9).
import { z } from 'zod';
import { Problem } from '../problems/problem.ts';
import {
  ifMatchHeaders,
  includeParam,
  listQuery,
  listResponse,
  Timestamp,
  unsafeHeaders,
  Uuid,
} from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';
import {
  SIDELOADS,
  SideloadedGroup,
  SideloadedOrganization,
  SideloadedUser,
} from './sideloads.schema.ts';

// ---------------------------------------------------------------------------------------------
// Value lists. Wire values are snake_case like every other name. TKT-01 moves the lists to
// packages/domain and imports them here; the values must not change when it does.
// ---------------------------------------------------------------------------------------------

/** Ticket status (TKT-01). `on_hold` is the PRD's "on-hold". */
export const TicketStatus = z.enum(['new', 'open', 'pending', 'on_hold', 'solved', 'closed']);
/** Ticket priority. */
export const TicketPriority = z.enum(['low', 'normal', 'high', 'urgent']);
/** Ticket type; only `task` may have `due_at` (TKT-01). */
export const TicketType = z.enum(['question', 'incident', 'problem', 'task']);
/** Where the ticket came from. */
export const TicketChannel = z.enum([
  'agent',
  'api',
  'chat',
  'chat_offline',
  'email',
  'portal',
  'web_form',
]);

/** A ticket in a path: its UUID or its per-workspace number (ADR 0003: the API accepts both). */
export const TicketRef = z
  .string()
  .regex(
    /^(?:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}|[1-9][0-9]{0,9})$/,
  )
  .describe('The ticket UUID or its number, for example 101');

/** Path parameters of every `/tickets/{id}...` operation. */
export const ticketParams = z.object({ id: TicketRef });

/** A tag: lower case, no spaces or commas. */
export const Tag = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9][a-z0-9_.:-]*$/);

/** A custom field value; the field's type (ticket_field) decides which JSON type is valid. */
export const TicketCustomFieldValue = named(
  'TicketCustomFieldValue',
  z.object({
    id: Uuid.describe('The ticket_field ID'),
    value: z.union([z.string(), z.number(), z.boolean(), z.array(z.string()), z.null()]),
  }),
  'The value of one custom field on a ticket.',
);

/**
 * A custom field value as a request sends it: a text of at most 10 000 characters, a number, a
 * boolean, a list of at most 100 options of at most 255 characters each, or null.
 * ONE schema for the request and for the event that records the change: `ticket_event.free_text`
 * (`src/events/event-payloads.ts`) imports it, so a value the API accepts always fits in its event.
 * Rule for every request schema: each string has `.max(...)` and each array has `.max(...)`.
 */
export const CustomFieldInputValue = z.union([
  z.string().max(10_000),
  z.number(),
  z.boolean(),
  z.array(z.string().max(255)).max(100),
  z.null(),
]);

/** The same, as a request item (strict, and bounded: see `CustomFieldInputValue`). */
export const TicketCustomFieldInput = named(
  'TicketCustomFieldInput',
  z.strictObject({
    id: Uuid.describe('The ticket_field ID'),
    value: CustomFieldInputValue,
  }),
  'Sets one custom field on a ticket.',
);

// ---------------------------------------------------------------------------------------------
// The record. This is the staff view (agents, admins, owners). Whether end users read their own
// tickets here or through a separate `/requests` resource is ADR 0008, G0 question 11.
// ---------------------------------------------------------------------------------------------

/** A ticket as the API returns it. */
export const Ticket = named(
  'Ticket',
  z.object({
    id: Uuid,
    number: z.number().int().min(1).describe('Per-workspace number shown as #101'),
    subject: z.string(),
    status: TicketStatus,
    priority: TicketPriority.nullable(),
    type: TicketType.nullable(),
    due_at: Timestamp.nullable(),
    requester_id: Uuid,
    submitter_id: Uuid.nullable(),
    assignee_id: Uuid.nullable(),
    group_id: Uuid.nullable(),
    organization_id: Uuid.nullable(),
    channel: TicketChannel,
    tags: z.array(z.string()),
    custom_fields: z.array(TicketCustomFieldValue),
    locale: z.string().nullable(),
    follow_up_of_id: Uuid.nullable(),
    is_demo: z.boolean().describe('True for TEN-04 demo data'),
    created_at: Timestamp,
    updated_at: Timestamp,
    solved_at: Timestamp.nullable(),
    closed_at: Timestamp.nullable(),
  }),
  'A support request.',
);

// ---------------------------------------------------------------------------------------------
// Request bodies: strict, so an unknown or misspelt field is a 400 naming it.
// ---------------------------------------------------------------------------------------------

/**
 * A comment written together with a ticket change (create, update). Shared with
 * `POST /tickets/{id}/comments`. An empty body is allowed only with attachments (TKT-03).
 */
export const CommentInput = named(
  'CommentInput',
  z
    .strictObject({
      body_md: z.string().max(65_536).default('').describe('Markdown; sanitised on save'),
      public: z
        .boolean()
        .default(true)
        .describe('False makes an internal note; end users are always public (TKT-03)'),
      attachment_ids: z
        .array(Uuid)
        .max(10)
        .default([])
        .describe('IDs returned by POST /uploads (ADR 0004)'),
      ai_draft_id: Uuid.optional().describe(
        'The draft_id of the AI draft this reply started from (POST /tickets/{id}/ai/draft). ' +
          'Sets ai_assisted and lets the server measure how much the agent changed (AI-02b)',
      ),
    })
    .superRefine((comment, ctx) => {
      if (comment.body_md.trim() === '' && comment.attachment_ids.length === 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['body_md'],
          message: 'Write a reply or attach a file',
        });
      }
    }),
  'A comment: public reply or internal note.',
);

/** Fields an agent may change on a ticket; every one optional. Shared by update and bulk update. */
const ticketChangeShape = {
  subject: z.string().trim().min(1).max(250).optional(),
  status: TicketStatus.optional(),
  priority: TicketPriority.nullable().optional(),
  type: TicketType.nullable().optional(),
  assignee_id: Uuid.nullable().optional(),
  group_id: Uuid.nullable().optional(),
  organization_id: Uuid.nullable().optional(),
  tags: z.array(Tag).max(50).optional(),
  due_at: Timestamp.nullable().optional(),
  custom_fields: z.array(TicketCustomFieldInput).max(100).optional(),
};

/** `POST /tickets`. Name the requester by `requester_id`, or by `requester` (created if new). */
export const CreateTicketRequest = named(
  'CreateTicketRequest',
  z
    .strictObject({
      subject: z.string().trim().min(1).max(250),
      requester_id: Uuid.optional().describe('An existing user; or send requester instead'),
      requester: z
        .strictObject({
          email: z.email().max(254),
          name: z.string().trim().min(1).max(200).optional(),
        })
        .optional()
        .describe(
          'Finds or creates the customer by email (TKT-01b; refused in closed access mode)',
        ),
      comment: CommentInput,
      status: TicketStatus.exclude(['closed']).optional(),
      priority: TicketPriority.optional(),
      type: TicketType.optional(),
      assignee_id: Uuid.optional(),
      group_id: Uuid.optional(),
      tags: z.array(Tag).max(50).optional(),
      due_at: Timestamp.optional(),
      custom_fields: z.array(TicketCustomFieldInput).max(100).optional(),
    })
    .superRefine((ticket, ctx) => {
      if ((ticket.requester_id === undefined) === (ticket.requester === undefined)) {
        ctx.addIssue({
          code: 'custom',
          path: ['requester_id'],
          message: 'Send exactly one of requester_id or requester',
        });
      }
    }),
  'Creates a ticket with its first comment.',
);

/** `PATCH /tickets/{id}`: any subset of fields, plus an optional comment, saved as one event. */
export const UpdateTicketRequest = named(
  'UpdateTicketRequest',
  z
    .strictObject({
      ...ticketChangeShape,
      comment: CommentInput.optional(),
      macro_id: Uuid.optional().describe(
        'The macro whose preview these changes came from; the history entry then has the ' +
          'source macro:<id> (RUL-02). The caller must be allowed to use that macro',
      ),
    })
    .refine((body) => Object.keys(body).filter((key) => key !== 'macro_id').length > 0, {
      message: 'Change at least one field',
    }),
  'Changes a ticket and optionally adds a comment, in one history entry (TKT-01b).',
);

/** `POST /tickets/bulk_update`: the same changes applied to up to 100 tickets (TKT-06). */
export const BulkUpdateTicketsRequest = named(
  'BulkUpdateTicketsRequest',
  z.strictObject({
    ids: z.array(Uuid).min(1).max(100),
    changes: z
      .strictObject(ticketChangeShape)
      .refine((body) => Object.keys(body).length > 0, { message: 'Change at least one field' }),
  }),
  'Applies one set of changes to up to 100 tickets.',
);

/** `POST /tickets/{id}/duplicate_of` (TKT-07). */
export const MarkTicketDuplicateRequest = named(
  'MarkTicketDuplicateRequest',
  z.strictObject({ original_id: TicketRef }),
  'Solves this ticket as a duplicate of the original.',
);

// ---------------------------------------------------------------------------------------------
// Response bodies.
// ---------------------------------------------------------------------------------------------

/** One ticket, with the side-loads asked for in `include`. */
export const TicketResponse = named(
  'TicketResponse',
  z.object({
    ticket: Ticket,
    users: z.array(SideloadedUser).optional(),
    groups: z.array(SideloadedGroup).optional(),
    organizations: z.array(SideloadedOrganization).optional(),
  }),
  'One ticket and its side-loads.',
);

/** A page of tickets. */
export const TicketListResponse = named(
  'TicketListResponse',
  listResponse('tickets', Ticket, SIDELOADS),
  'A page of tickets and their side-loads.',
);

/** The outcome for each ticket of a bulk update. Out-of-scope tickets read as `not_found` (IAM-06). */
export const BulkUpdateTicketsResponse = named(
  'BulkUpdateTicketsResponse',
  z.object({
    results: z.array(
      z.object({
        id: Uuid,
        outcome: z.enum(['updated', 'skipped', 'not_found']),
        reason: z.enum(['ticket_closed']).nullable().describe('Why a ticket was skipped'),
      }),
    ),
  }),
  'Per-ticket outcome of a bulk update.',
);

/** 412 body: the problem plus the ticket as it is now, so the client can show what changed. */
export const StaleTicketProblem = named(
  'StaleTicketProblem',
  z.intersection(Problem, z.object({ ticket: Ticket })),
  'A stale If-Match: the problem plus the current ticket.',
);

// ---------------------------------------------------------------------------------------------
// Operations.
// ---------------------------------------------------------------------------------------------

const ticketSideloads = ['users', 'groups', 'organizations'] as const;

export const listTickets = defineOperation({
  operationId: 'listTickets',
  method: 'GET',
  path: '/tickets',
  tag: 'Tickets',
  summary: 'List tickets',
  description:
    'Tickets the caller may read, newest first. Agents see only tickets in their scope (IAM-06). ' +
    'Filter with the search operator syntax in `query`.',
  access: { kind: 'session', capability: 'ticket.read' },
  query: listQuery(ticketSideloads, {
    query: z.string().max(500).optional().describe('Search operators, for example status:open'),
    sort: z.enum(['created_at', '-created_at', 'updated_at', '-updated_at']).optional(),
  }),
  responses: { 200: { description: 'A page of tickets', schema: TicketListResponse } },
});

export const createTicket = defineOperation({
  operationId: 'createTicket',
  method: 'POST',
  path: '/tickets',
  tag: 'Tickets',
  summary: 'Create a ticket',
  description: 'Creates a ticket and its first comment, then runs triggers before responding.',
  access: { kind: 'session', capability: 'ticket.create' },
  headers: unsafeHeaders,
  body: CreateTicketRequest,
  responses: { 201: { description: 'The new ticket', schema: TicketResponse, etag: true } },
  errors: [422],
});

export const getTicket = defineOperation({
  operationId: 'getTicket',
  method: 'GET',
  path: '/tickets/{id}',
  tag: 'Tickets',
  summary: 'Get a ticket',
  description: "A ticket outside the caller's workspace or scope is 404, never 403.",
  access: { kind: 'session', capability: 'ticket.read' },
  params: ticketParams,
  query: z.object({ include: includeParam(ticketSideloads) }),
  responses: { 200: { description: 'The ticket', schema: TicketResponse, etag: true } },
});

export const updateTicket = defineOperation({
  operationId: 'updateTicket',
  method: 'PATCH',
  path: '/tickets/{id}',
  tag: 'Tickets',
  summary: 'Update a ticket',
  description:
    'Needs If-Match with the ETag from the last read: a stale one gets 412 with the current ' +
    'ticket, a missing one 428. A comment also needs ticket.comment.public or ' +
    'ticket.comment.internal, checked by the use case. Triggers run before responding.',
  access: { kind: 'session', capability: 'ticket.update' },
  params: ticketParams,
  headers: ifMatchHeaders,
  body: UpdateTicketRequest,
  responses: { 200: { description: 'The updated ticket', schema: TicketResponse, etag: true } },
  errors: [409, 412, 422, 428],
  problemSchemas: { 412: StaleTicketProblem },
});

export const bulkUpdateTickets = defineOperation({
  operationId: 'bulkUpdateTickets',
  method: 'POST',
  path: '/tickets/bulk_update',
  tag: 'Tickets',
  summary: 'Update up to 100 tickets',
  description:
    'Each ticket gets its own history entry and trigger run. More than 100 IDs is a 400 ' +
    '(too_big on ids). Tickets that are closed are skipped; unknown or out-of-scope ones are ' +
    'not_found.',
  access: { kind: 'session', capability: 'ticket.bulk_update' },
  headers: unsafeHeaders,
  body: BulkUpdateTicketsRequest,
  responses: { 200: { description: 'The outcome per ticket', schema: BulkUpdateTicketsResponse } },
});

export const markTicketDuplicate = defineOperation({
  operationId: 'markTicketDuplicate',
  method: 'POST',
  path: '/tickets/{id}/duplicate_of',
  tag: 'Tickets',
  summary: 'Mark a ticket as a duplicate',
  description:
    'Solves this ticket with the tag duplicate and links both tickets with internal notes (TKT-07).',
  access: { kind: 'session', capability: 'ticket.update' },
  params: ticketParams,
  headers: unsafeHeaders,
  body: MarkTicketDuplicateRequest,
  responses: { 200: { description: 'The solved duplicate', schema: TicketResponse, etag: true } },
  errors: [409, 422],
});

/** Every Tickets operation, in the order they appear in PRD section 15. */
export const ticketOperations = [
  listTickets,
  createTicket,
  getTicket,
  updateTicket,
  bulkUpdateTickets,
  markTicketDuplicate,
] as const;
