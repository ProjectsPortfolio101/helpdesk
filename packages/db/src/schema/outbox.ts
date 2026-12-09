// Transactional outbox (ARCH-01b, ADR 0006 section 4). SQL source of truth: migrations/0013_outbox.sql.
import { sql } from 'drizzle-orm';
import { integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core';
import { createdAt, id, tenantId, timestamptz } from '../columns.ts';

/**
 * One side-effect event, written in the same transaction as the change and relayed to BullMQ at
 * least once. Write it through `enqueueOutboxEvent` in packages/services, never directly.
 */
export const outboxEvents = pgTable('outbox_event', {
  /** Defaults to `app.tenant_id`, so helpers may omit it; RLS still refuses a wrong value. */
  tenantId: tenantId().default(sql`nullif(current_setting('app.tenant_id', true), '')::uuid`),
  /** The event id: consumer idempotency key and webhook `X-Helpdesk-Event-Id`. */
  id: id(),
  /** `resource.action` from PRD section 15, for example `ticket.status_changed`. */
  type: text('type').notNull(),
  /** Thin: ids, enum values and `ticket_event_seq`. No names, email addresses or message text. */
  payload: jsonb('payload')
    .notNull()
    .default(sql`'{}'`),
  /** `pending`, `sent` (handed to BullMQ) or `dead` (dead letter). */
  status: text('status').notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  /** Not claimed before this time (backoff). */
  availableAt: timestamptz('available_at').notNull().defaultNow(),
  /** An error code of at most 200 characters, never payload content. */
  lastError: text('last_error'),
  createdAt: createdAt(),
  /** Set exactly when `status` is `sent`. */
  publishedAt: timestamptz('published_at'),
});
