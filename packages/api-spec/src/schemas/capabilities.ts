// Capability names from PRD section 17 (permissions matrix). ARCH-02a, ADR 0008.
// Every operation that needs a session or a visitor token names one of these in its `access`; the
// generator writes it to the operation as `x-capability`, and the IAM-05 auth plugin enforces it.
// IAM-05 may move this list to packages/domain/src/permissions and import it here; the wire names
// must not change when it does.

/** Every capability in the section 17 matrix, spelled exactly as the matrix spells it. */
export const CAPABILITIES = [
  'ticket.create',
  'ticket.read',
  'ticket.update',
  'ticket.comment.public',
  'ticket.comment.internal',
  'ticket.bulk_update',
  'ticket.export_csv',
  'email.suspended.manage',
  'user.reset_2fa',
  'chat.accept',
  'chat.transfer',
  'user.read',
  'user.create_end_user',
  'user.manage_agents',
  'org.manage',
  'identity.link',
  'session.revoke',
  'macro.use',
  'macro.manage_personal',
  'view.manage_personal',
  'macro.manage_shared',
  'view.manage_shared',
  'rules.manage',
  'kb.read',
  'kb.edit',
  'kb.publish',
  'kb.manage_structure',
  'ai.use',
  'ai.configure',
  'integrations.manage',
  'reports.view',
  'audit.view',
  'privacy.manage',
  'tenant.settings',
  'tenant.transfer_ownership',
] as const;

/** One capability name from PRD section 17. */
export type Capability = (typeof CAPABILITIES)[number];

/**
 * The capabilities the section 17 matrix gives end users (customers), each limited to their own
 * records ("Own", "Self", "Public and signed-in sections"). An operation with
 * `audience: 'all'` must name one of these; every other session operation is staff only.
 * `privacy.manage` is not here: the matrix says end users ask support, they do not call the API.
 */
export const END_USER_CAPABILITIES = [
  'ticket.create',
  'ticket.read',
  'ticket.comment.public',
  'user.read',
  'user.create_end_user',
  'identity.link',
  'session.revoke',
  'kb.read',
] as const satisfies readonly Capability[];
