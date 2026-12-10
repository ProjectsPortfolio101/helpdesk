// Organisations: customer companies and their email domains (PRD section 15, ADM-02, WS-08).
// ARCH-02a, ADR 0008. Fields follow `organization` and `organization_domain` (PRD section 14).
// Every operation names `org.manage`; what an agent may change (notes only) is decided by the use
// case, because the matrix gives agents "Read; edit notes" under that one capability.
import { z } from 'zod';
import { listQuery, listResponse, Timestamp, unsafeHeaders, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';
import { Tag } from './tickets.schema.ts';

/** An organisation in a path. */
export const organizationParams = z.object({ id: Uuid });

/** An email domain that maps new customers to an organisation: lower case, no `@`. */
export const OrganizationDomain = z
  .string()
  .min(3)
  .max(253)
  .regex(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/)
  .describe('Lower case domain such as acme.com; unique within the workspace');

/** An organisation as the API returns it. */
export const Organization = named(
  'Organization',
  z.object({
    id: Uuid,
    name: z.string(),
    tier: z.string().nullable().describe('Seeded with Standard, Premium and Enterprise'),
    tags: z.array(z.string()),
    notes: z.string().nullable(),
    domains: z.array(z.string()),
    created_at: Timestamp,
    updated_at: Timestamp,
  }),
  'A customer company.',
);

/** `POST /organizations`. */
export const CreateOrganizationRequest = named(
  'CreateOrganizationRequest',
  z.strictObject({
    name: z.string().trim().min(1).max(200),
    tier: z.string().trim().min(1).max(80).optional(),
    tags: z.array(Tag).max(50).optional(),
    notes: z.string().max(10_000).optional(),
    domains: z.array(OrganizationDomain).max(50).optional(),
  }),
  'Creates an organisation.',
);

/**
 * `PATCH /organizations/{id}`. `domains`, when sent, replaces the whole list. Agents may send
 * `notes` only (ADM-02); any other field from an agent is 403.
 */
export const UpdateOrganizationRequest = named(
  'UpdateOrganizationRequest',
  z
    .strictObject({
      name: z.string().trim().min(1).max(200).optional(),
      tier: z.string().trim().min(1).max(80).nullable().optional(),
      tags: z.array(Tag).max(50).optional(),
      notes: z.string().max(10_000).nullable().optional(),
      domains: z.array(OrganizationDomain).max(50).optional(),
    })
    .refine((body) => Object.keys(body).length > 0, { message: 'Change at least one field' }),
  'Changes an organisation.',
);

/** One organisation. */
export const OrganizationResponse = named(
  'OrganizationResponse',
  z.object({ organization: Organization }),
  'One organisation.',
);

/** A page of organisations. */
export const OrganizationListResponse = named(
  'OrganizationListResponse',
  listResponse('organizations', Organization),
  'A page of organisations.',
);

export const listOrganizations = defineOperation({
  operationId: 'listOrganizations',
  method: 'GET',
  path: '/organizations',
  tag: 'Organizations',
  summary: 'List organisations',
  access: { kind: 'session', capability: 'org.manage' },
  query: listQuery(null, {
    query: z.string().max(500).optional().describe('Name or domain words'),
  }),
  responses: { 200: { description: 'A page of organisations', schema: OrganizationListResponse } },
});

export const createOrganization = defineOperation({
  operationId: 'createOrganization',
  method: 'POST',
  path: '/organizations',
  tag: 'Organizations',
  summary: 'Create an organisation',
  description:
    'A domain already mapped to another organisation, or a free email domain such as gmail.com, ' +
    'is refused with 422 (ADM-02).',
  access: { kind: 'session', capability: 'org.manage' },
  headers: unsafeHeaders,
  body: CreateOrganizationRequest,
  responses: { 201: { description: 'The new organisation', schema: OrganizationResponse } },
  errors: [409, 422],
});

export const getOrganization = defineOperation({
  operationId: 'getOrganization',
  method: 'GET',
  path: '/organizations/{id}',
  tag: 'Organizations',
  summary: 'Get an organisation',
  access: { kind: 'session', capability: 'org.manage' },
  params: organizationParams,
  responses: { 200: { description: 'The organisation', schema: OrganizationResponse } },
});

export const updateOrganization = defineOperation({
  operationId: 'updateOrganization',
  method: 'PATCH',
  path: '/organizations/{id}',
  tag: 'Organizations',
  summary: 'Update an organisation',
  description:
    'Tickets already created keep the tier and tags they copied (ADM-02). Agents may change ' +
    '`notes` only; anything else is 403.',
  access: { kind: 'session', capability: 'org.manage' },
  params: organizationParams,
  headers: unsafeHeaders,
  body: UpdateOrganizationRequest,
  responses: { 200: { description: 'The updated organisation', schema: OrganizationResponse } },
  errors: [409, 422],
});

export const deleteOrganization = defineOperation({
  operationId: 'deleteOrganization',
  method: 'DELETE',
  path: '/organizations/{id}',
  tag: 'Organizations',
  summary: 'Delete an organisation',
  access: { kind: 'session', capability: 'org.manage' },
  params: organizationParams,
  headers: unsafeHeaders,
  responses: { 204: { description: 'The organisation is deleted' } },
  errors: [409],
});

/** Every Organizations operation. */
export const organizationOperations = [
  listOrganizations,
  createOrganization,
  getOrganization,
  updateOrganization,
  deleteOrganization,
] as const;
