// Everything that is stored about an event, as closed schemas (ARCH-02a, #12; ADR 0006, ADR 0007,
// ADR 0008 sections 10 and 11). Four parts, in this order:
//   1. `ticket_event.payload`  what one history step changed: IDs, enum values, timestamps only.
//   2. `ticket_event.free_text` the words a person typed; the only part erasure removes (PRV-02).
//   3. `outbox_event.payload`  one thin schema per PRD section 15 event, and the webhook envelope.
//   4. `audit_event`           the action list with the keys each action may keep.
//
// The rule that makes this file security-relevant: `ticket_event.payload` and `outbox_event.payload`
// can never be edited or erased (ADR 0006), so nothing a person typed and nothing that names a
// person may enter them. In a payload schema every object is `z.strictObject` and every string is an
// enum, a literal, `Uuid` or `Timestamp`. `events/event-payloads.test.ts` walks every schema in
// `eventPayloadSchemas` and fails on any other string and on any object that accepts unknown keys.
//
// To add a ticket field to history: classify it in TICKET_FIELD_HISTORY first (tsc fails until you
// do), then add its entry to TicketEventChange. If its values are text of any kind, the entry holds
// no value and the value goes in `freeTextSchema`. If you are not sure, it is `free_text`: text can
// be promoted to the payload later, but a payload row can never be cleaned.
import { z } from 'zod';
import { Timestamp, Uuid } from '../schemas/conventions.ts';
import { UserRole } from '../schemas/sideloads.schema.ts';
import {
  CustomFieldInputValue,
  type Ticket,
  TicketPriority,
  TicketStatus,
  TicketType,
} from '../schemas/tickets.schema.ts';

// ---------------------------------------------------------------------------------------------
// 1. ticket_event.payload (ADR 0006 section 1)
// ---------------------------------------------------------------------------------------------

/** Where the history of a ticket field is stored. */
export type TicketFieldHistory = 'payload' | 'free_text' | 'not_recorded';

/**
 * Every field of the `Ticket` record (plus `cc`, which is the `ticket_cc` table), classified once.
 * `payload`: old and new value are IDs, enum values or timestamps and stay for the ticket's life.
 * `free_text`: the value is text someone typed or a workspace-defined value; the payload records
 * only that the field changed. `not_recorded`: set once or derived, so the ticket row and the
 * event's own `created_at` already say it.
 * Adding a field to `Ticket` without classifying it here is a type error (ARCH-01b security
 * review, finding 2).
 */
export const TICKET_FIELD_HISTORY = {
  id: 'not_recorded',
  number: 'not_recorded',
  subject: 'free_text',
  status: 'payload',
  priority: 'payload',
  type: 'payload',
  due_at: 'payload',
  requester_id: 'payload',
  submitter_id: 'not_recorded',
  assignee_id: 'payload',
  group_id: 'payload',
  organization_id: 'payload',
  channel: 'not_recorded',
  tags: 'free_text',
  // Every custom field value, whatever the field's type: a workspace decides what a field means,
  // so an integer can be a customer number and a date a birthday (ADR 0008, G0 question 12).
  custom_fields: 'free_text',
  locale: 'not_recorded',
  follow_up_of_id: 'not_recorded',
  is_demo: 'not_recorded',
  created_at: 'not_recorded',
  updated_at: 'not_recorded',
  solved_at: 'not_recorded',
  closed_at: 'not_recorded',
  // People copied in are recorded as user IDs. The address they were added by lives on the user
  // row, which erasure can reach; it is never written to history.
  cc: 'payload',
} as const satisfies Record<keyof z.infer<typeof Ticket> | 'cc', TicketFieldHistory>;

/** A change whose old and new value live in the payload. `from` is null when there was no value. */
function valueChange<const Field extends string, Value extends z.ZodType>(
  field: Field,
  value: Value,
) {
  return z.strictObject({
    field: z.literal(field),
    from: z.nullable(value),
    to: z.nullable(value),
  });
}

/**
 * One field changed by a history step, told apart by `field`. This union is the closed allowlist
 * of what `ticket_event.payload` may say.
 */
export const TicketEventChange = z.discriminatedUnion('field', [
  // `to` is never null: a ticket always has a status. `from` is null on the creation step.
  z.strictObject({ field: z.literal('status'), from: TicketStatus.nullable(), to: TicketStatus }),
  valueChange('priority', TicketPriority),
  valueChange('type', TicketType),
  valueChange('due_at', Timestamp),
  // `to` is never null: a ticket always has a requester. `from` is null on the creation step.
  z.strictObject({ field: z.literal('requester_id'), from: Uuid.nullable(), to: Uuid }),
  valueChange('assignee_id', Uuid),
  valueChange('group_id', Uuid),
  valueChange('organization_id', Uuid),
  // The user IDs copied in before and after the step (TKT-05). At most 50 people per ticket.
  z.strictObject({
    field: z.literal('cc'),
    from: z.array(Uuid).max(50),
    to: z.array(Uuid).max(50),
  }),
  // Text fields: the payload says only that the field changed. The values are in
  // `free_text.subject`, `free_text.tags` and `free_text.custom_fields[<field_id>]`.
  z.strictObject({ field: z.literal('subject') }),
  z.strictObject({ field: z.literal('tags') }),
  z.strictObject({
    field: z.literal('custom_field'),
    field_id: Uuid.describe('The ticket_field ID'),
  }),
]);

/**
 * The `ticket_event.payload` column. A step that only adds a comment has no changes; the comment is
 * named by the row's `comment_id` column, never copied here. The database default `{}` is valid.
 */
export const ticketEventPayloadSchema = z.strictObject({
  changes: z.array(TicketEventChange).max(150).default([]),
});

/** A parsed `ticket_event.payload`. */
export type TicketEventPayload = z.infer<typeof ticketEventPayloadSchema>;

// ---------------------------------------------------------------------------------------------
// 2. ticket_event.free_text (ADR 0006 section 1). The only schema here that may hold free strings.
// ---------------------------------------------------------------------------------------------

/**
 * A custom field value as typed or picked; the field's type decides which JSON type it is.
 * The same schema the ticket requests accept (`TicketCustomFieldInput.value`), so the bounds of
 * the request and of the event that records it cannot disagree.
 */
const FreeTextValue = CustomFieldInputValue;

/**
 * The `ticket_event.free_text` column: old and new values of the fields classified `free_text`,
 * for the same step as the payload. Erasure sets the whole column to NULL and stamps
 * `redacted_at` (PRV-02); the payload then still says which fields changed, not to what.
 * Store NULL, not `{}`, when a step changed no text field.
 */
export const freeTextSchema = z.strictObject({
  subject: z
    .strictObject({ from: z.string().max(250).nullable(), to: z.string().max(250) })
    .optional(),
  tags: z
    .strictObject({
      from: z.array(z.string().max(80)).max(50),
      to: z.array(z.string().max(80)).max(50),
    })
    .optional(),
  custom_fields: z
    .record(Uuid, z.strictObject({ from: FreeTextValue, to: FreeTextValue }))
    .optional()
    .describe('Keyed by ticket_field ID'),
});

/** A parsed `ticket_event.free_text`. */
export type TicketEventFreeText = z.infer<typeof freeTextSchema>;

// ---------------------------------------------------------------------------------------------
// 3. outbox_event.payload: one thin schema per event of PRD section 15 (ADR 0006 section 4).
// IDs, enum values, numbers, booleans and timestamps only. A consumer that needs a name, an
// address or a message loads the current row inside its own tenant transaction, so an erased
// person's data is never sent again.
// ---------------------------------------------------------------------------------------------

/** Every event name, in the order of PRD section 15. `outbox_event.type` is one of these. */
export const OUTBOX_EVENT_TYPES = [
  'ticket.created',
  'ticket.updated',
  'ticket.comment_added',
  'ticket.status_changed',
  'ticket.assigned',
  'ticket.solved',
  'ticket.reopened',
  'sla.warning',
  'sla.breached',
  'chat.started',
  'chat.agent_joined',
  'chat.message_created',
  'chat.ended',
  'user.created',
  'user.updated',
  'user.erased',
  'organization.created',
  'organization.updated',
  'kb.article_published',
  'webhook.disabled',
] as const;

/** An event name of PRD section 15. */
export type OutboxEventType = (typeof OUTBOX_EVENT_TYPES)[number];

/**
 * Keys every `ticket.*` event carries. `ticket_event_seq` is the `seq` of the history step written
 * in the same transaction; a consumer that needs order ignores an event older than one it has seen.
 */
const ticketStep = {
  ticket_id: Uuid,
  ticket_event_seq: z.number().int().min(1),
};

/** The SLA clocks of SLA-01, as stored in `ticket_sla_timer.metric`. */
export const SlaMetric = z.enum(['first_reply', 'next_reply', 'resolution']);

/** Keys of both `sla.*` events: the ticket, the clock and when it is (or was) due. */
const slaTimer = {
  ticket_id: Uuid,
  timer_id: Uuid.describe('The ticket_sla_timer ID'),
  metric: SlaMetric,
  due_at: Timestamp,
};

/** Keys every `chat.*` event carries. */
const chatSession = {
  chat_session_id: Uuid,
  ticket_id: Uuid,
};

/**
 * `user` columns whose change raises `user.updated`. Names only, never the values. `presence` is
 * left out on purpose: it changes many times a day and is not a profile change.
 */
export const UserChangedField = z.enum([
  'name',
  'email',
  'role',
  'locale',
  'timezone',
  'organization_id',
  'tags',
  'ticket_scope',
  'chat_capacity',
  'is_verified',
]);

/** `organization` fields whose change raises `organization.updated`. Names only. */
export const OrganizationChangedField = z.enum(['name', 'tier', 'tags', 'notes', 'domains']);

/** The payload schema of each outbox event. The emitting rule of each is ADR 0008 section 10. */
export const outboxEventSchemas = {
  'ticket.created': z.strictObject({ ...ticketStep }),
  // "With changes" (PRD section 15): the same closed list the history step stored.
  'ticket.updated': z.strictObject({
    ...ticketStep,
    changes: z.array(TicketEventChange).min(1).max(150),
  }),
  'ticket.comment_added': z.strictObject({
    ...ticketStep,
    comment_id: Uuid,
    public: z.boolean().describe('False for an internal note'),
  }),
  'ticket.status_changed': z.strictObject({
    ...ticketStep,
    from: TicketStatus,
    to: TicketStatus,
  }),
  // Raised when the assignee or the group changes, including to nobody (null).
  'ticket.assigned': z.strictObject({
    ...ticketStep,
    assignee_id: Uuid.nullable(),
    group_id: Uuid.nullable(),
    previous_assignee_id: Uuid.nullable(),
    previous_group_id: Uuid.nullable(),
  }),
  'ticket.solved': z.strictObject({ ...ticketStep }),
  'ticket.reopened': z.strictObject({ ...ticketStep }),
  'sla.warning': z.strictObject({ ...slaTimer }),
  'sla.breached': z.strictObject({ ...slaTimer, breached_at: Timestamp }),
  'chat.started': z.strictObject({ ...chatSession }),
  'chat.agent_joined': z.strictObject({ ...chatSession, agent_id: Uuid }),
  // Never sent to webhooks (WEBHOOK_EXCLUDED_EVENT_TYPES). The text is the comment row's.
  'chat.message_created': z.strictObject({
    ...chatSession,
    comment_id: Uuid,
    chat_seq: z.number().int().min(1),
  }),
  'chat.ended': z.strictObject({
    ...chatSession,
    state: z.enum(['ended', 'visitor_left']).describe('chat_session.state after the chat closed'),
  }),
  'user.created': z.strictObject({ user_id: Uuid, role: UserRole }),
  'user.updated': z.strictObject({
    user_id: Uuid,
    changed_fields: z.array(UserChangedField).min(1).max(UserChangedField.options.length),
  }),
  'user.erased': z.strictObject({ user_id: Uuid }),
  'organization.created': z.strictObject({ organization_id: Uuid }),
  'organization.updated': z.strictObject({
    organization_id: Uuid,
    changed_fields: z
      .array(OrganizationChangedField)
      .min(1)
      .max(OrganizationChangedField.options.length),
  }),
  // The revision names the locale (kb_revision.locale), so no locale string is needed here.
  'kb.article_published': z.strictObject({ article_id: Uuid, revision_id: Uuid }),
  'webhook.disabled': z.strictObject({
    webhook_id: Uuid,
    reason: z.enum(['consecutive_failures']),
    failure_count: z.number().int().min(1),
  }),
} as const satisfies Record<OutboxEventType, z.ZodType>;

/** The parsed payload of one event type. */
export type OutboxEventPayload<Type extends OutboxEventType> = z.infer<
  (typeof outboxEventSchemas)[Type]
>;

/** True when `type` is an event name of PRD section 15. The relay dead-letters anything else. */
export function isOutboxEventType(type: string): type is OutboxEventType {
  return (OUTBOX_EVENT_TYPES as readonly string[]).includes(type);
}

/**
 * Every stored payload schema, keyed by name: `ticket_event` for the history column and one key
 * per outbox event type. This is the map the free-text walker test covers, so a schema that is
 * stored and can never be erased must be in it.
 */
export const eventPayloadSchemas = {
  ticket_event: ticketEventPayloadSchema,
  ...outboxEventSchemas,
} as const satisfies Record<string, z.ZodType>;

// --- Webhooks (INT-01, ADR 0008 section 10) ---------------------------------------------------

/** Events that are never delivered to webhooks (PRD section 15: too chatty; a V1 option). */
export const WEBHOOK_EXCLUDED_EVENT_TYPES = ['chat.message_created'] as const;

/** The events a webhook may subscribe to: every event except the excluded ones. */
export const WebhookEventType = z.enum(OUTBOX_EVENT_TYPES).exclude(WEBHOOK_EXCLUDED_EVENT_TYPES);

/** An event name a webhook may subscribe to. */
export type WebhookEventType = z.infer<typeof WebhookEventType>;

/**
 * The JSON body of one webhook delivery of `type` (INT-01b):
 * `{ id, type, created_at, tenant_id, data }`. `id` is the `outbox_event.id`, also sent as
 * `X-Helpdesk-Event-Id` and unchanged on redelivery; `created_at` is when the event happened;
 * `data` is the stored payload of that event, unchanged.
 */
export function webhookEnvelopeSchema<const Type extends WebhookEventType>(type: Type) {
  return z.strictObject({
    id: Uuid,
    type: z.literal(type),
    created_at: Timestamp,
    tenant_id: Uuid,
    data: outboxEventSchemas[type],
  });
}

// ---------------------------------------------------------------------------------------------
// 4. audit_event: the action list (ADR 0007 section 3).
// `recordAuditEvent` keeps only the keys listed for the action and drops every other key, so a
// column a later story adds is left out until someone lists it here. An action that is not in this
// list cannot be recorded. Each story that audits something new adds its entry in a PR with the
// `security` label.
//
// What a listed key may hold: configuration and facts, never a person. A person is always an ID in
// the `actor_id` or `target_id` column, not a key here. No names, no email addresses, no message
// text, no IP address (that has its own column), and never a secret, a token, a password or its
// hash, a recovery code or a reset link. A webhook address is kept as `url_origin` (scheme and
// host) only: its path or query often carries a secret.
// ---------------------------------------------------------------------------------------------

/** The Area filter of the audit screen (`audit_event.area`). */
export const AUDIT_AREAS = ['sign_in', 'team', 'rules', 'settings', 'data'] as const;

/** One audit area. */
export type AuditArea = (typeof AUDIT_AREAS)[number];

/** What one audit action is filed under and which keys it may keep in each JSON column. */
export interface AuditActionDefinition {
  /** Stored in `audit_event.area` when the row is written. */
  area: AuditArea;
  /** Keys kept in `audit_event.before`: the object as it was. */
  before: readonly string[];
  /** Keys kept in `audit_event.after`: the object as it is now. */
  after: readonly string[];
  /** Keys kept in `audit_event.details`: facts about the action itself. */
  details: readonly string[];
}

/** A trigger as configuration (RUL-07). A reorder or a deactivation is `trigger.updated`. */
const TRIGGER_KEYS = ['title', 'active', 'position', 'conditions', 'actions'] as const;

/** A webhook as configuration. Never `url` (see above) and never the signing secret. */
const WEBHOOK_KEYS = ['url_origin', 'events', 'active'] as const;

/**
 * Every audit action, as `thing.verb`, with its allowlist.
 * Value notes: `method` is how the person signed in (`password`, `google`, `apple`) or the second
 * factor used (`totp`, `recovery_code`); `reason` is a fixed code such as `wrong_credentials` or
 * `role_changed`, never text and never the address that was typed; `provider` is `google` or
 * `apple`; every `*_count` and `sessions_revoked` is a number.
 */
export const auditActions = {
  // --- sign_in (IAM-01, IAM-02, IAM-03; PRV-04 "Audited events") ---
  'session.created': { area: 'sign_in', before: [], after: [], details: ['method', 'two_factor'] },
  'session.failed': { area: 'sign_in', before: [], after: [], details: ['method', 'reason'] },
  'session.revoked': { area: 'sign_in', before: [], after: [], details: ['reason'] },
  'two_factor.enabled': { area: 'sign_in', before: [], after: [], details: ['method'] },
  'two_factor.disabled': { area: 'sign_in', before: [], after: [], details: ['method'] },
  // An admin reset a person's lost second factor (IAM-02); their sessions end.
  'two_factor.reset': { area: 'sign_in', before: [], after: [], details: ['sessions_revoked'] },
  'recovery_codes.regenerated': { area: 'sign_in', before: [], after: [], details: [] },
  'identity.linked': { area: 'sign_in', before: [], after: ['provider'], details: [] },
  'identity.unlinked': { area: 'sign_in', before: ['provider'], after: [], details: [] },

  // --- team (IAM-07) ---
  'membership.role_changed': {
    area: 'team',
    before: ['role'],
    after: ['role'],
    details: ['sessions_revoked'],
  },

  // --- rules (RUL-07) ---
  'trigger.created': { area: 'rules', before: [], after: TRIGGER_KEYS, details: [] },
  'trigger.updated': { area: 'rules', before: TRIGGER_KEYS, after: TRIGGER_KEYS, details: [] },
  'trigger.deleted': { area: 'rules', before: TRIGGER_KEYS, after: [], details: [] },

  // --- settings (INT-01a) ---
  'webhook.created': { area: 'settings', before: [], after: WEBHOOK_KEYS, details: [] },
  'webhook.updated': { area: 'settings', before: WEBHOOK_KEYS, after: WEBHOOK_KEYS, details: [] },
  'webhook.deleted': { area: 'settings', before: WEBHOOK_KEYS, after: [], details: [] },

  // --- data (PRV-01, PRV-02a, PRV-03) ---
  // Whose data is the row's target. `subject_found` is false when no record matched (PRV-01
  // "Person with no data"); the address that was searched for is not stored.
  'export.requested': { area: 'data', before: [], after: [], details: ['subject_found'] },
  // Counts only (PRV-02a "Audit without personal data").
  'user.erased': {
    area: 'data',
    before: [],
    after: [],
    details: [
      'tickets_count',
      'comments_count',
      'attachments_count',
      'identities_count',
      'inbound_emails_count',
      'ticket_events_count',
      'ai_call_logs_count',
      'notes_flagged_count',
    ],
  },
  // The nightly retention run deleted old tickets and their history (PRV-03, ADR 0006 section 2).
  'retention.completed': {
    area: 'data',
    before: [],
    after: [],
    details: ['tickets_count', 'comments_count', 'attachments_count', 'ai_call_logs_count'],
  },
} as const satisfies Record<string, AuditActionDefinition>;

/** An action `recordAuditEvent` accepts. */
export type AuditAction = keyof typeof auditActions;
