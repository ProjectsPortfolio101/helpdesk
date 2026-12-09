// Live chat state (ARCH-01a, ADR 0002). SQL source of truth: migrations/0005_chat.sql.
import { integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { id, tenantId, timestamptz } from '../columns.ts';

/** The live state of one chat, 1:1 with its chat ticket. Messages are `comment` rows ordered by `chat_seq`. */
export const chatSessions = pgTable('chat_session', {
  tenantId: tenantId(),
  id: id(),
  ticketId: uuid('ticket_id').notNull(),
  visitorTokenHash: text('visitor_token_hash'),
  /** `queued`, `active`, `ended` or `visitor_left`. */
  state: text('state').notNull().default('queued'),
  queuedAt: timestamp('queued_at', { withTimezone: true }).notNull().defaultNow(),
  assignedAt: timestamptz('assigned_at'),
  endedAt: timestamptz('ended_at'),
  /** Highest `chat_seq` handed out; lock the row, increment, then insert the comment (CHT-05). */
  lastSeq: integer('last_seq').notNull().default(0),
});
