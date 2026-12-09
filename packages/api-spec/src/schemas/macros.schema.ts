// Macros: one-click replies and field changes for agents (PRD section 15, RUL-02, RUL-06).
// ARCH-02a, ADR 0008. Fields follow `macro` (PRD section 14). Applying a macro only previews it;
// the agent's next ticket update saves the changes with source `macro:<id>` (RUL-02). A macro is
// visible to everyone, to some groups or to one agent; sharing one with others needs
// `macro.manage_shared`, which the use case checks (an agent gets 403, RUL-02).
import { z } from 'zod';
import { listQuery, listResponse, Timestamp, unsafeHeaders, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';
import { ActionList } from './rule-actions.schema.ts';
import { TicketChange } from './ticket-events.schema.ts';
import { TicketRef } from './tickets.schema.ts';
import { ViewVisibility } from './views.schema.ts';

/** A macro in a path. */
export const macroParams = z.object({ id: Uuid });

/** Path of the apply operation: a ticket (UUID or number) and a macro. */
export const applyMacroParams = z.object({ id: TicketRef, macro_id: Uuid });

/** A macro as the API returns it. */
export const Macro = named(
  'Macro',
  z.object({
    id: Uuid,
    title: z.string(),
    active: z.boolean(),
    position: z.number().int().min(0),
    visibility: ViewVisibility,
    visibility_group_ids: z.array(Uuid),
    visibility_user_id: Uuid.nullable(),
    actions: ActionList,
    created_at: Timestamp,
    updated_at: Timestamp,
  }),
  'A saved set of actions an agent applies to a ticket.',
);

/** `POST /macros`. `visibility` defaults to the caller's own personal macro. */
export const CreateMacroRequest = named(
  'CreateMacroRequest',
  z.strictObject({
    title: z.string().trim().min(1).max(200),
    active: z.boolean().optional(),
    position: z.number().int().min(0).max(10_000).optional(),
    visibility: ViewVisibility.optional(),
    visibility_group_ids: z.array(Uuid).max(100).optional(),
    actions: ActionList,
  }),
  'Creates a macro.',
);

/** `PATCH /macros/{id}`. */
export const UpdateMacroRequest = named(
  'UpdateMacroRequest',
  z
    .strictObject({
      title: z.string().trim().min(1).max(200).optional(),
      active: z.boolean().optional(),
      position: z.number().int().min(0).max(10_000).optional(),
      visibility: ViewVisibility.optional(),
      visibility_group_ids: z.array(Uuid).max(100).optional(),
      actions: ActionList.optional(),
    })
    .refine((body) => Object.keys(body).length > 0, { message: 'Change at least one field' }),
  'Changes a macro.',
);

/** One macro. */
export const MacroResponse = named('MacroResponse', z.object({ macro: Macro }), 'One macro.');

/** A page of macros. */
export const MacroListResponse = named(
  'MacroListResponse',
  listResponse('macros', Macro),
  'A page of macros the caller may see.',
);

/** The reply a macro would add, already rendered with the ticket's placeholders (RUL-06). */
export const MacroPreviewComment = named(
  'MacroPreviewComment',
  z.object({ body_md: z.string(), public: z.boolean() }),
  'The reply a macro would add.',
);

/** What applying a macro would do to a ticket. Nothing is saved (RUL-02). */
export const MacroPreview = named(
  'MacroPreview',
  z.object({
    changes: z.array(TicketChange),
    comment: MacroPreviewComment.nullable(),
  }),
  'The field changes and reply of a macro applied to a ticket, not saved.',
);

/** One preview. */
export const MacroPreviewResponse = named(
  'MacroPreviewResponse',
  z.object({ preview: MacroPreview }),
  'The preview of one macro on one ticket.',
);

export const listMacros = defineOperation({
  operationId: 'listMacros',
  method: 'GET',
  path: '/macros',
  tag: 'Macros',
  summary: 'List macros',
  description:
    'The macros the caller may use: shared with everyone, with their groups, or their own. ' +
    "Another agent's personal macro is never listed (RUL-02).",
  access: { kind: 'session', capability: 'macro.use' },
  query: listQuery(null),
  responses: { 200: { description: 'A page of macros', schema: MacroListResponse } },
});

export const createMacro = defineOperation({
  operationId: 'createMacro',
  method: 'POST',
  path: '/macros',
  tag: 'Macros',
  summary: 'Create a macro',
  description: 'Sharing with everyone or a group also needs macro.manage_shared (RUL-02).',
  access: { kind: 'session', capability: 'macro.manage_personal' },
  headers: unsafeHeaders,
  body: CreateMacroRequest,
  responses: { 201: { description: 'The new macro', schema: MacroResponse } },
  errors: [409, 422],
});

export const updateMacro = defineOperation({
  operationId: 'updateMacro',
  method: 'PATCH',
  path: '/macros/{id}',
  tag: 'Macros',
  summary: 'Update a macro',
  description: 'Changing a shared macro needs macro.manage_shared, checked by the use case.',
  access: { kind: 'session', capability: 'macro.manage_personal' },
  params: macroParams,
  headers: unsafeHeaders,
  body: UpdateMacroRequest,
  responses: { 200: { description: 'The updated macro', schema: MacroResponse } },
  errors: [409, 422],
});

export const deleteMacro = defineOperation({
  operationId: 'deleteMacro',
  method: 'DELETE',
  path: '/macros/{id}',
  tag: 'Macros',
  summary: 'Delete a macro',
  description: 'Deleting a shared macro needs macro.manage_shared, checked by the use case.',
  access: { kind: 'session', capability: 'macro.manage_personal' },
  params: macroParams,
  headers: unsafeHeaders,
  responses: { 204: { description: 'The macro is deleted' } },
});

export const applyMacro = defineOperation({
  operationId: 'applyMacro',
  method: 'GET',
  path: '/tickets/{id}/macros/{macro_id}/apply',
  tag: 'Macros',
  summary: 'Preview a macro on a ticket',
  description:
    'Returns the preview and saves nothing (RUL-02). The agent then sends a normal ticket ' +
    'update, which records the source macro:<id>.',
  access: { kind: 'session', capability: 'macro.use' },
  params: applyMacroParams,
  responses: { 200: { description: 'The preview', schema: MacroPreviewResponse } },
});

/** Every Macros operation, in the order of PRD section 15. */
export const macroOperations = [
  listMacros,
  createMacro,
  updateMacro,
  deleteMacro,
  applyMacro,
] as const;
