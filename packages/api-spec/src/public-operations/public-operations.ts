// The named public list: every operation that needs no session, and what protects it instead.
// ARCH-02a, ADR 0008 section 5. Security-relevant: any change here needs security review
// (CLAUDE.md rule 5) and Mohsin's approval.
//
// This list is written by hand on purpose and is NOT derived from the operations. Making an
// operation public takes two edits in two places: `access: { kind: 'public' }` on the operation,
// and an entry here. The spec lint (`lintSpec`) fails any operation without a session requirement
// that is missing from this list, and any entry without a known protection. IAM-05 (#23) tests
// against this list: every operation NOT on it must answer 401 without a session.
//
// Entries allowed (story ARCH-02a, extended by Mohsin on 9 Dec 2026): sign-in, signup and password
// reset (rate limit); invite acceptance (invite token); help centre read, search and article
// feedback (rate limit); web form submit and its suggested answers (rate limit and spam checks);
// widget bootstrap and widget chat (visitor token); inbound email webhook (provider signature);
// /healthz and /readyz (return no data). Adding anything outside that list needs Mohsin first.

/** What protects a public operation in place of a session. */
export const PUBLIC_PROTECTIONS = [
  /** Per-IP and per-tenant rate limits in Valkey (SEC-08). */
  'rate_limit',
  /** Rate limits plus the web form's spam checks (WEB-01). */
  'rate_limit_and_spam_check',
  /** A one-time invitation token, stored hashed (IAM-07). */
  'invite_token',
  /** The widget's short-lived visitor JWT (CHT-01, PRD section 15). */
  'visitor_token',
  /** The email provider's webhook signature (EML-01, packages/email `verifyWebhook`). */
  'provider_signature',
  /** The response carries no tenant or personal data (health checks). */
  'returns_no_data',
] as const;

/** One kind of protection. */
export type PublicProtection = (typeof PUBLIC_PROTECTIONS)[number];

/** One entry on the named public list. `method` is upper case; `path` as in openapi.json. */
export interface PublicOperationEntry {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  operationId: string;
  protection: PublicProtection;
}

/** The named public list. Keep it sorted by path. */
export const publicOperations: readonly PublicOperationEntry[] = [
  {
    method: 'POST',
    path: '/auth/password_reset',
    operationId: 'requestPasswordReset',
    protection: 'rate_limit',
  },
  {
    method: 'POST',
    path: '/auth/password_reset/confirm',
    operationId: 'confirmPasswordReset',
    protection: 'rate_limit',
  },
  { method: 'POST', path: '/auth/sign_in', operationId: 'signIn', protection: 'rate_limit' },
  {
    method: 'POST',
    path: '/auth/sign_in/two_factor',
    operationId: 'verifySignInTwoFactor',
    protection: 'rate_limit',
  },
  { method: 'POST', path: '/auth/sign_up', operationId: 'signUp', protection: 'rate_limit' },
  {
    method: 'POST',
    path: '/chat/sessions',
    operationId: 'startChatSession',
    protection: 'visitor_token',
  },
  {
    method: 'GET',
    path: '/chat/sessions/{id}/messages',
    operationId: 'listChatMessages',
    protection: 'visitor_token',
  },
  {
    method: 'POST',
    path: '/chat/sessions/{id}/messages',
    operationId: 'sendChatMessage',
    protection: 'visitor_token',
  },
  { method: 'GET', path: '/healthz', operationId: 'getHealth', protection: 'returns_no_data' },
  {
    method: 'GET',
    path: '/help_center/articles',
    operationId: 'listHelpCenterArticles',
    protection: 'rate_limit',
  },
  {
    method: 'GET',
    path: '/help_center/articles/{id}',
    operationId: 'getHelpCenterArticle',
    protection: 'rate_limit',
  },
  {
    method: 'POST',
    path: '/help_center/articles/{id}/feedback',
    operationId: 'sendArticleFeedback',
    protection: 'rate_limit',
  },
  {
    method: 'GET',
    path: '/help_center/categories',
    operationId: 'listHelpCenterCategories',
    protection: 'rate_limit',
  },
  {
    method: 'GET',
    path: '/help_center/categories/{id}',
    operationId: 'getHelpCenterCategory',
    protection: 'rate_limit',
  },
  {
    method: 'GET',
    path: '/help_center/search',
    operationId: 'searchHelpCenter',
    protection: 'rate_limit',
  },
  {
    method: 'GET',
    path: '/help_center/sections',
    operationId: 'listHelpCenterSections',
    protection: 'rate_limit',
  },
  {
    method: 'GET',
    path: '/help_center/sections/{id}',
    operationId: 'getHelpCenterSection',
    protection: 'rate_limit',
  },
  {
    method: 'POST',
    path: '/inbound/email/{provider}',
    operationId: 'receiveInboundEmail',
    protection: 'provider_signature',
  },
  {
    method: 'POST',
    path: '/invitations/accept',
    operationId: 'acceptInvitation',
    protection: 'invite_token',
  },
  { method: 'GET', path: '/readyz', operationId: 'getReadiness', protection: 'returns_no_data' },
  { method: 'POST', path: '/workspaces', operationId: 'createWorkspace', protection: 'rate_limit' },
];
