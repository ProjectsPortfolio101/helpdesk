// Automations: rules that run as time passes (PRD section 15, RUL-04, RUL-05, RUL-07).
// ARCH-02a, ADR 0008. Fields follow `automation` (PRD section 14); same shape as a trigger, with
// time conditions. For admins only (`rules.manage`). Save-time checks that need the rule engine
// ("Add a time condition", "This automation could fire forever", RUL-04b) are made by the use case
// and answer 422; the contract only requires one action. PRD section 15 says "same for
// /automations", so automations have a reorder operation like triggers.
import { z } from 'zod';
import { listQuery, listResponse, Timestamp, unsafeHeaders, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';
import { ActionList } from './rule-actions.schema.ts';
import { ConditionSet } from './rule-conditions.schema.ts';
import { Ticket } from './tickets.schema.ts';

/** An automation in a path. */
export const automationParams = z.object({ id: Uuid });

/** An automation as the API returns it. */
export const Automation = named(
  'Automation',
  z.object({
    id: Uuid,
    title: z.string(),
    active: z.boolean(),
    position: z.number().int().min(0),
    conditions: ConditionSet,
    actions: ActionList,
    created_at: Timestamp,
    updated_at: Timestamp,
  }),
  'A rule that runs every few minutes on tickets that match its conditions.',
);

/** `POST /automations`. */
export const CreateAutomationRequest = named(
  'CreateAutomationRequest',
  z.strictObject({
    title: z.string().trim().min(1).max(200),
    active: z.boolean().optional(),
    conditions: ConditionSet,
    actions: ActionList.min(1),
  }),
  'Creates an automation.',
);

/** `PATCH /automations/{id}`. */
export const UpdateAutomationRequest = named(
  'UpdateAutomationRequest',
  z
    .strictObject({
      title: z.string().trim().min(1).max(200).optional(),
      active: z.boolean().optional(),
      conditions: ConditionSet.optional(),
      actions: ActionList.min(1).optional(),
    })
    .refine((body) => Object.keys(body).length > 0, { message: 'Change at least one field' }),
  'Changes an automation.',
);

/** `PUT /automations/reorder`: every automation of the workspace, in display order. */
export const ReorderAutomationsRequest = named(
  'ReorderAutomationsRequest',
  z.strictObject({
    automation_ids: z
      .array(Uuid)
      .min(1)
      .max(500)
      .describe('Every automation ID once; positions become 0, 1, 2 and so on'),
  }),
  'The new order of all automations.',
);

/** `POST /automations/preview`: the conditions to try, nothing stored (RUL-05). */
export const PreviewAutomationRequest = named(
  'PreviewAutomationRequest',
  z.strictObject({ conditions: ConditionSet }),
  'Conditions to try out before saving an automation.',
);

/** How many tickets the conditions match, and the first 20 of them (RUL-05). */
export const AutomationPreview = named(
  'AutomationPreview',
  z.object({
    count: z.number().int().min(0),
    tickets: z.array(Ticket).max(20),
  }),
  'The number of matching tickets and the first 20.',
);

/** One automation. */
export const AutomationResponse = named(
  'AutomationResponse',
  z.object({ automation: Automation }),
  'One automation.',
);

/** One preview. */
export const AutomationPreviewResponse = named(
  'AutomationPreviewResponse',
  z.object({ preview: AutomationPreview }),
  'The preview of an automation.',
);

/** A page of automations. */
export const AutomationListResponse = named(
  'AutomationListResponse',
  listResponse('automations', Automation),
  'A page of automations.',
);

export const listAutomations = defineOperation({
  operationId: 'listAutomations',
  method: 'GET',
  path: '/automations',
  tag: 'Automations',
  summary: 'List automations',
  access: { kind: 'session', capability: 'rules.manage' },
  query: listQuery(null),
  responses: { 200: { description: 'A page of automations', schema: AutomationListResponse } },
});

export const createAutomation = defineOperation({
  operationId: 'createAutomation',
  method: 'POST',
  path: '/automations',
  tag: 'Automations',
  summary: 'Create an automation',
  description:
    'Needs a time condition and an action that cancels a condition it tests, otherwise 422 ' +
    '(RUL-04b).',
  access: { kind: 'session', capability: 'rules.manage' },
  headers: unsafeHeaders,
  body: CreateAutomationRequest,
  responses: { 201: { description: 'The new automation', schema: AutomationResponse } },
  errors: [409, 422],
});

export const updateAutomation = defineOperation({
  operationId: 'updateAutomation',
  method: 'PATCH',
  path: '/automations/{id}',
  tag: 'Automations',
  summary: 'Update an automation',
  description: 'Same save-time checks as create (RUL-04b).',
  access: { kind: 'session', capability: 'rules.manage' },
  params: automationParams,
  headers: unsafeHeaders,
  body: UpdateAutomationRequest,
  responses: { 200: { description: 'The updated automation', schema: AutomationResponse } },
  errors: [409, 422],
});

export const deleteAutomation = defineOperation({
  operationId: 'deleteAutomation',
  method: 'DELETE',
  path: '/automations/{id}',
  tag: 'Automations',
  summary: 'Delete an automation',
  access: { kind: 'session', capability: 'rules.manage' },
  params: automationParams,
  headers: unsafeHeaders,
  responses: { 204: { description: 'The automation is deleted' } },
});

export const reorderAutomations = defineOperation({
  operationId: 'reorderAutomations',
  method: 'PUT',
  path: '/automations/reorder',
  tag: 'Automations',
  summary: 'Set the order of automations',
  description:
    'The list must name every automation of the workspace exactly once, otherwise 422. Move up ' +
    'and Move down send the same request as dragging (A11Y-06).',
  access: { kind: 'session', capability: 'rules.manage' },
  headers: unsafeHeaders,
  body: ReorderAutomationsRequest,
  responses: { 204: { description: 'The new order is saved' } },
  errors: [409, 422],
});

export const previewAutomation = defineOperation({
  operationId: 'previewAutomation',
  method: 'POST',
  path: '/automations/preview',
  tag: 'Automations',
  summary: 'Preview the tickets an automation would match',
  description:
    'Counts the matching tickets of this workspace and returns the first 20. Changes nothing ' +
    'and writes no fire record (RUL-05).',
  access: { kind: 'session', capability: 'rules.manage' },
  headers: unsafeHeaders,
  body: PreviewAutomationRequest,
  responses: { 200: { description: 'The preview', schema: AutomationPreviewResponse } },
  errors: [422],
});

/** Every Automations operation, in the order of PRD section 15. */
export const automationOperations = [
  listAutomations,
  createAutomation,
  updateAutomation,
  deleteAutomation,
  reorderAutomations,
  previewAutomation,
] as const;
