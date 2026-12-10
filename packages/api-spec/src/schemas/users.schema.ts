// Users: customers, agents, admins and owners (PRD section 15, IAM-07, WS-08, PRV-01, PRV-02).
// ARCH-02a, ADR 0008. Fields follow the `user` table in packages/db/src/schema/identity.ts.
// Credentials, TOTP secrets and password hashes never appear here (ADR 0005). Agents are invited
// (IAM-07), so `POST /users` creates end users only.
import { z } from 'zod';
import {
  includeParam,
  listQuery,
  listResponse,
  Timestamp,
  unsafeHeaders,
  Uuid,
} from './conventions.ts';
import { ExportResponse } from './exports.schema.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';
import { SideloadedOrganization, UserRole } from './sideloads.schema.ts';
import { Tag } from './tickets.schema.ts';

/** Which tickets an agent sees (IAM-06): all, those in their groups or assigned to them, or only their own. */
export const TicketScope = z.enum(['all', 'my_groups', 'assigned_to_me']);
/** An agent's chat availability (WS-05). */
export const Presence = z.enum(['online', 'away', 'offline']);

/**
 * A person's display name: 1 to 200 characters, no control characters (NUL, newlines, ESC, DEL).
 * The pattern shows in OpenAPI; it keeps log lines and email headers free of injected text
 * (security review N1).
 */
export const PersonName = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[^\p{Cc}]+$/u, { error: 'Must not contain control characters' });

const IANA_ZONES: ReadonlySet<string> = new Set([...Intl.supportedValuesOf('timeZone'), 'UTC']);

/**
 * An IANA time zone such as `Europe/London` or `UTC`. JSON Schema cannot list the zones, so the
 * check is a runtime refinement against the Node ICU list and the OpenAPI document carries only
 * the type, the length and this description (security review N1).
 */
export const Timezone = z
  .string()
  .max(64)
  .refine((zone) => IANA_ZONES.has(zone), { error: 'Must be an IANA time zone' })
  .describe('An IANA time zone name, for example Europe/London, or UTC');

/** A BCP 47 language tag such as `en`, `en-GB` or `pt-BR` (security review N1). */
export const Locale = z
  .string()
  .max(35)
  .regex(/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, { error: 'Must be a BCP 47 language tag' })
  .describe('A BCP 47 language tag, for example en-GB');

/** A user in a path. */
export const userParams = z.object({ id: Uuid });

/** A user as the API returns it to staff. Agent-only fields are null for end users. */
export const User = named(
  'User',
  z.object({
    id: Uuid,
    role: UserRole,
    email: z.string().nullable().describe('Lower case; null once the user is erased'),
    name: z.string(),
    locale: z.string().nullable(),
    timezone: z.string().nullable(),
    ticket_scope: TicketScope.nullable().describe('Agents only (IAM-06)'),
    chat_capacity: z.number().int().min(0).nullable().describe('Agents only (CHT-04)'),
    presence: Presence.nullable().describe('Agents only (WS-05)'),
    organization_id: Uuid.nullable(),
    tags: z.array(z.string()),
    is_verified: z.boolean(),
    active: z
      .boolean()
      .describe('False once deactivated (DELETE /users/{id}, IAM-07). Derived, not a column'),
    erased_at: Timestamp.nullable().describe('Set when erasure ran (PRV-02)'),
    created_at: Timestamp,
    updated_at: Timestamp,
  }),
  'A person in the workspace.',
);

/** `POST /users`: a customer. The email is matched lower-case within the workspace. */
export const CreateUserRequest = named(
  'CreateUserRequest',
  z.strictObject({
    name: PersonName,
    email: z.email().max(254),
    locale: Locale.optional(),
    timezone: Timezone.optional(),
    organization_id: Uuid.optional(),
    tags: z.array(Tag).max(50).optional(),
  }),
  'Creates an end user (a customer).',
);

const atLeastOneField = (body: object): boolean => Object.keys(body).length > 0;
const AT_LEAST_ONE = { message: 'Change at least one field' };

/**
 * `PATCH /users/me`: the only fields a person may change about themselves. Strict, so a customer
 * who sends `role`, `organization_id` or `tags` gets a 400 (unrecognized_key) before any handler
 * runs (security review H1, ADR 0008 section 15 rule 18). The email cannot be changed (WS-08).
 */
export const UpdateCurrentUserRequest = named(
  'UpdateCurrentUserRequest',
  z
    .strictObject({
      name: PersonName.optional(),
      locale: Locale.nullable().optional(),
      timezone: Timezone.nullable().optional(),
    })
    .refine(atLeastOneField, AT_LEAST_ONE),
  'Changes the name, locale and timezone of the signed-in user.',
);

/**
 * `PATCH /users/{id}`: staff changing a customer's profile (`user.create_end_user`). Role, ticket
 * scope and chat capacity are not here: they live in `UpdateAgentSettingsRequest`, which needs
 * `user.manage_agents` (H1). The email cannot be changed in the MVP (WS-08).
 */
export const UpdateUserRequest = named(
  'UpdateUserRequest',
  z
    .strictObject({
      name: PersonName.optional(),
      locale: Locale.nullable().optional(),
      timezone: Timezone.nullable().optional(),
      organization_id: Uuid.nullable().optional(),
      tags: z.array(Tag).max(50).optional(),
    })
    .refine(atLeastOneField, AT_LEAST_ONE),
  "Changes a customer's profile.",
);

/** `PATCH /users/{id}/agent_settings`: role, ticket scope and chat capacity (IAM-06, IAM-07, CHT-04). */
export const UpdateAgentSettingsRequest = named(
  'UpdateAgentSettingsRequest',
  z
    .strictObject({
      role: z
        .enum(['agent', 'admin'])
        .optional()
        .describe('Owner and end_user are never set here (security review S1)'),
      ticket_scope: TicketScope.optional(),
      chat_capacity: z.number().int().min(0).max(100).optional(),
    })
    .refine(atLeastOneField, AT_LEAST_ONE),
  'Changes the role, ticket scope and chat capacity of a user.',
);

/** `POST /users/{id}/erase` (PRV-02a): the admin types the person's email to confirm. */
export const EraseUserRequest = named(
  'EraseUserRequest',
  z.strictObject({ confirm_email: z.email().max(254) }),
  'Confirms the erasure of one person.',
);

/** One user, with the side-loads asked for in `include`. */
export const UserResponse = named(
  'UserResponse',
  z.object({ user: User, organizations: z.array(SideloadedOrganization).optional() }),
  'One user and their organisation.',
);

/** A page of users. */
export const UserListResponse = named(
  'UserListResponse',
  listResponse('users', User, { organizations: SideloadedOrganization }),
  'A page of users and their organisations.',
);

const userSideloads = ['organizations'] as const;

export const listUsers = defineOperation({
  operationId: 'listUsers',
  method: 'GET',
  path: '/users',
  tag: 'Users',
  summary: 'List users',
  access: { kind: 'session', capability: 'user.read' },
  query: listQuery(userSideloads, {
    role: UserRole.optional(),
    organization_id: Uuid.optional(),
    query: z.string().max(500).optional().describe('Search words, for example a name or email'),
  }),
  responses: { 200: { description: 'A page of users', schema: UserListResponse } },
});

export const createUser = defineOperation({
  operationId: 'createUser',
  method: 'POST',
  path: '/users',
  tag: 'Users',
  summary: 'Create a customer',
  description: 'Agents join by invitation (IAM-07), not through this operation.',
  access: { kind: 'session', capability: 'user.create_end_user' },
  headers: unsafeHeaders,
  body: CreateUserRequest,
  responses: { 201: { description: 'The new user', schema: UserResponse } },
  errors: [409, 422],
});

export const getCurrentUser = defineOperation({
  operationId: 'getCurrentUser',
  method: 'GET',
  path: '/users/me',
  tag: 'Users',
  summary: 'Get the signed-in user',
  description: 'For every signed-in person, customers included: it returns only the caller.',
  access: { kind: 'session', capability: 'user.read', audience: 'all' },
  query: z.object({ include: includeParam(userSideloads) }),
  responses: { 200: { description: 'The signed-in user', schema: UserResponse } },
});

export const getUser = defineOperation({
  operationId: 'getUser',
  method: 'GET',
  path: '/users/{id}',
  tag: 'Users',
  summary: 'Get a user',
  description: 'A user of another workspace is 404 (TEN-02).',
  access: { kind: 'session', capability: 'user.read' },
  params: userParams,
  query: z.object({ include: includeParam(userSideloads) }),
  responses: { 200: { description: 'The user', schema: UserResponse } },
});

export const updateCurrentUser = defineOperation({
  operationId: 'updateCurrentUser',
  method: 'PATCH',
  path: '/users/me',
  tag: 'Users',
  summary: 'Update the signed-in user',
  description:
    'Every signed-in person, customers included, changes their own name, locale and timezone ' +
    'here and nothing else. Any other field is a 400 (unrecognized_key). The email cannot be ' +
    'changed in the MVP (WS-08).',
  access: { kind: 'session', capability: 'user.update_self', audience: 'all' },
  headers: unsafeHeaders,
  body: UpdateCurrentUserRequest,
  responses: { 200: { description: 'The updated user', schema: UserResponse } },
});

export const updateUser = defineOperation({
  operationId: 'updateUser',
  method: 'PATCH',
  path: '/users/{id}',
  tag: 'Users',
  summary: 'Update a user',
  description:
    "Staff only. Changes a customer's profile. A target who is an agent, admin or owner also " +
    'needs user.manage_agents (403). Role, ticket scope and chat capacity change through PATCH ' +
    '/users/{id}/agent_settings; a person changes their own profile through PATCH /users/me. ' +
    'A user of another workspace is 404.',
  access: { kind: 'session', capability: 'user.create_end_user' },
  params: userParams,
  headers: unsafeHeaders,
  body: UpdateUserRequest,
  responses: { 200: { description: 'The updated user', schema: UserResponse } },
  errors: [409, 422],
});

export const updateAgentSettings = defineOperation({
  operationId: 'updateAgentSettings',
  method: 'PATCH',
  path: '/users/{id}/agent_settings',
  tag: 'Users',
  summary: 'Change the role, ticket scope and chat capacity of a user',
  description:
    "A demotion ends the user's sessions (IAM-07). The role is agent or admin: owner is set only " +
    'by ownership transfer (no story yet) and end_user never. The use case checks that the ' +
    'target is already staff and that no one changes their own role or scope (IAM-06, IAM-07; ' +
    "ADR 0008 section 15 rule 18). The owner's role cannot be changed here (403).",
  access: { kind: 'session', capability: 'user.manage_agents' },
  params: userParams,
  headers: unsafeHeaders,
  body: UpdateAgentSettingsRequest,
  responses: { 200: { description: 'The updated user', schema: UserResponse } },
  errors: [409, 422],
});

export const deactivateUser = defineOperation({
  operationId: 'deactivateUser',
  method: 'DELETE',
  path: '/users/{id}',
  tag: 'Users',
  summary: 'Deactivate a user',
  description:
    'Deactivates, never deletes: all sessions end at once and tickets keep the assignee (IAM-07). ' +
    'The owner cannot be deactivated (403).',
  access: { kind: 'session', capability: 'user.manage_agents' },
  params: userParams,
  headers: unsafeHeaders,
  responses: { 204: { description: 'The user is deactivated' } },
});

export const exportUser = defineOperation({
  operationId: 'exportUser',
  method: 'POST',
  path: '/users/{id}/export',
  tag: 'Users',
  summary: "Export a person's data",
  description:
    'Starts the export job and writes the audit log; the file is ready in minutes (PRV-01). ' +
    'Answers 202 with the export record (kind person_json): poll GET /exports/{id} and fetch ' +
    'the file with GET /exports/{id}/download.',
  access: { kind: 'session', capability: 'privacy.manage' },
  params: userParams,
  headers: unsafeHeaders,
  responses: { 202: { description: 'The export has started', schema: ExportResponse } },
});

export const eraseUser = defineOperation({
  operationId: 'eraseUser',
  method: 'POST',
  path: '/users/{id}/erase',
  tag: 'Users',
  summary: 'Erase a person',
  description:
    'Starts the erasure job after `confirm_email` matches the person; a mismatch is 422 (PRV-02a).',
  access: { kind: 'session', capability: 'privacy.manage' },
  params: userParams,
  headers: unsafeHeaders,
  body: EraseUserRequest,
  responses: { 202: { description: 'The erasure has started' } },
  errors: [409, 422],
});

/** Every Users operation, in the order of PRD section 15. */
export const userOperations = [
  listUsers,
  createUser,
  getCurrentUser,
  getUser,
  updateCurrentUser,
  updateUser,
  updateAgentSettings,
  deactivateUser,
  exportUser,
  eraseUser,
] as const;
