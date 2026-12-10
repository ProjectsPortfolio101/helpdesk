// Ticket fields: custom field definitions (PRD section 15, ADM-03, ADM-04). ARCH-02a, ADR 0008.
// Fields follow `ticket_field` (PRD section 14). Values live on tickets (`custom_fields` in
// tickets.schema.ts); this file defines the fields themselves. DELETE archives, never removes, so
// values stay on tickets and in search and exports (ADM-03b).
import { z } from 'zod';
import { listQuery, listResponse, Timestamp, unsafeHeaders, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';

/** The eight field types of ADM-03a, in the wire spelling used by every other enum. */
export const TicketFieldType = z.enum([
  'text',
  'dropdown',
  'multiselect',
  'checkbox',
  'integer',
  'decimal',
  'date',
  'regex',
]);

/** A field in a path. */
export const ticketFieldParams = z.object({ id: Uuid });

/** Name used in rules as `field:<key>`: lower-case snake_case, fixed once created. */
const FieldKey = z
  .string()
  .min(1)
  .max(60)
  .regex(/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/);

/**
 * A drop-down or multi-select option. `key` never changes, so renaming `label` keeps the values on
 * tickets and the rules that use the option working (ADM-03b "Drop-down option keys are stable").
 */
export const TicketFieldOption = named(
  'TicketFieldOption',
  z.strictObject({ key: FieldKey, label: z.string().trim().min(1).max(200) }),
  'One choice of a drop-down or multi-select field.',
);

/** Per-field settings (ADM-03a "Field settings"). All default to false or empty. */
export const TicketFieldFlags = named(
  'TicketFieldFlags',
  z.strictObject({
    end_user_title: z.string().trim().max(200).nullable().optional(),
    description: z.string().max(2000).nullable().optional(),
    end_user_description: z.string().max(2000).nullable().optional(),
    visible_to_end_users: z.boolean().optional(),
    editable_by_end_users: z.boolean().optional(),
    required_to_solve: z.boolean().optional(),
    required_on_submit: z.boolean().optional(),
    regex_pattern: z
      .string()
      .max(500)
      .nullable()
      .optional()
      .describe('The pattern a value must match; only for the regex type'),
  }),
  'Settings of a custom field.',
);

/** A custom field definition. */
export const TicketField = named(
  'TicketField',
  z.object({
    id: Uuid,
    key: z.string(),
    type: TicketFieldType,
    title: z.string().describe('The agent-facing title'),
    options: z.array(TicketFieldOption).describe('Only for dropdown and multiselect'),
    flags: TicketFieldFlags,
    position: z.number().int().min(0).describe('Order on the ticket form (ADM-04)'),
    archived_at: Timestamp.nullable().describe('Set while the field is archived'),
    created_at: Timestamp,
    updated_at: Timestamp,
  }),
  'A custom ticket field.',
);

/** `POST /ticket_fields`. */
export const CreateTicketFieldRequest = named(
  'CreateTicketFieldRequest',
  z.strictObject({
    key: FieldKey,
    type: TicketFieldType,
    title: z.string().trim().min(1).max(200),
    options: z.array(TicketFieldOption).max(200).optional(),
    flags: TicketFieldFlags.optional(),
    position: z.number().int().min(0).max(1000).optional(),
  }),
  'Creates a custom field.',
);

/** `PATCH /ticket_fields/{id}`. The key and type cannot change. */
export const UpdateTicketFieldRequest = named(
  'UpdateTicketFieldRequest',
  z
    .strictObject({
      title: z.string().trim().min(1).max(200).optional(),
      options: z.array(TicketFieldOption).max(200).optional(),
      flags: TicketFieldFlags.optional(),
      position: z.number().int().min(0).max(1000).optional(),
    })
    .refine((body) => Object.keys(body).length > 0, { message: 'Change at least one field' }),
  'Changes a custom field.',
);

/** One field. */
export const TicketFieldResponse = named(
  'TicketFieldResponse',
  z.object({ ticket_field: TicketField }),
  'One custom field.',
);

/** A page of fields. */
export const TicketFieldListResponse = named(
  'TicketFieldListResponse',
  listResponse('ticket_fields', TicketField),
  'A page of custom fields.',
);

export const listTicketFields = defineOperation({
  operationId: 'listTicketFields',
  method: 'GET',
  path: '/ticket_fields',
  tag: 'Ticket fields',
  summary: 'List custom fields',
  description: 'In form order. Archived fields are left out unless `include_archived` is true.',
  access: { kind: 'session', capability: 'ticket.read' },
  query: listQuery(null, {
    include_archived: z.enum(['true', 'false']).optional().describe('Also return archived fields'),
  }),
  responses: { 200: { description: 'A page of fields', schema: TicketFieldListResponse } },
});

export const createTicketField = defineOperation({
  operationId: 'createTicketField',
  method: 'POST',
  path: '/ticket_fields',
  tag: 'Ticket fields',
  summary: 'Create a custom field',
  access: { kind: 'session', capability: 'rules.manage' },
  headers: unsafeHeaders,
  body: CreateTicketFieldRequest,
  responses: { 201: { description: 'The new field', schema: TicketFieldResponse } },
  errors: [409, 422],
});

export const updateTicketField = defineOperation({
  operationId: 'updateTicketField',
  method: 'PATCH',
  path: '/ticket_fields/{id}',
  tag: 'Ticket fields',
  summary: 'Update a custom field',
  description: 'Renaming an option label keeps its key, so existing values and rules still match.',
  access: { kind: 'session', capability: 'rules.manage' },
  params: ticketFieldParams,
  headers: unsafeHeaders,
  body: UpdateTicketFieldRequest,
  responses: { 200: { description: 'The updated field', schema: TicketFieldResponse } },
  errors: [409, 422],
});

export const archiveTicketField = defineOperation({
  operationId: 'archiveTicketField',
  method: 'DELETE',
  path: '/ticket_fields/{id}',
  tag: 'Ticket fields',
  summary: 'Archive a custom field',
  description:
    'Archives, never deletes: values stay on tickets, in search and in exports (ADM-03b).',
  access: { kind: 'session', capability: 'rules.manage' },
  params: ticketFieldParams,
  headers: unsafeHeaders,
  responses: { 204: { description: 'The field is archived' } },
});

export const restoreTicketField = defineOperation({
  operationId: 'restoreTicketField',
  method: 'POST',
  path: '/ticket_fields/{id}/restore',
  tag: 'Ticket fields',
  summary: 'Restore an archived custom field',
  access: { kind: 'session', capability: 'rules.manage' },
  params: ticketFieldParams,
  headers: unsafeHeaders,
  responses: { 200: { description: 'The restored field', schema: TicketFieldResponse } },
  errors: [409],
});

/** Every Ticket fields operation. */
export const ticketFieldOperations = [
  listTicketFields,
  createTicketField,
  updateTicketField,
  archiveTicketField,
  restoreTicketField,
] as const;
