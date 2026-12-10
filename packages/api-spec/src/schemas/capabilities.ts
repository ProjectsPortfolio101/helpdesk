// Capability names from PRD section 17 (permissions matrix). ARCH-02a, ADR 0008.
// Every operation that needs a session or a visitor token names one of these in its `access`; the
// generator writes it to the operation as `x-capability`, and the IAM-05 auth plugin enforces it.
// IAM-05 may move this list to packages/domain/src/permissions and import it here; the wire names
// must not change when it does.

/**
 * Every capability in the section 17 matrix, spelled exactly as the matrix spells it, plus one the
 * matrix does not name yet: `user.update_self`.
 *
 * Why `user.update_self` exists (security review H1, ADR 0008 section 15): the matrix row
 * "`user.create_end_user` / edit end user" gives end users "Self (profile only)". Giving customers
 * a capability with a staff name meant any `can(user, 'user.create_end_user')` check was true for a
 * customer, and only an unwritten use-case `if` stood between a customer and `role: "admin"`.
 * The row is now two capabilities: `user.update_self` (every signed-in person: their own name,
 * locale and timezone, through `PATCH /users/me`) and `user.create_end_user` (staff only: create
 * and edit customers).
 */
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
  'user.update_self',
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
 * `user.create_end_user` is not here either: it is staff only. A customer changes their own
 * profile with `user.update_self` and nothing else (security review H1).
 * Never add a capability here to let one field of a staff operation through. Give customers their
 * own operation with a strict body, so the contract, not a use case, decides what they can send.
 */
export const END_USER_CAPABILITIES = [
  'ticket.create',
  'ticket.read',
  'ticket.comment.public',
  'user.read',
  'user.update_self',
  'identity.link',
  'session.revoke',
  'kb.read',
] as const satisfies readonly Capability[];
