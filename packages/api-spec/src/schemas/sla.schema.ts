// SLA policy, business-hours schedule and a ticket's SLA clocks (PRD section 15, SLA-01, SLA-02,
// ADM-05). ARCH-02a, ADR 0008. Fields follow `sla_policy`, `schedule`, `holiday` and
// `ticket_sla_timer` (PRD section 14). One policy and one schedule per workspace in the MVP, so
// they are singletons: no ID in the path. Changing either is for admins (`rules.manage`, an agent
// gets 403); the metric names are `SlaMetric` from the event catalogue, not retyped here.
import { z } from 'zod';
import { SlaMetric } from '../events/event-payloads.ts';
import { Timestamp, unsafeHeaders, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';
import { TicketPriority, TicketRef } from './tickets.schema.ts';

/** A ticket in a path (UUID or number). */
export const slaTicketParams = z.object({ id: TicketRef });

/** One target: how long a priority has for one metric (SLA-01). */
export const SlaTarget = named(
  'SlaTarget',
  z.strictObject({
    priority: TicketPriority,
    metric: SlaMetric,
    target_minutes: z
      .number()
      .int()
      .min(1)
      .max(525_600)
      .describe('At least 1 minute, at most one year ("Targets must be at least 1 minute")'),
    business_hours: z
      .boolean()
      .describe('True counts only business hours; false counts calendar hours'),
  }),
  'The time limit of one metric for one priority.',
);

/** The workspace's SLA policy: at most one target per priority and metric (4 x 3 = 12). */
export const SlaPolicy = named(
  'SlaPolicy',
  z.object({
    targets: z.array(SlaTarget).max(12),
    updated_at: Timestamp,
  }),
  'The workspace SLA policy.',
);

/** `PUT /sla_policy`: the whole list of targets replaces the stored one. */
export const ReplaceSlaPolicyRequest = named(
  'ReplaceSlaPolicyRequest',
  z.strictObject({ targets: z.array(SlaTarget).max(12) }),
  'Replaces every target of the SLA policy.',
);

/** One policy. */
export const SlaPolicyResponse = named(
  'SlaPolicyResponse',
  z.object({ sla_policy: SlaPolicy }),
  'The workspace SLA policy.',
);

/** A day of the week, as a lower-case English name. */
export const Weekday = z.enum([
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
]);

const OpeningTime = z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/);
/** `24:00` closes a day at midnight, so an all-day opening is 00:00 to 24:00. */
const ClosingTime = z.string().regex(/^(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$/);

/** One opening interval on one weekday, in the schedule's timezone. */
export const WeeklyInterval = named(
  'WeeklyInterval',
  z.strictObject({
    day: Weekday,
    start: OpeningTime.describe('HH:MM, 24-hour, in the schedule timezone'),
    end: ClosingTime.describe('HH:MM after start; 24:00 means midnight'),
  }),
  'Open hours on one weekday.',
);

/** A day the business is closed. */
export const Holiday = named(
  'Holiday',
  z.strictObject({
    date: z.iso.date().describe('The calendar day, in the schedule timezone'),
    name: z.string().trim().min(1).max(100),
  }),
  'A holiday: SLA clocks pause and chat shows offline.',
);

/** The workspace's business hours (ADM-05). */
export const Schedule = named(
  'Schedule',
  z.object({
    timezone: z.string().describe('An IANA timezone name, for example Europe/London'),
    weekly_intervals: z.array(WeeklyInterval),
    holidays: z.array(Holiday),
    updated_at: Timestamp,
  }),
  'The workspace business hours and holidays.',
);

/**
 * `PUT /schedule`: replaces the intervals and holidays. Overlapping or backwards intervals are a
 * 422 ("Intervals overlap", "End time must be after start time", ADM-05). A schedule change never
 * moves a target that already started (SLA-02).
 */
export const ReplaceScheduleRequest = named(
  'ReplaceScheduleRequest',
  z.strictObject({
    timezone: z.string().min(1).max(64),
    weekly_intervals: z.array(WeeklyInterval).max(70),
    holidays: z.array(Holiday).max(400),
  }),
  'Replaces the business hours and holidays.',
);

/** One schedule. */
export const ScheduleResponse = named(
  'ScheduleResponse',
  z.object({ schedule: Schedule }),
  'The workspace business hours.',
);

/** A clock's state now. `paused` while the ticket is pending or on hold (SLA-01). */
export const SlaTimerState = z.enum(['running', 'paused', 'fulfilled', 'breached']);

/** A stretch when a clock did not run, and which history steps stopped and restarted it. */
export const SlaPause = named(
  'SlaPause',
  z.object({
    paused_at: Timestamp,
    resumed_at: Timestamp.nullable().describe('Null while still paused'),
    paused_by_event_seq: z
      .number()
      .int()
      .min(1)
      .describe('The ticket event that paused it (GET /tickets/{id}/events)'),
    resumed_by_event_seq: z.number().int().min(1).nullable(),
  }),
  'One pause of an SLA clock.',
);

/** One SLA clock of a ticket (`ticket_sla_timer`). */
export const SlaTimer = named(
  'SlaTimer',
  z.object({
    id: Uuid,
    metric: SlaMetric,
    state: SlaTimerState,
    target_minutes: z.number().int().min(1),
    business_hours: z.boolean(),
    started_at: Timestamp,
    due_at: Timestamp,
    fulfilled_at: Timestamp.nullable(),
    breached_at: Timestamp.nullable(),
    pauses: z.array(SlaPause),
  }),
  'One SLA clock of a ticket, with every pause.',
);

/** A ticket's SLA clocks. An empty list means "No SLA applies to this ticket" (SLA-02). */
export const TicketSla = named(
  'TicketSla',
  z.object({ ticket_id: Uuid, timers: z.array(SlaTimer).max(100) }),
  'The SLA clocks of one ticket.',
);

/** One ticket's SLA. */
export const TicketSlaResponse = named(
  'TicketSlaResponse',
  z.object({ sla: TicketSla }),
  'The SLA timeline of one ticket.',
);

export const getSlaPolicy = defineOperation({
  operationId: 'getSlaPolicy',
  method: 'GET',
  path: '/sla_policy',
  tag: 'SLA',
  summary: 'Get the SLA policy',
  access: { kind: 'session', capability: 'rules.manage' },
  responses: { 200: { description: 'The SLA policy', schema: SlaPolicyResponse } },
});

export const replaceSlaPolicy = defineOperation({
  operationId: 'replaceSlaPolicy',
  method: 'PUT',
  path: '/sla_policy',
  tag: 'SLA',
  summary: 'Replace the SLA policy',
  description:
    'A target under 1 minute is refused and nothing changes (SLA-01a). Writes an audit event ' +
    '(sla_policy).',
  access: { kind: 'session', capability: 'rules.manage' },
  headers: unsafeHeaders,
  body: ReplaceSlaPolicyRequest,
  responses: { 200: { description: 'The saved policy', schema: SlaPolicyResponse } },
  errors: [409, 422],
});

export const getSchedule = defineOperation({
  operationId: 'getSchedule',
  method: 'GET',
  path: '/schedule',
  tag: 'SLA',
  summary: 'Get the business hours',
  access: { kind: 'session', capability: 'rules.manage' },
  responses: { 200: { description: 'The schedule', schema: ScheduleResponse } },
});

export const replaceSchedule = defineOperation({
  operationId: 'replaceSchedule',
  method: 'PUT',
  path: '/schedule',
  tag: 'SLA',
  summary: 'Replace the business hours',
  description:
    'Overlapping or backwards intervals are refused and nothing is saved (ADM-05). Targets ' +
    'already running keep their due time (SLA-02).',
  access: { kind: 'session', capability: 'rules.manage' },
  headers: unsafeHeaders,
  body: ReplaceScheduleRequest,
  responses: { 200: { description: 'The saved schedule', schema: ScheduleResponse } },
  errors: [409, 422],
});

export const getTicketSla = defineOperation({
  operationId: 'getTicketSla',
  method: 'GET',
  path: '/tickets/{id}/sla',
  tag: 'SLA',
  summary: 'Get the SLA clocks of a ticket',
  description:
    'Read-only for agents. A ticket outside the caller scope or in another workspace is a 404 ' +
    '(SLA-02).',
  access: { kind: 'session', capability: 'ticket.read' },
  params: slaTicketParams,
  responses: { 200: { description: 'The SLA timeline', schema: TicketSlaResponse } },
});

/** Every SLA operation, in the order of PRD section 15. */
export const slaOperations = [
  getSlaPolicy,
  replaceSlaPolicy,
  getSchedule,
  replaceSchedule,
  getTicketSla,
] as const;
