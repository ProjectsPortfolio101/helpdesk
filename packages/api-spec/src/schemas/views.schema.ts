// Views: saved ticket lists (PRD section 15, RUL-01, RUL-05). ARCH-02a, ADR 0008.
// Fields follow `view` (PRD section 14). A view returns only tickets inside the caller's scope
// (IAM-06) and at most 10,000 tickets (RUL-01). Personal views need `view.manage_personal`;
// sharing one with everyone or a group also needs `view.manage_shared`, checked by the use case.
import { z } from 'zod';
import { ConditionSet } from './rule-conditions.schema.ts';
import { listResponse, listQuery, Timestamp, unsafeHeaders, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';
import { Ticket, TicketListResponse } from './tickets.schema.ts';

/** A view in a path. */
export const viewParams = z.object({ id: Uuid });

/** Who sees the view: everyone, the listed groups (with `visibility_group_ids`) or one user (`visibility_user_id`). */
export const ViewVisibility = z.enum(['all', 'groups', 'user']);

/** Ticket columns a view shows: snake_case field names, at most 10 (RUL-01). */
const ViewColumns = z
  .array(
    z
      .string()
      .min(1)
      .max(100)
      .regex(/^[a-z][a-z0-9_]*(:[a-z0-9_-]+)?$/),
  )
  .max(10)
  .describe('Columns to show, at most 10');

/** How a view is ordered. Both parts are optional: an empty sort uses the default order. */
export const ViewSort = named(
  'ViewSort',
  z.strictObject({
    field: z
      .string()
      .min(1)
      .max(100)
      .regex(/^[a-z][a-z0-9_]*(:[a-z0-9_-]+)?$/)
      .optional(),
    direction: z.enum(['asc', 'desc']).optional(),
  }),
  'The sort order of a view.',
);

/** A view as the API returns it. */
export const View = named(
  'View',
  z.object({
    id: Uuid,
    title: z.string(),
    active: z.boolean(),
    position: z.number().int().min(0),
    visibility: ViewVisibility,
    visibility_group_ids: z.array(Uuid),
    visibility_user_id: Uuid.nullable(),
    conditions: ConditionSet,
    columns: z.array(z.string()),
    sort: ViewSort,
    created_at: Timestamp,
    updated_at: Timestamp,
  }),
  'A saved ticket list.',
);

/** The fields a view is built from; shared by create, update and preview. */
const viewDefinitionShape = {
  conditions: ConditionSet,
  columns: ViewColumns.optional(),
  sort: ViewSort.optional(),
};

/** `POST /views`. `visibility` defaults to the caller's own personal view. */
export const CreateViewRequest = named(
  'CreateViewRequest',
  z.strictObject({
    title: z.string().trim().min(1).max(200),
    active: z.boolean().optional(),
    position: z.number().int().min(0).max(10_000).optional(),
    visibility: ViewVisibility.optional(),
    visibility_group_ids: z.array(Uuid).max(100).optional(),
    ...viewDefinitionShape,
  }),
  'Creates a view.',
);

/** `PATCH /views/{id}`. */
export const UpdateViewRequest = named(
  'UpdateViewRequest',
  z
    .strictObject({
      title: z.string().trim().min(1).max(200).optional(),
      active: z.boolean().optional(),
      position: z.number().int().min(0).max(10_000).optional(),
      visibility: ViewVisibility.optional(),
      visibility_group_ids: z.array(Uuid).max(100).optional(),
      conditions: ConditionSet.optional(),
      columns: ViewColumns.optional(),
      sort: ViewSort.optional(),
    })
    .refine((body) => Object.keys(body).length > 0, { message: 'Change at least one field' }),
  'Changes a view.',
);

/** `POST /views/preview`: the same conditions as a saved view, nothing stored (RUL-05). */
export const PreviewViewRequest = named(
  'PreviewViewRequest',
  z.strictObject(viewDefinitionShape),
  'Conditions to try out before saving a view.',
);

/** One view. */
export const ViewResponse = named('ViewResponse', z.object({ view: View }), 'One view.');

/** A page of views. */
export const ViewListResponse = named(
  'ViewListResponse',
  listResponse('views', View),
  'A page of views the caller may see.',
);

/** How many tickets a view matches, up to the 10,000 cap. */
export const ViewCount = named(
  'ViewCount',
  z.object({
    count: z.number().int().min(0).max(10_000),
    capped: z.boolean().describe('True when more tickets match than the 10,000 cap'),
  }),
  'The number of tickets a view matches.',
);

/** One count. */
export const ViewCountResponse = named(
  'ViewCountResponse',
  z.object({ view_count: ViewCount }),
  'The ticket count of one view.',
);

/** The first tickets a set of conditions matches. */
export const PreviewViewResponse = named(
  'PreviewViewResponse',
  z.object({ tickets: z.array(Ticket).max(100), view_count: ViewCount }),
  'The first tickets that match, and how many match in all.',
);

const viewTicketSideloads = ['users', 'groups', 'organizations'] as const;

export const listViews = defineOperation({
  operationId: 'listViews',
  method: 'GET',
  path: '/views',
  tag: 'Views',
  summary: 'List views',
  description:
    'The views the caller may see: shared with everyone, with their groups, or their own.',
  access: { kind: 'session', capability: 'ticket.read' },
  query: listQuery(null),
  responses: { 200: { description: 'A page of views', schema: ViewListResponse } },
});

export const createView = defineOperation({
  operationId: 'createView',
  method: 'POST',
  path: '/views',
  tag: 'Views',
  summary: 'Create a view',
  description:
    'Sharing with everyone or a group also needs view.manage_shared: an agent gets 403 (RUL-01). ' +
    'More than 10 columns is a 400.',
  access: { kind: 'session', capability: 'view.manage_personal' },
  headers: unsafeHeaders,
  body: CreateViewRequest,
  responses: { 201: { description: 'The new view', schema: ViewResponse } },
  errors: [409, 422],
});

export const getView = defineOperation({
  operationId: 'getView',
  method: 'GET',
  path: '/views/{id}',
  tag: 'Views',
  summary: 'Get a view',
  access: { kind: 'session', capability: 'ticket.read' },
  params: viewParams,
  responses: { 200: { description: 'The view', schema: ViewResponse } },
});

export const updateView = defineOperation({
  operationId: 'updateView',
  method: 'PATCH',
  path: '/views/{id}',
  tag: 'Views',
  summary: 'Update a view',
  description: 'Changing a shared view needs view.manage_shared, checked by the use case.',
  access: { kind: 'session', capability: 'view.manage_personal' },
  params: viewParams,
  headers: unsafeHeaders,
  body: UpdateViewRequest,
  responses: { 200: { description: 'The updated view', schema: ViewResponse } },
  errors: [409, 422],
});

export const deleteView = defineOperation({
  operationId: 'deleteView',
  method: 'DELETE',
  path: '/views/{id}',
  tag: 'Views',
  summary: 'Delete a view',
  description: 'Deleting a shared view needs view.manage_shared, checked by the use case.',
  access: { kind: 'session', capability: 'view.manage_personal' },
  params: viewParams,
  headers: unsafeHeaders,
  responses: { 204: { description: 'The view is deleted' } },
});

export const listViewTickets = defineOperation({
  operationId: 'listViewTickets',
  method: 'GET',
  path: '/views/{id}/tickets',
  tag: 'Views',
  summary: 'List the tickets of a view',
  description: 'Only tickets in your ticket scope (IAM-06), at most 10,000 in all.',
  access: { kind: 'session', capability: 'ticket.read' },
  params: viewParams,
  query: listQuery(viewTicketSideloads),
  responses: { 200: { description: 'A page of tickets', schema: TicketListResponse } },
});

export const countViewTickets = defineOperation({
  operationId: 'countViewTickets',
  method: 'GET',
  path: '/views/{id}/count',
  tag: 'Views',
  summary: 'Count the tickets of a view',
  description: 'Counts only tickets in the caller scope (IAM-06).',
  access: { kind: 'session', capability: 'ticket.read' },
  params: viewParams,
  responses: { 200: { description: 'The count', schema: ViewCountResponse } },
});

export const previewView = defineOperation({
  operationId: 'previewView',
  method: 'POST',
  path: '/views/preview',
  tag: 'Views',
  summary: 'Preview a view before saving',
  description: 'Runs the conditions as the caller and stores nothing (RUL-05).',
  access: { kind: 'session', capability: 'view.manage_personal' },
  headers: unsafeHeaders,
  body: PreviewViewRequest,
  responses: { 200: { description: 'The first matches', schema: PreviewViewResponse } },
  errors: [422],
});

/** Every Views operation, in the order of PRD section 15. */
export const viewOperations = [
  listViews,
  createView,
  getView,
  updateView,
  deleteView,
  listViewTickets,
  countViewTickets,
  previewView,
] as const;
