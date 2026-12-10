// Suspended email: inbound mail held aside instead of becoming a ticket (PRD section 15, EML-04,
// TEN-05). ARCH-02a, ADR 0008. Fields follow `suspended_email` (PRD section 14); the stored raw
// message (`raw_storage_key`) is never exposed, so the API does not show a body. Held mail is
// deleted after 14 days. Every operation is for admins (`email.suspended.manage`): an agent gets
// 403, mail of another workspace is a 404 (EML-04).
import { z } from 'zod';
import { listQuery, listResponse, Timestamp, unsafeHeaders, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';

/** A suspended email in a path. */
export const suspendedEmailParams = z.object({ id: Uuid });

/** Why a message was held: the reasons named in EML-04, TEN-05 and INT-02 as fixed codes. */
export const SuspendedReason = z.enum([
  'failed_authentication',
  'blocked',
  'automatic_reply',
  'possible_mail_loop',
  'not_allowed',
  'too_large',
  'unparseable',
]);

/** A held message, without its body. */
export const SuspendedEmail = named(
  'SuspendedEmail',
  z.object({
    id: Uuid,
    from_address: z.string().describe('The sender address as received'),
    subject: z.string(),
    reason: SuspendedReason,
    created_at: Timestamp,
  }),
  'An inbound email held aside, with the reason.',
);

/** A page of suspended emails, newest first. */
export const SuspendedEmailListResponse = named(
  'SuspendedEmailListResponse',
  listResponse('suspended_emails', SuspendedEmail),
  'A page of suspended emails.',
);

export const listSuspendedEmails = defineOperation({
  operationId: 'listSuspendedEmails',
  method: 'GET',
  path: '/suspended_emails',
  tag: 'Suspended email',
  summary: 'List suspended emails',
  description: 'Newest first; mail older than 14 days is gone.',
  access: { kind: 'session', capability: 'email.suspended.manage' },
  query: listQuery(null, { reason: SuspendedReason.optional() }),
  responses: { 200: { description: 'A page of emails', schema: SuspendedEmailListResponse } },
});

export const recoverSuspendedEmail = defineOperation({
  operationId: 'recoverSuspendedEmail',
  method: 'POST',
  path: '/suspended_emails/{id}/recover',
  tag: 'Suspended email',
  summary: 'Process a suspended email as normal mail',
  description:
    'Queues the message for the normal inbound path, so a ticket appears shortly after (EML-04).',
  access: { kind: 'session', capability: 'email.suspended.manage' },
  params: suspendedEmailParams,
  headers: unsafeHeaders,
  responses: { 202: { description: 'The email is queued for processing' } },
});

export const deleteSuspendedEmail = defineOperation({
  operationId: 'deleteSuspendedEmail',
  method: 'DELETE',
  path: '/suspended_emails/{id}',
  tag: 'Suspended email',
  summary: 'Delete a suspended email',
  access: { kind: 'session', capability: 'email.suspended.manage' },
  params: suspendedEmailParams,
  headers: unsafeHeaders,
  responses: { 204: { description: 'The email is deleted' } },
});

/** Every Suspended email operation. */
export const suspendedEmailOperations = [
  listSuspendedEmails,
  recoverSuspendedEmail,
  deleteSuspendedEmail,
] as const;
