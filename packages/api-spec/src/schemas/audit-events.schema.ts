// Audit log: the read-only list of sensitive actions (PRD section 15, PRV-04, ADR 0007).
// ARCH-02a, ADR 0008. Fields follow `audit_event` (ADR 0007 section 1). Append-only: there is no
// create, update or delete operation, and the absence is part of the contract. Needs `audit.view`
// (admins and the owner); an agent gets 403 and another workspace's rows never appear (PRV-04).
// `before`, `after` and `details` hold only the keys the action's allowlist names
// (`auditActions` in `../events/event-payloads.ts`), never a person's name, email or message.
// A CSV of the filtered list comes from `POST /exports` with kind `audit_events_csv`.
import { z } from 'zod';
import { AUDIT_AREAS, auditActions, type AuditAction } from '../events/event-payloads.ts';
import { listQuery, listResponse, Timestamp, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';

/** The Area filter of the audit screen. */
export const AuditAreaFilter = z.enum(AUDIT_AREAS);

/** Every audit action, as `thing.verb`; the keys of `auditActions`, not retyped. */
export const AuditActionName = z.enum(Object.keys(auditActions) as [AuditAction, ...AuditAction[]]);

/** Who did it: a person, a worker job, or nobody signed in. */
export const AuditActorType = z.enum(['user', 'system', 'anonymous']);

/** A JSON object with allowlisted keys; the keys depend on `action`. */
const AuditData = z.record(z.string().max(100), z.unknown());

/** One audit row. */
export const AuditEvent = named(
  'AuditEvent',
  z.object({
    id: Uuid,
    area: AuditAreaFilter,
    action: AuditActionName,
    actor_type: AuditActorType,
    actor_id: Uuid.nullable().describe('Set only when actor_type is user'),
    target_type: z.string().max(100).nullable().describe('For example user, trigger, webhook'),
    target_id: Uuid.nullable(),
    before: AuditData.nullable().describe('The object before a change; null for events'),
    after: AuditData.nullable().describe('The object after a change; null for events'),
    details: AuditData.describe('Facts about the action, for example counts or the sign-in method'),
    ip: z
      .string()
      .max(45)
      .nullable()
      .describe('The caller address; blank after 30 days and null for worker jobs'),
    user_agent: z.string().max(512).nullable(),
    created_at: Timestamp,
  }),
  'One entry of the audit log.',
);

/** A page of audit events, newest first. */
export const AuditEventListResponse = named(
  'AuditEventListResponse',
  listResponse('audit_events', AuditEvent),
  'A page of audit events, newest first.',
);

export const listAuditEvents = defineOperation({
  operationId: 'listAuditEvents',
  method: 'GET',
  path: '/audit_events',
  tag: 'Audit log',
  summary: 'List audit events',
  description:
    'Newest first, kept 400 days. Every filter is optional and they combine. `action` is ' +
    'looked up inside its area.',
  access: { kind: 'session', capability: 'audit.view' },
  query: listQuery(null, {
    area: AuditAreaFilter.optional(),
    action: AuditActionName.optional(),
    actor_id: Uuid.optional(),
    target_type: z
      .string()
      .max(100)
      .regex(/^[a-z][a-z_]*$/)
      .optional(),
    target_id: Uuid.optional(),
    created_after: Timestamp.optional().describe('Events at or after this instant'),
    created_before: Timestamp.optional().describe('Events before this instant'),
    same_ip_as: Uuid.optional().describe(
      'An audit event ID: only events from the same address as that event, matched on the ' +
        'keyed hash, so it still works after the address is blanked (ADR 0007). An address is ' +
        'never sent in the URL',
    ),
  }),
  responses: { 200: { description: 'A page of audit events', schema: AuditEventListResponse } },
});

/** Every Audit log operation. Read-only by design. */
export const auditEventOperations = [listAuditEvents] as const;
