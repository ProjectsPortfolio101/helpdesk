// Inbound email webhook: the email provider posts a received message here (PRD section 15,
// EML-01, INT-02). ARCH-02a, ADR 0008. Served on the apex domain, not a workspace host, because
// the provider has one address for everyone; the workspace is found from the recipient address.
// No session: the provider signature is the protection (named public list, `provider_signature`).
// The route verifies the signature on the raw body BEFORE parsing it, answers 401 and creates
// nothing when it is wrong (INT-02). A signed message that cannot be parsed is acknowledged and
// stored for an admin (suspended reason `unparseable`), so the provider does not retry forever.
import { z } from 'zod';
import { unsafeHeaders } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';

/** The provider in the path, for example `postmark`; the email adapter registry knows the names. */
export const inboundProviderParams = z.object({
  provider: z
    .string()
    .min(1)
    .max(32)
    .regex(/^[a-z][a-z0-9_]*$/)
    .describe('The email provider that signed the request'),
});

/**
 * The provider's own JSON, kept opaque on purpose: its shape belongs to the provider and to the
 * adapter's `parseInbound` (packages/email), not to this contract. Never logged (message bodies and
 * addresses are personal data, OBS-01).
 */
export const InboundEmailPayload = named(
  'InboundEmailPayload',
  z.record(z.string().max(200), z.unknown()),
  'The provider-specific JSON of one received email.',
);

export const receiveInboundEmail = defineOperation({
  operationId: 'receiveInboundEmail',
  method: 'POST',
  path: '/inbound/email/{provider}',
  base: 'apex',
  tag: 'Inbound',
  summary: 'Receive an email from the provider',
  description:
    'Provider-signed, not session-based. A wrong or missing signature is a 401 and nothing is ' +
    'created. Answers 202 once the message is stored for processing.',
  access: { kind: 'public' },
  params: inboundProviderParams,
  headers: unsafeHeaders,
  body: InboundEmailPayload,
  responses: { 202: { description: 'The email is accepted for processing' } },
  errors: [401],
});

/** Every Inbound operation. */
export const inboundOperations = [receiveInboundEmail] as const;
