// Groups and their memberships (PRD section 15, ADM-01, IAM-06). ARCH-02a, ADR 0008.
// Fields follow `group` and `group_membership` (PRD section 14). A membership has no ID of its own
// (its key is the pair group + user), so it is addressed by both IDs in the path.
// Reading groups is open to every agent (pickers, views); changing them is `user.manage_agents`.
import { z } from 'zod';
import { listQuery, listResponse, Timestamp, unsafeHeaders, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';

/** A group in a path. */
export const groupParams = z.object({ id: Uuid });

/** A group name: trimmed, unique per workspace (the use case answers 422 for a duplicate). */
const GroupName = z.string().trim().min(1).max(200);

/** An agent team. */
export const Group = named(
  'Group',
  z.object({ id: Uuid, name: z.string(), created_at: Timestamp, updated_at: Timestamp }),
  'A team of agents.',
);

/** `POST /groups`. */
export const CreateGroupRequest = named(
  'CreateGroupRequest',
  z.strictObject({ name: GroupName }),
  'Creates a group.',
);

/** `PATCH /groups/{id}`. */
export const UpdateGroupRequest = named(
  'UpdateGroupRequest',
  z.strictObject({ name: GroupName }),
  'Renames a group.',
);

/** One group. */
export const GroupResponse = named('GroupResponse', z.object({ group: Group }), 'One group.');

/** A page of groups. */
export const GroupListResponse = named(
  'GroupListResponse',
  listResponse('groups', Group),
  'A page of groups.',
);

/** An agent's place in a group. */
export const GroupMembership = named(
  'GroupMembership',
  z.object({ group_id: Uuid, user_id: Uuid, created_at: Timestamp }),
  'One agent in one group.',
);

/** `POST /group_memberships`. */
export const CreateGroupMembershipRequest = named(
  'CreateGroupMembershipRequest',
  z.strictObject({ group_id: Uuid, user_id: Uuid }),
  'Adds an agent to a group.',
);

/** One membership. */
export const GroupMembershipResponse = named(
  'GroupMembershipResponse',
  z.object({ group_membership: GroupMembership }),
  'One group membership.',
);

/** A page of memberships. */
export const GroupMembershipListResponse = named(
  'GroupMembershipListResponse',
  listResponse('group_memberships', GroupMembership),
  'A page of group memberships.',
);

export const listGroups = defineOperation({
  operationId: 'listGroups',
  method: 'GET',
  path: '/groups',
  tag: 'Groups',
  summary: 'List groups',
  access: { kind: 'session', capability: 'user.read' },
  query: listQuery(null),
  responses: { 200: { description: 'A page of groups', schema: GroupListResponse } },
});

export const createGroup = defineOperation({
  operationId: 'createGroup',
  method: 'POST',
  path: '/groups',
  tag: 'Groups',
  summary: 'Create a group',
  description: 'A name already used in the workspace is 422 (ADM-01).',
  access: { kind: 'session', capability: 'user.manage_agents' },
  headers: unsafeHeaders,
  body: CreateGroupRequest,
  responses: { 201: { description: 'The new group', schema: GroupResponse } },
  errors: [409, 422],
});

export const getGroup = defineOperation({
  operationId: 'getGroup',
  method: 'GET',
  path: '/groups/{id}',
  tag: 'Groups',
  summary: 'Get a group',
  access: { kind: 'session', capability: 'user.read' },
  params: groupParams,
  responses: { 200: { description: 'The group', schema: GroupResponse } },
});

export const updateGroup = defineOperation({
  operationId: 'updateGroup',
  method: 'PATCH',
  path: '/groups/{id}',
  tag: 'Groups',
  summary: 'Rename a group',
  access: { kind: 'session', capability: 'user.manage_agents' },
  params: groupParams,
  headers: unsafeHeaders,
  body: UpdateGroupRequest,
  responses: { 200: { description: 'The renamed group', schema: GroupResponse } },
  errors: [409, 422],
});

export const deleteGroup = defineOperation({
  operationId: 'deleteGroup',
  method: 'DELETE',
  path: '/groups/{id}',
  tag: 'Groups',
  summary: 'Delete a group',
  description:
    'Tickets in the group move to `target_group_id`, which is required when the group has ' +
    'tickets (ADM-01). The last group of a workspace cannot be deleted (422).',
  access: { kind: 'session', capability: 'user.manage_agents' },
  params: groupParams,
  query: z.object({
    target_group_id: Uuid.optional().describe('The group that takes over the tickets'),
  }),
  headers: unsafeHeaders,
  responses: { 204: { description: 'The group is deleted' } },
  errors: [409, 422],
});

export const listGroupMemberships = defineOperation({
  operationId: 'listGroupMemberships',
  method: 'GET',
  path: '/group_memberships',
  tag: 'Groups',
  summary: 'List group memberships',
  access: { kind: 'session', capability: 'user.read' },
  query: listQuery(null, {
    group_id: Uuid.optional(),
    user_id: Uuid.optional(),
  }),
  responses: {
    200: { description: 'A page of memberships', schema: GroupMembershipListResponse },
  },
});

export const createGroupMembership = defineOperation({
  operationId: 'createGroupMembership',
  method: 'POST',
  path: '/group_memberships',
  tag: 'Groups',
  summary: 'Add an agent to a group',
  description: 'A group or user of another workspace is 422 "Group not found" (IAM-06, ADM-01).',
  access: { kind: 'session', capability: 'user.manage_agents' },
  headers: unsafeHeaders,
  body: CreateGroupMembershipRequest,
  responses: { 201: { description: 'The new membership', schema: GroupMembershipResponse } },
  errors: [409, 422],
});

export const deleteGroupMembership = defineOperation({
  operationId: 'deleteGroupMembership',
  method: 'DELETE',
  path: '/group_memberships/{group_id}/{user_id}',
  tag: 'Groups',
  summary: 'Remove an agent from a group',
  description: 'An agent must keep at least one group: removing the last one is 422 (ADM-01).',
  access: { kind: 'session', capability: 'user.manage_agents' },
  params: z.object({ group_id: Uuid, user_id: Uuid }),
  headers: unsafeHeaders,
  responses: { 204: { description: 'The agent is removed from the group' } },
  errors: [422],
});

/** Every Groups operation, including memberships. */
export const groupOperations = [
  listGroups,
  createGroup,
  getGroup,
  updateGroup,
  deleteGroup,
  listGroupMemberships,
  createGroupMembership,
  deleteGroupMembership,
] as const;
