// AI call log and intent list (ARCH-01a, ADR 0002). SQL source of truth: migrations/0011_ai.sql.
import { integer, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { createdAt, id, tenantId, updatedAt } from '../columns.ts';

/** One row per call to a language model, with redacted input and output. Kept 30 days. */
export const aiCallLogs = pgTable('ai_call_log', {
  tenantId: tenantId(),
  id: id(),
  ticketId: uuid('ticket_id'),
  feature: text('feature').notNull(),
  model: text('model').notNull(),
  templateVersion: text('template_version').notNull(),
  tokensIn: integer('tokens_in'),
  tokensOut: integer('tokens_out'),
  latencyMs: integer('latency_ms'),
  promptRedacted: text('prompt_redacted'),
  outputRedacted: text('output_redacted'),
  createdAt: createdAt(),
});

/** The intents the AI may suggest for a ticket; admins edit the list. AI-04 adds further columns. */
export const intents = pgTable('intent', {
  tenantId: tenantId(),
  id: id(),
  /** For example `refund_request`; unique per tenant and used in rule conditions. */
  key: text('key').notNull(),
  title: text('title').notNull(),
  position: integer('position').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
