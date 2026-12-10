// Identities: Google and Apple sign-in linked to my account (PRD section 15, IAM-03).
// ARCH-02a, ADR 0008. Fields follow `identity_link` (PRD section 14). Only the signed-in person's
// own links are reachable (`/users/me/...`), so another user's identities are never addressable.
import { z } from 'zod';
import { listQuery, listResponse, Timestamp, unsafeHeaders, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';

/** Providers an end user may link (IAM-03a Google, IAM-03b Apple). */
export const IdentityProvider = z.enum(['google', 'apple']);

/** A linked sign-in method. The provider's subject ID is never returned. */
export const Identity = named(
  'Identity',
  z.object({
    id: Uuid,
    provider: IdentityProvider,
    provider_email: z.string().nullable().describe('May be an Apple private relay address'),
    linked_at: Timestamp,
  }),
  'A Google or Apple account linked to the signed-in user.',
);

/** `POST /users/me/identities/{provider}/link`: the password is re-checked before linking starts. */
export const LinkIdentityRequest = named(
  'LinkIdentityRequest',
  z.strictObject({ password: z.string().min(1).max(128) }),
  'Confirms the password before linking a provider.',
);

/** Where to send the browser to approve the link at the provider (OIDC with PKCE). */
export const LinkIdentityResponse = named(
  'LinkIdentityResponse',
  z.object({
    authorization_url: z.string().max(4096).describe('Redirect the browser here to approve'),
  }),
  'The provider URL that starts linking.',
);

/** A page of linked identities. */
export const IdentityListResponse = named(
  'IdentityListResponse',
  listResponse('identities', Identity),
  'A page of linked identities.',
);

export const listIdentities = defineOperation({
  operationId: 'listIdentities',
  method: 'GET',
  path: '/users/me/identities',
  tag: 'Identities',
  summary: 'List my linked sign-in providers',
  access: { kind: 'session', capability: 'identity.link', audience: 'all' },
  query: listQuery(null),
  responses: { 200: { description: 'A page of identities', schema: IdentityListResponse } },
});

export const linkIdentity = defineOperation({
  operationId: 'linkIdentity',
  method: 'POST',
  path: '/users/me/identities/{provider}/link',
  tag: 'Identities',
  summary: 'Start linking a provider',
  description:
    'Customers only: agents get 403 (IAM-03a). A wrong password is 422. The link completes at the ' +
    'provider callback; an identity already linked to another account is refused with 409.',
  access: { kind: 'session', capability: 'identity.link', audience: 'all' },
  params: z.object({ provider: IdentityProvider }),
  headers: unsafeHeaders,
  body: LinkIdentityRequest,
  responses: { 200: { description: 'Where to approve the link', schema: LinkIdentityResponse } },
  errors: [409, 422],
});

export const unlinkIdentity = defineOperation({
  operationId: 'unlinkIdentity',
  method: 'DELETE',
  path: '/users/me/identities/{id}',
  tag: 'Identities',
  summary: 'Unlink a provider',
  description: 'Refused with 409 when it is the only way to sign in and there is no password.',
  access: { kind: 'session', capability: 'identity.link', audience: 'all' },
  params: z.object({ id: Uuid }),
  headers: unsafeHeaders,
  responses: { 204: { description: 'The provider is unlinked' } },
  errors: [409],
});

/** Every Identities operation. */
export const identityOperations = [listIdentities, linkIdentity, unlinkIdentity] as const;
