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
//
// How the entries map to that sentence (ADR 0008 sections 13 and 14, G0 questions 5 and 17):
// - "widget bootstrap" is POST /widget/sessions. It issues the visitor token, so the token cannot
//   protect it: its protection is `widget_key_and_rate_limit`.
// - "widget chat" is the five visitor operations under /chat/sessions, the two file operations
//   included (CHT-06 cannot pass without them).
// - "web form submit" is `rate_limit_and_spam_check`; "its suggested answers" is `rate_limit`
//   only, because a bot-check token works once and cannot be sent on every pause in typing.

/** What protects a public operation in place of a session. */
export const PUBLIC_PROTECTIONS = [
  /** Per-IP and per-tenant rate limits in Valkey (SEC-08). */
  'rate_limit',
  /** Rate limits plus the web form's spam checks (WEB-01). */
  'rate_limit_and_spam_check',
  /** A one-time invitation token, stored hashed (IAM-07). */
  'invite_token',
  /** The widget's visitor JWT, bound to one workspace and one chat (CHT-03, PRD section 15). */
  'visitor_token',
  /**
   * The workspace's public widget key, the allowed-domain check on the embedding page and rate
   * limits per IP address and per workspace (CHT-01, SEC-08). None of these is a secret: the
   * rate limit is what stops a script; the domain check stops other sites embedding the widget.
   */
  'widget_key_and_rate_limit',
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
    path: '/chat/sessions/{id}/attachments/{attachment_id}/download',
    operationId: 'downloadChatAttachment',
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
  {
    method: 'POST',
    path: '/chat/sessions/{id}/uploads',
    operationId: 'createChatUpload',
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
  {
    method: 'POST',
    path: '/web_form/submissions',
    operationId: 'submitWebForm',
    protection: 'rate_limit_and_spam_check',
  },
  {
    method: 'POST',
    path: '/web_form/suggestions',
    operationId: 'suggestWebFormArticles',
    protection: 'rate_limit',
  },
  {
    method: 'POST',
    path: '/widget/sessions',
    operationId: 'bootstrapWidget',
    protection: 'widget_key_and_rate_limit',
  },
  { method: 'POST', path: '/workspaces', operationId: 'createWorkspace', protection: 'rate_limit' },
];
