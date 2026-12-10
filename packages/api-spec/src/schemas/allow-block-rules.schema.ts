// Allow and block rules for senders: a domain or one address (PRD section 15, EML-05, TEN-05).
// ARCH-02a, ADR 0008. Fields follow `allow_block_rule` (PRD section 14, "supporting configuration
// tables"; columns inferred from EML-05). A block always beats an allow (TEN-05). Changing the
// lists is a workspace setting (`tenant.settings`, admins and the owner); every change is audited
// (EML-05). A rule has no update: remove it and add the new one.
import { z } from 'zod';
import { listQuery, listResponse, Timestamp, unsafeHeaders, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';

/** A rule in a path. */
export const allowBlockRuleParams = z.object({ id: Uuid });

/** Whether the pattern lets mail in or keeps it out. */
export const AllowBlockKind = z.enum(['allow', 'block']);

/** A domain such as `acme.com` or one full address such as `bad@acme.com`, lower case. */
const SenderPattern = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(254)
  .regex(/^([a-z0-9._%+-]+@)?[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/)
  .describe('A domain or an email address');

/** One allow or block entry. */
export const AllowBlockRule = named(
  'AllowBlockRule',
  z.object({
    id: Uuid,
    kind: AllowBlockKind,
    pattern: z.string(),
    created_at: Timestamp,
  }),
  'An allowed or blocked sender domain or address.',
);

/** `POST /allow_block_rules`. A duplicate is a 409 "Already on the list". */
export const CreateAllowBlockRuleRequest = named(
  'CreateAllowBlockRuleRequest',
  z.strictObject({ kind: AllowBlockKind, pattern: SenderPattern }),
  'Adds a domain or address to the allow or block list.',
);

/** One rule. */
export const AllowBlockRuleResponse = named(
  'AllowBlockRuleResponse',
  z.object({ allow_block_rule: AllowBlockRule }),
  'One allow or block rule.',
);

/** A page of rules. */
export const AllowBlockRuleListResponse = named(
  'AllowBlockRuleListResponse',
  listResponse('allow_block_rules', AllowBlockRule),
  'A page of allow and block rules.',
);

export const listAllowBlockRules = defineOperation({
  operationId: 'listAllowBlockRules',
  method: 'GET',
  path: '/allow_block_rules',
  tag: 'Allow and block rules',
  summary: 'List allow and block rules',
  access: { kind: 'session', capability: 'tenant.settings' },
  query: listQuery(null, { kind: AllowBlockKind.optional() }),
  responses: { 200: { description: 'A page of rules', schema: AllowBlockRuleListResponse } },
});

export const createAllowBlockRule = defineOperation({
  operationId: 'createAllowBlockRule',
  method: 'POST',
  path: '/allow_block_rules',
  tag: 'Allow and block rules',
  summary: 'Add an allow or block rule',
  description:
    'A value that is neither a domain nor an address is a 400 "Enter a domain or an email ' +
    'address". The same pattern twice on one list is a 409 "Already on the list" (EML-05).',
  access: { kind: 'session', capability: 'tenant.settings' },
  headers: unsafeHeaders,
  body: CreateAllowBlockRuleRequest,
  responses: { 201: { description: 'The new rule', schema: AllowBlockRuleResponse } },
  errors: [409, 422],
});

export const deleteAllowBlockRule = defineOperation({
  operationId: 'deleteAllowBlockRule',
  method: 'DELETE',
  path: '/allow_block_rules/{id}',
  tag: 'Allow and block rules',
  summary: 'Remove an allow or block rule',
  access: { kind: 'session', capability: 'tenant.settings' },
  params: allowBlockRuleParams,
  headers: unsafeHeaders,
  responses: { 204: { description: 'The rule is removed' } },
});

/** Every Allow and block rules operation. */
export const allowBlockRuleOperations = [
  listAllowBlockRules,
  createAllowBlockRule,
  deleteAllowBlockRule,
] as const;
