// Outbound webhooks and Slack (ARCH-01a, ADR 0002). SQL source of truth: migrations/0009_integrations.sql.
import { sql } from 'drizzle-orm';
import { boolean, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { createdAt, id, tenantId, timestamptz, updatedAt } from '../columns.ts';

/** An endpoint a tenant wants its ticket events sent to. */
export const webhooks = pgTable('webhook', {
  tenantId: tenantId(),
  id: id(),
  url: text('url').notNull(),
  events: text('events')
    .array()
    .notNull()
    .default(sql`'{}'`),
  /** Signing secret as AES-256-GCM ciphertext (SEC-03); never plain text, never logged. */
  secretEnc: text('secret_enc').notNull(),
  active: boolean('active').notNull().default(true),
  failureCount: integer('failure_count').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** One attempt to deliver one event to one webhook. */
export const webhookDeliveries = pgTable('webhook_delivery', {
  tenantId: tenantId(),
  id: id(),
  webhookId: uuid('webhook_id').notNull(),
  eventId: uuid('event_id').notNull(),
  attempt: integer('attempt').notNull().default(1),
  statusCode: integer('status_code'),
  latencyMs: integer('latency_ms'),
  responseSnippet: text('response_snippet'),
  nextAttemptAt: timestamptz('next_attempt_at'),
  createdAt: createdAt(),
});

/** Where a tenant's Slack alerts go. INT-03 adds further columns. */
export const slackConnections = pgTable('slack_connection', {
  tenantId: tenantId(),
  id: id(),
  channel: text('channel').notNull(),
  /** Slack credential as AES-256-GCM ciphertext (SEC-03). */
  secretEnc: text('secret_enc'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
