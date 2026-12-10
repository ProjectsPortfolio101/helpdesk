// Workspace settings: the one `tenant` record of the caller's workspace (PRD section 15, TEN-05,
// KB-04, PRV-03, AI-01). ARCH-02a, ADR 0008. Fields follow `tenant` (PRD section 14) minus what
// must never leave the server (`widget_secret_hash`). A singleton: no ID in the path, the
// workspace comes from the host. Both operations need `tenant.settings`; changing
// `retention_months` is owner-only and an admin gets 403 for that field, which the use case checks
// (PRD section 17 note). `subdomain` and `region` are read-only here. Every change is audited
// (`tenant_settings`).
import { z } from 'zod';
import { Locale } from './help-center.schema.ts';
import { Timestamp, unsafeHeaders, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';

/** Who may open a ticket (TEN-05). */
export const AccessMode = z.enum(['open', 'restricted', 'closed']);

/** The workspace settings. */
export const Tenant = named(
  'Tenant',
  z.object({
    id: Uuid,
    subdomain: z.string(),
    name: z.string(),
    timezone: z.string().describe('An IANA timezone name, for example Europe/London'),
    default_locale: Locale,
    locales: z.array(Locale).describe('Languages enabled for the help centre (KB-04)'),
    access_mode: AccessMode,
    region: z.literal('eu'),
    ai_enabled: z.boolean(),
    ai_token_budget: z.number().int().min(0).describe('Tokens per month for AI features (AI-01)'),
    retention_months: z.number().int().min(1).describe('How long tickets are kept (PRV-03)'),
    updated_at: Timestamp,
  }),
  'The settings of the workspace.',
);

/** One workspace. */
export const TenantResponse = named(
  'TenantResponse',
  z.object({ tenant: Tenant }),
  'The workspace settings.',
);

/**
 * `PATCH /tenant`. `locales` must include `default_locale`; a locale the product does not support
 * is a 422 "Choose a supported language" (KB-04). `retention_months` is for the owner only.
 */
export const UpdateTenantRequest = named(
  'UpdateTenantRequest',
  z
    .strictObject({
      name: z.string().trim().min(1).max(200).optional(),
      timezone: z.string().min(1).max(64).optional(),
      default_locale: Locale.optional(),
      locales: z.array(Locale).min(1).max(30).optional(),
      access_mode: AccessMode.optional(),
      ai_enabled: z.boolean().optional(),
      ai_token_budget: z.number().int().min(0).max(1_000_000_000).optional(),
      retention_months: z.number().int().min(1).max(120).optional(),
    })
    .refine((body) => Object.keys(body).length > 0, { message: 'Change at least one field' }),
  'Changes workspace settings.',
);

export const getTenant = defineOperation({
  operationId: 'getTenant',
  method: 'GET',
  path: '/tenant',
  tag: 'Workspace settings',
  summary: 'Get the workspace settings',
  access: { kind: 'session', capability: 'tenant.settings' },
  responses: { 200: { description: 'The settings', schema: TenantResponse } },
});

export const updateTenant = defineOperation({
  operationId: 'updateTenant',
  method: 'PATCH',
  path: '/tenant',
  tag: 'Workspace settings',
  summary: 'Change the workspace settings',
  description:
    'Only the owner may change retention_months; an admin who sends it gets 403 and nothing ' +
    'changes. Known customers keep access when the access mode tightens (TEN-05).',
  access: { kind: 'session', capability: 'tenant.settings' },
  headers: unsafeHeaders,
  body: UpdateTenantRequest,
  responses: { 200: { description: 'The saved settings', schema: TenantResponse } },
  errors: [409, 422],
});

/** Every Workspace settings operation. */
export const tenantOperations = [getTenant, updateTenant] as const;
