// Exemplar resource: Ticket events, the read-only history of a ticket (PRD section 15, TKT-02,
// ADR 0006). ARCH-02a, ADR 0008. Shows a read-only list: cursor pagination, side-loading and the
// capability. There is no create, update or delete operation: history is append-only, and the
// absence of those operations is part of the contract (TKT-02 "History cannot be edited").
import { z } from 'zod';
import { listQuery, listResponse, Timestamp, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';
import { SideloadedUser } from './sideloads.schema.ts';
import { ticketParams } from './tickets.schema.ts';

/**
 * The `source` values of ADR 0006, as stored: what kind of thing made the change, never the
 * person's role. `agent` is any staff member acting by hand (agent, admin or owner; there is no
 * `admin` source). `end_user` is the customer (an email reply, the portal, the web form, a chat
 * message). The pattern must stay equal to the CHECK on `ticket_event.source`.
 */
export const EventSource = z
  .string()
  .regex(
    /^(agent|end_user|ai|api|system|(rule:trigger|automation|macro):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/,
  )
  .describe('agent, end_user, ai, api, system, rule:trigger:<id>, automation:<id> or macro:<id>');

/** A value before or after a change: IDs, enum values, numbers, booleans, timestamps or text. */
const ChangeValue = z.union([z.string(), z.number(), z.boolean(), z.array(z.string()), z.null()]);

/**
 * One field change, built from the stored `payload` and `free_text` of the event (ADR 0008
 * section 11; schemas in `../events/event-payloads.ts`). `field` is the payload's `field`, or
 * `custom_field:<ticket_field id>` for a custom field. Values of text fields (subject, tags, every
 * custom field) come from `free_text` and read null once erasure has redacted them; `redacted_at`
 * on the event says so.
 */
export const TicketChange = named(
  'TicketChange',
  z.object({
    field: z
      .string()
      .regex(/^[a-z][a-z0-9_]*(:[0-9a-f-]{36})?$/)
      .describe('A ticket field, or custom_field:<ticket_field id>'),
    from: ChangeValue,
    to: ChangeValue,
  }),
  'One field changed by a ticket event.',
);

/** One step in a ticket's history (ADR 0006: one row per source per step). */
export const TicketEvent = named(
  'TicketEvent',
  z.object({
    id: Uuid,
    ticket_id: Uuid,
    seq: z.number().int().min(1).describe('Position in the ticket history: 1, 2, 3, no gaps'),
    source: EventSource,
    source_name: z
      .string()
      .nullable()
      .describe('Current name of the trigger, automation or macro, or "Deleted trigger"'),
    actor_id: Uuid.nullable().describe('The person whose action it was; null for system steps'),
    comment_id: Uuid.nullable().describe('The comment this step added, if any'),
    changes: z.array(TicketChange),
    redacted_at: Timestamp.nullable().describe('When erasure removed the text values (PRV-02)'),
    created_at: Timestamp,
  }),
  'One entry in the append-only ticket history.',
);

/** A page of history, oldest first (by `seq`). */
export const TicketEventListResponse = named(
  'TicketEventListResponse',
  listResponse('ticket_events', TicketEvent, { users: SideloadedUser }),
  'A page of ticket history and the users it mentions.',
);

export const listTicketEvents = defineOperation({
  operationId: 'listTicketEvents',
  method: 'GET',
  path: '/tickets/{id}/events',
  tag: 'Ticket events',
  summary: 'List the history of a ticket',
  description:
    'Oldest first. History shows internal changes, so it needs the capability that reads ' +
    'internal notes; end users never hold it (TKT-02).',
  access: { kind: 'session', capability: 'ticket.comment.internal' },
  params: ticketParams,
  query: listQuery(['users']),
  responses: { 200: { description: 'A page of history', schema: TicketEventListResponse } },
});

/** Every Ticket events operation. */
export const ticketEventOperations = [listTicketEvents] as const;
