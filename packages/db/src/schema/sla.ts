// SLA policy, business hours and per-ticket timers (ARCH-01a, ADR 0002). SQL source of truth: migrations/0007_sla.sql.
import { sql } from 'drizzle-orm';
import { boolean, date, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { createdAt, id, tenantId, timestamptz, updatedAt } from '../columns.ts';

/** Response and resolution targets by priority; one per tenant in the MVP. */
export const slaPolicies = pgTable('sla_policy', {
  tenantId: tenantId(),
  id: id(),
  targets: jsonb('targets').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Business hours as weekly intervals in the schedule's own timezone; one per tenant in the MVP. */
export const schedules = pgTable('schedule', {
  tenantId: tenantId(),
  id: id(),
  weeklyIntervals: jsonb('weekly_intervals').notNull(),
  timezone: text('timezone').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** A day the schedule is closed. */
export const holidays = pgTable('holiday', {
  tenantId: tenantId(),
  id: id(),
  scheduleId: uuid('schedule_id').notNull(),
  /** A calendar day as 'YYYY-MM-DD'; a string so no timezone can shift it. */
  date: date('date', { mode: 'string' }).notNull(),
  name: text('name').notNull(),
});

/** One running or finished SLA clock for one metric of one ticket. */
export const ticketSlaTimers = pgTable('ticket_sla_timer', {
  tenantId: tenantId(),
  id: id(),
  ticketId: uuid('ticket_id').notNull(),
  metric: text('metric').notNull(),
  targetMinutes: integer('target_minutes').notNull(),
  businessHours: boolean('business_hours').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  pausedIntervals: jsonb('paused_intervals')
    .notNull()
    .default(sql`'[]'`),
  dueAt: timestamptz('due_at'),
  fulfilledAt: timestamptz('fulfilled_at'),
  breachedAt: timestamptz('breached_at'),
});
