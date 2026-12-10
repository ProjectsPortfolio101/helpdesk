// Sessions: where I am signed in, and ending one (PRD section 15, IAM-04). ARCH-02a, ADR 0008.
// Fields follow `session` (PRD section 14). The session token and the IP hash are never returned.
import { z } from 'zod';
import { listQuery, listResponse, Timestamp, unsafeHeaders, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';

/** One active session of the signed-in user. */
export const UserSession = named(
  'UserSession',
  z.object({
    id: Uuid,
    user_agent: z.string().nullable().describe('The device, as the browser reported it'),
    country: z.string().length(2).nullable().describe('Two-letter country code, if known'),
    current: z.boolean().describe('True for the session making this request ("This device")'),
    created_at: Timestamp,
    last_seen_at: Timestamp,
  }),
  'A browser or device signed in as the current user.',
);

/** A page of sessions. */
export const UserSessionListResponse = named(
  'UserSessionListResponse',
  listResponse('sessions', UserSession),
  'A page of the signed-in user sessions.',
);

export const listSessions = defineOperation({
  operationId: 'listSessions',
  method: 'GET',
  path: '/users/me/sessions',
  tag: 'Sessions',
  summary: 'List my active sessions',
  description:
    "Only the caller's own sessions; another user's session is never reachable (IAM-04).",
  access: { kind: 'session', capability: 'session.revoke', audience: 'all' },
  query: listQuery(null),
  responses: { 200: { description: 'A page of sessions', schema: UserSessionListResponse } },
});

export const revokeSession = defineOperation({
  operationId: 'revokeSession',
  method: 'DELETE',
  path: '/users/me/sessions/{id}',
  tag: 'Sessions',
  summary: 'End one of my sessions',
  description: 'That session answers 401 from its next request. An unknown ID is 404 (IAM-04).',
  access: { kind: 'session', capability: 'session.revoke', audience: 'all' },
  params: z.object({ id: Uuid }),
  headers: unsafeHeaders,
  responses: { 204: { description: 'The session is ended' } },
});

/** Every Sessions operation. */
export const sessionOperations = [listSessions, revokeSession] as const;
