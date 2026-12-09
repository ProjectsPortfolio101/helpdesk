// Tickets and what hangs off them (ARCH-01a, ADR 0002 to 0004). SQL source of truth: migrations/0004_tickets.sql,
// and migrations/0012_ticket-events.sql for ticket_event (ARCH-01b, ADR 0006).
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  date,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, id, tenantId, timestamptz, updatedAt } from '../columns.ts';

/** Last ticket number handed out per tenant. Only `next_ticket_number()` writes it (ADR 0003). */
export const ticketCounters = pgTable('ticket_counter', {
  tenantId: tenantId(),
  lastNumber: integer('last_number').notNull(),
});

/** One customer request. */
export const tickets = pgTable('ticket', {
  tenantId: tenantId(),
  id: id(),
  /** Per-tenant number shown as #42. Leave it out on insert: the database assigns it (ADR 0003). */
  number: integer('number')
    .notNull()
    .default(sql`next_ticket_number()`),
  subject: text('subject').notNull(),
  status: text('status').notNull().default('new'),
  statusCategory: text('status_category').notNull().default('new'),
  priority: text('priority'),
  type: text('type'),
  dueAt: timestamptz('due_at'),
  requesterId: uuid('requester_id').notNull(),
  submitterId: uuid('submitter_id'),
  assigneeId: uuid('assignee_id'),
  groupId: uuid('group_id'),
  organizationId: uuid('organization_id'),
  channel: text('channel').notNull(),
  via: text('via'),
  tags: text('tags')
    .array()
    .notNull()
    .default(sql`'{}'`),
  locale: text('locale'),
  createdAt: createdAt(),
  /** Also the ETag checked by If-Match; the database bumps it on every update. */
  updatedAt: updatedAt(),
  solvedAt: timestamptz('solved_at'),
  closedAt: timestamptz('closed_at'),
  followUpOfId: uuid('follow_up_of_id'),
  isDemo: boolean('is_demo').notNull().default(false),
});

/** A public reply, an internal note or a chat message. */
export const comments = pgTable('comment', {
  tenantId: tenantId(),
  id: id(),
  ticketId: uuid('ticket_id').notNull(),
  authorId: uuid('author_id'),
  /** false = internal note, never shown to end users. */
  public: boolean('public').notNull(),
  bodyMd: text('body_md').notNull(),
  bodyHtml: text('body_html').notNull(),
  channel: text('channel').notNull(),
  aiAssisted: boolean('ai_assisted').notNull().default(false),
  chatSeq: integer('chat_seq'),
  clientMsgId: text('client_msg_id'),
  createdAt: createdAt(),
});

/** The only record of one stored file (ADR 0004). */
export const attachments = pgTable('attachment', {
  tenantId: tenantId(),
  id: id(),
  commentId: uuid('comment_id'),
  articleId: uuid('article_id'),
  uploaderId: uuid('uploader_id'),
  filename: text('filename').notNull(),
  contentType: text('content_type').notNull(),
  /** Bytes. */
  size: bigint('size', { mode: 'number' }).notNull(),
  /** Exactly `tenants/<tenant_id>/attachments/<uuid>`; a CHECK constraint enforces it (ADR 0004). */
  storageKey: text('storage_key').notNull(),
  /** `pending`, `clean` or `infected`; downloadable only when `clean`. */
  scanStatus: text('scan_status').notNull().default('pending'),
  createdAt: createdAt(),
});

/** A custom field definition; archived, never deleted. */
export const ticketFields = pgTable('ticket_field', {
  tenantId: tenantId(),
  id: id(),
  key: text('key').notNull(),
  type: text('type').notNull(),
  title: text('title').notNull(),
  options: jsonb('options')
    .notNull()
    .default(sql`'[]'`),
  flags: jsonb('flags')
    .notNull()
    .default(sql`'{}'`),
  position: integer('position').notNull().default(0),
  archivedAt: timestamptz('archived_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** One custom field value on one ticket; one typed column is used per field type. */
export const ticketFieldValues = pgTable('ticket_field_value', {
  tenantId: tenantId(),
  ticketId: uuid('ticket_id').notNull(),
  fieldId: uuid('field_id').notNull(),
  valueText: text('value_text'),
  valueNum: numeric('value_num'),
  valueDate: date('value_date', { mode: 'string' }),
  valueBool: boolean('value_bool'),
  valueOptions: text('value_options').array(),
});

/** People copied in on a ticket. */
export const ticketCcs = pgTable('ticket_cc', {
  tenantId: tenantId(),
  ticketId: uuid('ticket_id').notNull(),
  userId: uuid('user_id').notNull(),
});

/** Counters and first-time stamps per ticket, 1:1 with ticket. */
export const ticketMetrics = pgTable('ticket_metrics', {
  tenantId: tenantId(),
  ticketId: uuid('ticket_id').notNull(),
  reopens: integer('reopens').notNull().default(0),
  agentReplies: integer('agent_replies').notNull().default(0),
  assigneeStations: integer('assignee_stations').notNull().default(0),
  groupStations: integer('group_stations').notNull().default(0),
  firstReplyAt: timestamptz('first_reply_at'),
  firstResolvedAt: timestamptz('first_resolved_at'),
  fullResolutionMinutes: integer('full_resolution_minutes'),
});

/**
 * Append-only ticket history, one row per step (ADR 0006). The app roles may only SELECT and
 * INSERT; write it through `appendTicketEvent` in packages/services, never directly.
 */
export const ticketEvents = pgTable('ticket_event', {
  /** Defaults to `app.tenant_id`, so helpers may omit it; RLS still refuses a wrong value. */
  tenantId: tenantId().default(sql`nullif(current_setting('app.tenant_id', true), '')::uuid`),
  id: id(),
  ticketId: uuid('ticket_id').notNull(),
  /** Gapless position per ticket. Leave it out: the `ticket_event_assign_seq` trigger sets it. */
  seq: integer('seq').notNull().default(0),
  /** `agent`, `ai`, `api`, `system`, or `rule:trigger:<uuid>`, `automation:<uuid>`, `macro:<uuid>`. */
  source: text('source').notNull(),
  /** Required when `source` is `agent`. */
  actorId: uuid('actor_id'),
  commentId: uuid('comment_id'),
  /** `{"changes":[{"field","from","to"}]}`; ids, enum values, numbers, booleans, timestamps only. */
  payload: jsonb('payload')
    .notNull()
    .default(sql`'{}'`),
  /** Text a person typed, keyed by field; the only content erasure removes. */
  freeText: jsonb('free_text'),
  redactedAt: timestamptz('redacted_at'),
  createdAt: createdAt(),
});
