// Sign-in, signup, password reset, invitation acceptance and the current session (IAM-01,
// IAM-02, IAM-07, TEN-01, WEB-05). ARCH-02a, ADR 0008 section 6.
// These operations are served by Better Auth (ADR 0005): apps/api/src/auth implements each one by
// calling Better Auth's server API inside the tenant transaction. Better Auth's own HTTP routes
// (camelCase bodies, /api/auth/*) are never exposed, so these follow every API convention.
// Bodies carry passwords and tokens: they are never logged (CLAUDE.md, OBS-01).
import { z } from 'zod';
import { unsafeHeaders, Uuid } from './conventions.ts';
import { defineOperation } from './operation.ts';
import { named } from './registry.ts';
import { UserRole } from './sideloads.schema.ts';

/** TEN-01: at least 12 characters; breached passwords are refused by the use case (422). */
const NewPassword = z.string().min(12).max(128);
/** A password being checked: no length rule, so the error never hints at the stored one. */
const Password = z.string().min(1).max(128);
/** Emails are matched lower-case per workspace (ADR 0005). */
const Email = z.email().max(254);

/** The signed-in person, as the session sees them. */
export const SessionUser = named(
  'SessionUser',
  z.object({
    id: Uuid,
    name: z.string(),
    email: z.string(),
    role: UserRole,
    two_factor_enabled: z.boolean(),
  }),
  'The signed-in user.',
);

/** The current session. */
export const SessionResponse = named(
  'SessionResponse',
  z.object({ user: SessionUser }),
  'The signed-in user of this session.',
);

/** `POST /auth/sign_in`. */
export const SignInRequest = named(
  'SignInRequest',
  z.strictObject({ email: Email, password: Password }),
  'Email and password sign-in.',
);

/**
 * Sign-in result. When the account has TOTP, `two_factor_required` is true, `user` is null and no
 * session exists yet: only a short-lived second-step cookie, used by the two_factor operation.
 */
export const SignInResponse = named(
  'SignInResponse',
  z.object({ two_factor_required: z.boolean(), user: SessionUser.nullable() }),
  'Result of the first sign-in step.',
);

/** `POST /auth/sign_in/two_factor` (IAM-02). */
export const SignInTwoFactorRequest = named(
  'SignInTwoFactorRequest',
  z.strictObject({ code: z.string().regex(/^[0-9]{6}$/) }),
  'The TOTP code for the second sign-in step.',
);

/** `POST /auth/sign_up`: a customer creates a portal account (WEB-05). */
export const SignUpRequest = named(
  'SignUpRequest',
  z.strictObject({ name: z.string().trim().min(1).max(200), email: Email, password: NewPassword }),
  'Creates a customer account in this workspace.',
);

/** `POST /auth/password_reset`. The answer is the same whether or not the account exists (IAM-01). */
export const PasswordResetRequest = named(
  'PasswordResetRequest',
  z.strictObject({ email: Email }),
  'Asks for a password reset email.',
);

/** `POST /auth/password_reset/confirm`. The token is in the body, never in a URL that gets logged. */
export const PasswordResetConfirmRequest = named(
  'PasswordResetConfirmRequest',
  z.strictObject({ token: z.string().min(1).max(512), new_password: NewPassword }),
  'Sets a new password with a one-time reset token.',
);

/** `POST /invitations/accept` (IAM-07). */
export const AcceptInvitationRequest = named(
  'AcceptInvitationRequest',
  z.strictObject({
    token: z.string().min(1).max(512).describe('The one-time invitation token from the email'),
    name: z.string().trim().min(1).max(200),
    password: NewPassword,
  }),
  'Accepts an agent invitation and creates the account.',
);

/** `POST /workspaces` (TEN-01): served on the apex domain, before any workspace exists. */
export const CreateWorkspaceRequest = named(
  'CreateWorkspaceRequest',
  z.strictObject({
    workspace_name: z.string().trim().min(1).max(100),
    subdomain: z
      .string()
      .regex(/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/)
      .describe('3 to 63 characters; reserved and taken names are a 422'),
    timezone: z.string().min(1).max(64).describe('IANA name, for example Europe/London'),
    owner_name: z.string().trim().min(1).max(200),
    owner_email: Email,
    owner_password: NewPassword,
  }),
  'Creates a workspace and its owner.',
);

/** The new workspace. */
export const WorkspaceResponse = named(
  'WorkspaceResponse',
  z.object({
    workspace: z.object({ id: Uuid, subdomain: z.string(), url: z.string() }),
  }),
  'A newly created workspace.',
);

const BETTER_AUTH = 'better-auth' as const;

export const signIn = defineOperation({
  operationId: 'signIn',
  method: 'POST',
  path: '/auth/sign_in',
  tag: 'Auth',
  summary: 'Sign in with email and password',
  description:
    'Sets the HTTP-only session cookie, or asks for the TOTP step. A wrong email and a wrong ' +
    'password get the same 401 (IAM-01).',
  access: { kind: 'public' },
  servedBy: BETTER_AUTH,
  headers: unsafeHeaders,
  body: SignInRequest,
  responses: {
    200: { description: 'Signed in, or the second step is needed', schema: SignInResponse },
  },
  errors: [401],
});

export const verifySignInTwoFactor = defineOperation({
  operationId: 'verifySignInTwoFactor',
  method: 'POST',
  path: '/auth/sign_in/two_factor',
  tag: 'Auth',
  summary: 'Finish sign-in with a TOTP code',
  description: 'Needs the second-step cookie from signIn. Sets the session cookie.',
  access: { kind: 'public' },
  servedBy: BETTER_AUTH,
  headers: unsafeHeaders,
  body: SignInTwoFactorRequest,
  responses: { 200: { description: 'Signed in', schema: SessionResponse } },
  errors: [401],
});

export const signUp = defineOperation({
  operationId: 'signUp',
  method: 'POST',
  path: '/auth/sign_up',
  tag: 'Auth',
  summary: 'Create a customer account',
  description:
    'Always 202, whether or not the email already has an account here; the email that follows ' +
    'says which, so the response cannot be used to find accounts.',
  access: { kind: 'public' },
  servedBy: BETTER_AUTH,
  headers: unsafeHeaders,
  body: SignUpRequest,
  responses: { 202: { description: 'A verification email is on its way' } },
  errors: [422],
});

export const requestPasswordReset = defineOperation({
  operationId: 'requestPasswordReset',
  method: 'POST',
  path: '/auth/password_reset',
  tag: 'Auth',
  summary: 'Ask for a password reset email',
  description: 'Always 202, whether or not the account exists (IAM-01).',
  access: { kind: 'public' },
  servedBy: BETTER_AUTH,
  headers: unsafeHeaders,
  body: PasswordResetRequest,
  responses: { 202: { description: 'If the account exists, an email is on its way' } },
});

export const confirmPasswordReset = defineOperation({
  operationId: 'confirmPasswordReset',
  method: 'POST',
  path: '/auth/password_reset/confirm',
  tag: 'Auth',
  summary: 'Set a new password with a reset token',
  description: 'Revokes every session of the account (IAM-01). An expired or used token is a 422.',
  access: { kind: 'public' },
  servedBy: BETTER_AUTH,
  headers: unsafeHeaders,
  body: PasswordResetConfirmRequest,
  responses: { 204: { description: 'Password changed' } },
  errors: [422],
});

export const acceptInvitation = defineOperation({
  operationId: 'acceptInvitation',
  method: 'POST',
  path: '/invitations/accept',
  tag: 'Auth',
  summary: 'Accept an agent invitation',
  description: 'Creates the account and its membership, then signs in (IAM-07).',
  access: { kind: 'public' },
  servedBy: BETTER_AUTH,
  headers: unsafeHeaders,
  body: AcceptInvitationRequest,
  responses: { 200: { description: 'Signed in as the new agent', schema: SessionResponse } },
  errors: [422],
});

export const createWorkspace = defineOperation({
  operationId: 'createWorkspace',
  method: 'POST',
  path: '/workspaces',
  base: 'apex',
  tag: 'Auth',
  summary: 'Create a workspace and its owner',
  description:
    'Served on the apex domain. Creates the tenant, the owner account and membership, and the ' +
    'starter pack in one transaction, then sends the verification email (TEN-01).',
  access: { kind: 'public' },
  servedBy: BETTER_AUTH,
  headers: unsafeHeaders,
  body: CreateWorkspaceRequest,
  responses: { 201: { description: 'The new workspace', schema: WorkspaceResponse } },
  errors: [422],
});

export const getSession = defineOperation({
  operationId: 'getSession',
  method: 'GET',
  path: '/auth/session',
  tag: 'Auth',
  summary: 'Get the signed-in user',
  access: { kind: 'session', capability: 'user.read', audience: 'all' },
  servedBy: BETTER_AUTH,
  responses: { 200: { description: 'The signed-in user', schema: SessionResponse } },
});

export const signOut = defineOperation({
  operationId: 'signOut',
  method: 'POST',
  path: '/auth/sign_out',
  tag: 'Auth',
  summary: 'Sign out',
  description: 'Revokes this session and clears the cookie.',
  access: { kind: 'session', capability: 'session.revoke', audience: 'all' },
  servedBy: BETTER_AUTH,
  headers: unsafeHeaders,
  responses: { 204: { description: 'Signed out' } },
});

/** Every auth operation. */
export const authOperations = [
  signIn,
  verifySignInTwoFactor,
  signUp,
  requestPasswordReset,
  confirmPasswordReset,
  acceptInvitation,
  createWorkspace,
  getSession,
  signOut,
] as const;
