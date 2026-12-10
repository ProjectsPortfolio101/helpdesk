// Triggers: rules that run when a ticket is created or updated (PRD section 15, RUL-03, RUL-07).
// ARCH-02a, ADR 0008. Fields follow `trigger` (PRD section 14). Triggers are for admins only
// (`rules.manage`): an agent gets 403 on every operation here (RUL-03). Order matters: a trigger
// at a lower `position` runs first, so reordering is its own operation. The rule engine
// (packages/rules) validates conditions and actions before saving and refuses an empty list of
// conditions ("Add at least one condition", RUL-03a); the contract only requires one action.
import { z } from 'zod';
import { listQuery, listResponse, Timestamp, unsafeHeaders, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';
import { ActionList } from './rule-actions.schema.ts';
import { ConditionSet } from './rule-conditions.schema.ts';

/** A trigger in a path. */
export const triggerParams = z.object({ id: Uuid });

/** A trigger as the API returns it. */
export const Trigger = named(
  'Trigger',
  z.object({
    id: Uuid,
    title: z.string(),
    active: z.boolean(),
    position: z.number().int().min(0).describe('Lower runs first'),
    conditions: ConditionSet,
    actions: ActionList,
    created_at: Timestamp,
    updated_at: Timestamp,
  }),
  'A rule that runs when a ticket is created or updated.',
);

/** `POST /triggers`. */
export const CreateTriggerRequest = named(
  'CreateTriggerRequest',
  z.strictObject({
    title: z.string().trim().min(1).max(200),
    active: z.boolean().optional(),
    conditions: ConditionSet,
    actions: ActionList.min(1),
  }),
  'Creates a trigger. It goes last in the order.',
);

/** `PATCH /triggers/{id}`. Position changes only through reorder. */
export const UpdateTriggerRequest = named(
  'UpdateTriggerRequest',
  z
    .strictObject({
      title: z.string().trim().min(1).max(200).optional(),
      active: z.boolean().optional(),
      conditions: ConditionSet.optional(),
      actions: ActionList.min(1).optional(),
    })
    .refine((body) => Object.keys(body).length > 0, { message: 'Change at least one field' }),
  'Changes a trigger.',
);

/** `PUT /triggers/reorder`: every trigger of the workspace, in the order they should run. */
export const ReorderTriggersRequest = named(
  'ReorderTriggersRequest',
  z.strictObject({
    trigger_ids: z
      .array(Uuid)
      .min(1)
      .max(500)
      .describe('Every trigger ID once, first to run first; positions become 0, 1, 2 and so on'),
  }),
  'The new order of all triggers.',
);

/** One trigger. */
export const TriggerResponse = named(
  'TriggerResponse',
  z.object({ trigger: Trigger }),
  'One trigger.',
);

/** A page of triggers, in running order. */
export const TriggerListResponse = named(
  'TriggerListResponse',
  listResponse('triggers', Trigger),
  'A page of triggers, in the order they run.',
);

export const listTriggers = defineOperation({
  operationId: 'listTriggers',
  method: 'GET',
  path: '/triggers',
  tag: 'Triggers',
  summary: 'List triggers',
  description: 'In running order (position, then creation time).',
  access: { kind: 'session', capability: 'rules.manage' },
  query: listQuery(null),
  responses: { 200: { description: 'A page of triggers', schema: TriggerListResponse } },
});

export const createTrigger = defineOperation({
  operationId: 'createTrigger',
  method: 'POST',
  path: '/triggers',
  tag: 'Triggers',
  summary: 'Create a trigger',
  description:
    'Needs at least one condition and one action, otherwise 422 (RUL-03a). Writes an audit ' +
    'event with the rule JSON (RUL-07).',
  access: { kind: 'session', capability: 'rules.manage' },
  headers: unsafeHeaders,
  body: CreateTriggerRequest,
  responses: { 201: { description: 'The new trigger', schema: TriggerResponse } },
  errors: [409, 422],
});

export const updateTrigger = defineOperation({
  operationId: 'updateTrigger',
  method: 'PATCH',
  path: '/triggers/{id}',
  tag: 'Triggers',
  summary: 'Update a trigger',
  description: 'Writes an audit event with the rule JSON before and after (RUL-07).',
  access: { kind: 'session', capability: 'rules.manage' },
  params: triggerParams,
  headers: unsafeHeaders,
  body: UpdateTriggerRequest,
  responses: { 200: { description: 'The updated trigger', schema: TriggerResponse } },
  errors: [409, 422],
});

export const deleteTrigger = defineOperation({
  operationId: 'deleteTrigger',
  method: 'DELETE',
  path: '/triggers/{id}',
  tag: 'Triggers',
  summary: 'Delete a trigger',
  description: 'Writes an audit event with the rule JSON before (RUL-07).',
  access: { kind: 'session', capability: 'rules.manage' },
  params: triggerParams,
  headers: unsafeHeaders,
  responses: { 204: { description: 'The trigger is deleted' } },
});

export const reorderTriggers = defineOperation({
  operationId: 'reorderTriggers',
  method: 'PUT',
  path: '/triggers/reorder',
  tag: 'Triggers',
  summary: 'Set the order triggers run in',
  description:
    'The list must name every trigger of the workspace exactly once, otherwise 422. Move up and ' +
    'Move down buttons send the same request as dragging (A11Y-06). Writes an audit event (RUL-07).',
  access: { kind: 'session', capability: 'rules.manage' },
  headers: unsafeHeaders,
  body: ReorderTriggersRequest,
  responses: { 204: { description: 'The new order is saved' } },
  errors: [409, 422],
});

/** Every Triggers operation, in the order of PRD section 15. */
export const triggerOperations = [
  listTriggers,
  createTrigger,
  updateTrigger,
  deleteTrigger,
  reorderTriggers,
] as const;
