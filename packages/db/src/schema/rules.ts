// Views, macros, triggers and automations (ARCH-01a, ADR 0002). SQL source of truth: migrations/0006_rules.sql.
// Condition and action JSON is validated by the Zod schemas in @helpdesk/api-spec before it is stored.
import { sql } from 'drizzle-orm';
import { boolean, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { createdAt, id, tenantId, updatedAt } from '../columns.ts';

/** A saved ticket list, shared or personal. */
export const views = pgTable('view', {
  tenantId: tenantId(),
  id: id(),
  title: text('title').notNull(),
  active: boolean('active').notNull().default(true),
  position: integer('position').notNull().default(0),
  /** `all`, `groups` or `user`. */
  visibility: text('visibility').notNull().default('all'),
  visibilityGroupIds: uuid('visibility_group_ids')
    .array()
    .notNull()
    .default(sql`'{}'`),
  visibilityUserId: uuid('visibility_user_id'),
  conditions: jsonb('conditions').notNull(),
  columns: jsonb('columns')
    .notNull()
    .default(sql`'[]'`),
  sort: jsonb('sort')
    .notNull()
    .default(sql`'{}'`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** A saved set of actions an agent applies by hand, shared or personal. */
export const macros = pgTable('macro', {
  tenantId: tenantId(),
  id: id(),
  title: text('title').notNull(),
  active: boolean('active').notNull().default(true),
  position: integer('position').notNull().default(0),
  /** `all`, `groups` or `user`. */
  visibility: text('visibility').notNull().default('all'),
  visibilityGroupIds: uuid('visibility_group_ids')
    .array()
    .notNull()
    .default(sql`'{}'`),
  visibilityUserId: uuid('visibility_user_id'),
  actions: jsonb('actions').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Actions that run when a ticket is created or updated and the conditions match; run in `position` order. */
export const triggers = pgTable('trigger', {
  tenantId: tenantId(),
  id: id(),
  title: text('title').notNull(),
  active: boolean('active').notNull().default(true),
  position: integer('position').notNull().default(0),
  conditions: jsonb('conditions').notNull(),
  actions: jsonb('actions').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Actions that run when time passes and the conditions match. */
export const automations = pgTable('automation', {
  tenantId: tenantId(),
  id: id(),
  title: text('title').notNull(),
  active: boolean('active').notNull().default(true),
  position: integer('position').notNull().default(0),
  conditions: jsonb('conditions').notNull(),
  actions: jsonb('actions').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Idempotency record: an automation fired for a ticket in a given state. The primary key is the guard. */
export const automationFires = pgTable('automation_fire', {
  tenantId: tenantId(),
  automationId: uuid('automation_id').notNull(),
  ticketId: uuid('ticket_id').notNull(),
  matchedStateHash: text('matched_state_hash').notNull(),
  firedAt: timestamp('fired_at', { withTimezone: true }).notNull().defaultNow(),
});
