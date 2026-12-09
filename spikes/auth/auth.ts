/**
 * The Better Auth 1.7 configuration under test (ARCH-02c spike, throwaway). In production the one
 * place this may live is `apps/api/src/auth/` (repo-structure section 8, ADR 0005).
 *
 * What makes it per-tenant is NOT in this file: the adapter is given `tenantBoundDb`, so every query
 * Better Auth runs lands in the caller's tenant transaction, and RLS does the isolating.
 */
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { betterAuth } from 'better-auth';
import { twoFactor } from 'better-auth/plugins/two-factor';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { hashPassword, verifyPassword } from './crypto.js';
import { authSchema } from './schema.js';
import { withHashedSessionTokens } from './session-token-hash.js';

export interface AuthConfig {
  /** The tenant-bound database from `createTenantDb`; it has no connection of its own. */
  db: NodePgDatabase;
  baseURL: string;
  /** Signs cookies and encrypts TOTP secrets. Versioned so it can be rotated without re-enrolment. */
  secret: { version: number; value: string };
  google: { clientId: string; clientSecret: string };
}

export function createAuth(config: AuthConfig) {
  return betterAuth({
    appName: 'Helpdesk auth spike',
    baseURL: config.baseURL,
    basePath: '/api/auth',
    secrets: [config.secret],
    // SEC-03: session tokens are stored hashed. Better Auth cannot do this itself, so the adapter is wrapped.
    database: withHashedSessionTokens(
      drizzleAdapter(config.db, { provider: 'pg', schema: authSchema }),
    ),
    // Ids are uuidv7() column defaults in schema.sql, not Better Auth's random strings.
    advanced: { database: { generateId: 'uuid' } },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      // SEC-03: argon2id instead of Better Auth's default scrypt.
      password: { hash: hashPassword, verify: verifyPassword },
    },
    // The cookie cache would accept a session from the cookie alone, skipping the RLS lookup that
    // makes a session worthless at another tenant and makes revocation immediate. Keep it off.
    session: { cookieCache: { enabled: false } },
    account: {
      // Linked Google tokens are not needed after linking; never keep them readable.
      encryptOAuthTokens: true,
      accountLinking: {
        enabled: true,
        // Never link because an email matches: links are made only by a signed-in user (IAM-03).
        disableImplicitLinking: true,
        trustedProviders: [],
        // The link is keyed on the provider subject and attached to the session user. The provider
        // email is stored as provider data only, so it may differ (Apple private relay, IAM-03b).
        allowDifferentEmails: true,
      },
    },
    socialProviders: {
      google: {
        clientId: config.google.clientId,
        clientSecret: config.google.clientSecret,
        // A Google identity that is not linked cannot create an account (IAM-03a).
        disableSignUp: true,
      },
    },
    plugins: [
      twoFactor({
        issuer: 'Helpdesk',
        // IAM-02: lock sign-in for 15 minutes after 5 wrong codes in a row.
        accountLockout: { enabled: true, maxFailedAttempts: 5, durationSeconds: 900 },
      }),
    ],
    telemetry: { enabled: false },
    logger: { disabled: true },
  });
}

export type SpikeAuth = ReturnType<typeof createAuth>;
