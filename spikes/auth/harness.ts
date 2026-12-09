/**
 * Test harness for the auth spike (ARCH-02c, throwaway; removed before merge, ADR 0005 keeps the result).
 *
 * `startSpike()` starts Postgres 18 in a container, applies schema.sql (tables with RLS on
 * `app.tenant_id`), creates tenants A and B, and wires Better Auth 1.7 through a tenant-bound
 * database. Every auth call below goes through Better Auth's own HTTP handler inside `withTenant`,
 * as the non-superuser, non-BYPASSRLS role `spike_app`. Nothing in this file filters by tenant in
 * application code: when a row is "not there" for another tenant, RLS hid it.
 *
 * Two connections exist on purpose:
 *  - `app`   : role spike_app. Everything the scenarios exercise runs here, under RLS.
 *  - `admin` : the container superuser. Used ONLY to apply the schema and, as the test's own eyes,
 *              to check what really got stored across all tenants. Production has no such path.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { symmetricDecrypt } from 'better-auth/crypto';
import { sql } from 'drizzle-orm';
import { Pool } from 'pg';
import { createAuth } from './auth.js';
import { totpCode } from './crypto.js';
import { installMockGoogle } from './mock-google.js';
import { hashSessionToken } from './session-token-hash.js';
import { createTenantDb } from './tenant-db.js';

export type Tenant = 'A' | 'B';

export interface Spike {
  stop(): Promise<void>;
  organisationId(tenant: Tenant): string;
  signUpCustomer(
    tenant: Tenant,
    email: string,
    password: string,
  ): Promise<{ userId: string; sessionToken: string }>;
  /** Reads under RLS, with the tenant taken from the session. */
  readCustomerAs(sessionToken: string, userId: string): Promise<Record<string, unknown> | null>;
  /** Returns the rows changed, under RLS. */
  updateCustomerAs(sessionToken: string, userId: string, patch: { name: string }): Promise<number>;
  /** Gives the agent a membership in the tenant's organisation, with TOTP enrolled. */
  createAgent(tenant: Tenant, email: string, password: string): Promise<{ userId: string }>;
  /** The current valid code, computed from the stored (encrypted) secret, for the test only. */
  totpNow(userId: string): string;
  signInAgent(
    tenant: Tenant,
    email: string,
    password: string,
    totpCode: string,
  ): Promise<{ sessionToken: string; organisationId: string } | { error: string }>;
  /** Drives the mock provider callback. */
  googleCallback(input: {
    subject: string;
    email: string;
    sessionToken?: string;
  }): Promise<{ linked: boolean }>;
  linkedAccounts(userId: string): Promise<{ provider: string; subject: string }[]>;
}

const POSTGRES_IMAGE = 'postgres:18.7-alpine';
const BASE_URL = 'http://localhost:3000';
const SESSION_COOKIE = 'better-auth.session_token';
const TENANTS: readonly Tenant[] = ['A', 'B'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** What one call to Better Auth's HTTP handler returned. */
interface AuthResponse {
  status: number;
  body: Record<string, unknown> | null;
  /** Cookies the response set (name -> value), without ones it cleared. */
  cookies: Map<string, string>;
  location: string | null;
}

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : null;

const errorOf = (response: AuthResponse): string => {
  const reason: unknown = response.body?.['code'] ?? response.body?.['message'];
  return typeof reason === 'string' ? reason : `HTTP ${response.status}`;
};

/** The raw session token inside a signed cookie value (`<token>.<signature>`, URL-encoded). */
const rawToken = (cookieValue: string): string =>
  decodeURIComponent(cookieValue).split('.')[0] ?? '';

export async function startSpike(): Promise<Spike> {
  const container = await new PostgreSqlContainer(POSTGRES_IMAGE).start();
  const admin = new Pool({ connectionString: container.getConnectionUri(), max: 2 });

  // --- schema, role and the two tenants (as the migrator) -------------------------------------
  await admin.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
  const appPassword = randomBytes(24).toString('hex');
  await admin.query(`ALTER ROLE spike_app LOGIN PASSWORD '${appPassword}'`); // hex only, safe to inline
  const tenantIds = {} as Record<Tenant, string>;
  for (const tenant of TENANTS) {
    const created = await admin.query<{ id: string }>(
      'insert into tenant (slug, name) values ($1, $2) returning id',
      [`tenant-${tenant.toLowerCase()}`, `Tenant ${tenant}`],
    );
    tenantIds[tenant] = created.rows[0]?.id ?? '';
  }

  // --- the app connection: must not be able to bypass RLS -------------------------------------
  const app = new Pool({
    host: container.getHost(),
    port: container.getPort(),
    database: container.getDatabase(),
    user: 'spike_app',
    password: appPassword,
    max: 4,
  });
  const role = await app.query<{ rolsuper: boolean; rolbypassrls: boolean }>(
    'select rolsuper, rolbypassrls from pg_roles where rolname = current_user',
  );
  if (role.rows[0]?.rolsuper !== false || role.rows[0]?.rolbypassrls !== false) {
    throw new Error('spike_app must be NOSUPERUSER and NOBYPASSRLS, or the spike proves nothing');
  }

  const { withTenant, tenantBoundDb } = createTenantDb(app);
  const google = installMockGoogle('mock-google-client-id');
  const secret = { version: 1, value: randomBytes(32).toString('base64') };
  const auth = createAuth({
    db: tenantBoundDb,
    baseURL: BASE_URL,
    secret,
    google: { clientId: 'mock-google-client-id', clientSecret: randomBytes(16).toString('hex') },
  });

  /** Decrypted TOTP secrets by user id, filled from the stored ciphertext in `createAgent`. */
  const totpSecrets = new Map<string, string>();
  /** Every raw session token the harness has seen, to prove at the end that none was stored. */
  const issuedSessionTokens = new Set<string>();

  /** One request to Better Auth's HTTP handler. Must run inside `withTenant`. */
  const call = async (
    method: 'GET' | 'POST',
    path: string,
    options: { body?: unknown; cookies?: ReadonlyMap<string, string> } = {},
  ): Promise<AuthResponse> => {
    const headers = new Headers({ origin: BASE_URL });
    if (options.cookies?.size) {
      headers.set('cookie', [...options.cookies].map(([k, v]) => `${k}=${v}`).join('; '));
    }
    if (options.body !== undefined) headers.set('content-type', 'application/json');
    const response = await auth.handler(
      new Request(`${BASE_URL}/api/auth${path}`, {
        method,
        headers,
        ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
      }),
    );
    const cookies = new Map<string, string>();
    for (const header of response.headers.getSetCookie()) {
      const pair = header.split(';')[0] ?? '';
      const at = pair.indexOf('=');
      const value = pair.slice(at + 1);
      if (at > 0 && value !== '' && !/max-age=0/i.test(header))
        cookies.set(pair.slice(0, at), value);
    }
    const text = await response.text();
    let body: Record<string, unknown> | null = null;
    try {
      body = asRecord(JSON.parse(text));
    } catch {
      body = null; // redirects and empty bodies
    }
    const session = cookies.get(SESSION_COOKIE);
    if (session) issuedSessionTokens.add(rawToken(session));
    return { status: response.status, body, cookies, location: response.headers.get('location') };
  };

  const sessionCookie = (sessionToken: string): Map<string, string> =>
    new Map([[SESSION_COOKIE, sessionToken]]);

  /**
   * Finds which tenant a session token belongs to. Production takes the tenant from the request
   * host; the harness has no hosts, so it asks each tenant, under RLS, "is this your session?".
   * Only the tenant that issued it can see the row, which is itself the isolation under test.
   */
  const resolveSession = async (
    sessionToken: string,
  ): Promise<{ tenantId: string; userId: string } | null> => {
    for (const tenant of TENANTS) {
      const tenantId = tenantIds[tenant];
      const found = await withTenant(tenantId, () =>
        call('GET', '/get-session', { cookies: sessionCookie(sessionToken) }),
      );
      const userId = asRecord(found.body?.['user'])?.['id'];
      if (found.status === 200 && typeof userId === 'string') return { tenantId, userId };
    }
    return null;
  };

  const countGoogleLinks = async (subject: string): Promise<number> => {
    const rows = await admin.query<{ n: string }>(
      "select count(*) as n from auth_account where provider_id = 'google' and account_id = $1",
      [subject],
    );
    return Number(rows.rows[0]?.n ?? 0);
  };

  /**
   * How each refusal and each Google flow ended, counted by reason. `stop()` prints it and fails the
   * run if a flow was refused for the wrong reason, so a negative test cannot pass by accident
   * (for example because the mock was broken and nothing could ever have linked).
   */
  const outcomes: Record<string, Record<string, number>> = {};
  const note = (kind: string, reason: string): string => {
    const tally = (outcomes[kind] ??= {});
    tally[reason] = (tally[reason] ?? 0) + 1;
    return reason;
  };

  /**
   * Starts a flow at Better Auth, then delivers Google's callback for `identity` to it. Returns how
   * Better Auth ended it: the error code from its redirect, or the path it redirected to on success.
   */
  const completeGoogleFlow = async (
    start: AuthResponse,
    identity: { subject: string; email: string },
    cookies: Map<string, string>,
  ): Promise<string> => {
    const url = typeof start.body?.['url'] === 'string' ? new URL(start.body['url']) : null;
    const state = url?.searchParams.get('state');
    if (start.status !== 200 || !url || !state) return `start refused: ${errorOf(start)}`;
    if (url.origin !== 'https://accounts.google.com') return `unexpected provider: ${url.origin}`;
    const code = google.issueCode(identity);
    const query = new URLSearchParams({ code, state });
    const done = await call('GET', `/callback/google?${query.toString()}`, {
      cookies: new Map([...cookies, ...start.cookies]),
    });
    const target = done.location ? new URL(done.location, BASE_URL) : null;
    if (done.status !== 302 || !target) return `callback HTTP ${done.status}`;
    const sessionOpened = done.cookies.has(SESSION_COOKIE) ? ' +session' : '';
    return (target.searchParams.get('error') ?? `ok ${target.pathname}`) + sessionOpened;
  };

  return {
    organisationId: (tenant) => tenantIds[tenant],

    async signUpCustomer(tenant, email, password) {
      const signedUp = await withTenant(tenantIds[tenant], () =>
        call('POST', '/sign-up/email', { body: { email, password, name: 'Customer' } }),
      );
      const userId = asRecord(signedUp.body?.['user'])?.['id'];
      const sessionToken = signedUp.cookies.get(SESSION_COOKIE);
      if (signedUp.status !== 200 || typeof userId !== 'string' || !sessionToken) {
        throw new Error(`customer sign-up failed: ${errorOf(signedUp)}`);
      }
      return { userId, sessionToken };
    },

    async readCustomerAs(sessionToken, userId) {
      const session = await resolveSession(sessionToken);
      if (!session || !UUID.test(userId)) return null;
      // No tenant filter in this query: the RLS policy on auth_user decides what is visible.
      const result = await withTenant(session.tenantId, (tx) =>
        tx.execute<Record<string, unknown>>(
          sql`select id, tenant_id, email, name from auth_user where id = ${userId}`,
        ),
      );
      return result.rows[0] ?? null;
    },

    async updateCustomerAs(sessionToken, userId, patch) {
      const session = await resolveSession(sessionToken);
      if (!session || !UUID.test(userId)) return 0;
      // No tenant filter here either: RLS makes another tenant's row un-updatable.
      const result = await withTenant(session.tenantId, (tx) =>
        tx.execute<Record<string, unknown>>(
          sql`update auth_user set name = ${patch.name} where id = ${userId}`,
        ),
      );
      return result.rowCount ?? 0;
    },

    async createAgent(tenant, email, password) {
      const { userId, secret: totpSecret } = await withTenant(tenantIds[tenant], async (tx) => {
        const signedUp = await call('POST', '/sign-up/email', {
          body: { email, password, name: 'Agent' },
        });
        const id = asRecord(signedUp.body?.['user'])?.['id'];
        if (signedUp.status !== 200 || typeof id !== 'string') {
          throw new Error(`agent sign-up failed: ${errorOf(signedUp)}`);
        }
        // The membership in this tenant's organisation. tenant_id comes from the column default.
        await tx.execute(sql`insert into membership (user_id, role) values (${id}, 'agent')`);

        const enabled = await call('POST', '/two-factor/enable', {
          body: { password },
          cookies: signedUp.cookies,
        });
        if (enabled.status !== 200) throw new Error(`TOTP enable failed: ${errorOf(enabled)}`);

        // Read the secret the way it is stored, and require it to be ciphertext (SEC-03).
        const stored = await tx.execute<{ secret: string }>(
          sql`select secret from auth_two_factor where user_id = ${id}`,
        );
        const ciphertext = stored.rows[0]?.secret ?? '';
        const plain = await symmetricDecrypt({
          key: { keys: new Map([[secret.version, secret.value]]), currentVersion: secret.version },
          data: ciphertext,
        });
        if (!ciphertext.startsWith(`$ba$${secret.version}$`) || ciphertext.includes(plain)) {
          throw new Error('TOTP secret is not stored encrypted');
        }

        // Confirm one code, which is what turns two-factor on for the account, then sign out.
        const verified = await call('POST', '/two-factor/verify-totp', {
          body: { code: totpCode(plain) },
          cookies: signedUp.cookies,
        });
        if (verified.status !== 200) throw new Error(`TOTP enrol failed: ${errorOf(verified)}`);
        await call('POST', '/sign-out', {
          body: {},
          cookies: new Map([...signedUp.cookies, ...verified.cookies]),
        });
        return { userId: id, secret: plain };
      });
      totpSecrets.set(userId, totpSecret);
      return { userId };
    },

    totpNow(userId) {
      const totpSecret = totpSecrets.get(userId);
      if (!totpSecret) throw new Error(`no TOTP secret for user ${userId}`);
      return totpCode(totpSecret);
    },

    async signInAgent(tenant, email, password, code) {
      // Refusals are returned, not thrown, so the transaction commits and Better Auth's
      // failed-attempt counters (lockout) are kept. A throw would roll them back.
      return withTenant(tenantIds[tenant], async (tx) => {
        const first = await call('POST', '/sign-in/email', { body: { email, password } });
        if (first.status !== 200) return { error: note('agentSignInRefused', errorOf(first)) };
        if (first.body?.['twoFactorRedirect'] !== true) {
          // Password alone opened a session: this account has no second factor. Agents must have one.
          await call('POST', '/sign-out', { body: {}, cookies: first.cookies });
          return { error: note('agentSignInRefused', 'TWO_FACTOR_NOT_ENROLLED') };
        }
        const second = await call('POST', '/two-factor/verify-totp', {
          body: { code },
          cookies: first.cookies,
        });
        const sessionToken = second.cookies.get(SESSION_COOKIE);
        const userId = asRecord(second.body?.['user'])?.['id'];
        if (second.status !== 200 || !sessionToken || typeof userId !== 'string') {
          return { error: note('agentSignInRefused', errorOf(second)) };
        }
        // An agent session needs a membership in THIS organisation. RLS shows only this tenant's rows.
        const membership = await tx.execute<{ role: string }>(
          sql`select role from membership where user_id = ${userId}`,
        );
        if (membership.rows.length === 0) {
          await call('POST', '/sign-out', { body: {}, cookies: second.cookies });
          return { error: note('agentSignInRefused', 'NOT_A_MEMBER_OF_THIS_ORGANISATION') };
        }
        // The organisation the session names is the tenant_id on the stored session row.
        const stored = await tx.execute<{ tenant_id: string }>(
          sql`select tenant_id from auth_session where token = ${hashSessionToken(rawToken(sessionToken))}`,
        );
        const organisationId = stored.rows[0]?.tenant_id;
        if (!organisationId) return { error: note('agentSignInRefused', 'SESSION_NOT_STORED') };
        return { sessionToken, organisationId };
      });
    },

    async googleCallback({ subject, email, sessionToken }) {
      const before = await countGoogleLinks(subject);
      const session = sessionToken ? await resolveSession(sessionToken) : null;

      if (session && sessionToken) {
        // Signed-in user asks to link: Better Auth records the session user in the OAuth state.
        await withTenant(session.tenantId, async () => {
          const cookies = sessionCookie(sessionToken);
          const start = await call('POST', '/link-social', {
            body: { provider: 'google', callbackURL: '/linked', disableRedirect: true },
            cookies,
          });
          note(
            'googleLinkWithSession',
            await completeGoogleFlow(start, { subject, email }, cookies),
          );
        });
      } else {
        // No session (or a forged one, which is the same thing): a plain "sign in with Google"
        // arriving at each tenant in turn. With implicit linking and provider sign-up both off,
        // it must neither link to the account with the matching email nor create one.
        for (const tenant of TENANTS) {
          await withTenant(tenantIds[tenant], async () => {
            if (sessionToken) {
              // A forged token must not even be able to start a link.
              const forged = await call('POST', '/link-social', {
                body: { provider: 'google', callbackURL: '/linked', disableRedirect: true },
                cookies: sessionCookie(sessionToken),
              });
              note('googleLinkWithForgedSession', 'HTTP ' + String(forged.status));
            }
            const start = await call('POST', '/sign-in/social', {
              body: { provider: 'google', callbackURL: '/signed-in', disableRedirect: true },
            });
            note(
              'googleSignInWithoutSession',
              await completeGoogleFlow(start, { subject, email }, new Map()),
            );
          });
        }
      }
      // Truth comes from the table, across all tenants, not from the redirect Better Auth sent.
      return { linked: (await countGoogleLinks(subject)) > before };
    },

    async linkedAccounts(userId) {
      const rows = await admin.query<{ provider: string; subject: string }>(
        `select provider_id as provider, account_id as subject from auth_account
         where user_id = $1 and provider_id <> 'credential' order by created_at`,
        [userId],
      );
      return rows.rows;
    },

    async stop() {
      // Tripwires over everything the run stored. Any failure throws and turns the suite red.
      const one = async (pool: Pool, text: string, values: unknown[] = []): Promise<number> =>
        Number((await pool.query<{ n: string }>(text, values)).rows[0]?.n ?? -1);
      const only = (kind: string, allowed: readonly string[]): boolean =>
        Object.keys(outcomes[kind] ?? {}).every((reason) => allowed.includes(reason));
      const evidence = {
        appRole: role.rows[0],
        usersStored: await one(admin, 'select count(*) as n from auth_user'),
        usersVisibleWithoutTenant: await one(app, 'select count(*) as n from auth_user'),
        sessionsStored: await one(admin, 'select count(*) as n from auth_session'),
        sessionTokensStoredAsSha256: await one(
          admin,
          "select count(*) as n from auth_session where token ~ '^[0-9a-f]{64}$'",
        ),
        rawSessionTokensFoundInDatabase: await one(
          admin,
          'select count(*) as n from auth_session where token = any($1::text[])',
          [[...issuedSessionTokens]],
        ),
        passwordsStored: await one(
          admin,
          "select count(*) as n from auth_account where provider_id = 'credential'",
        ),
        passwordsStoredAsArgon2id: await one(
          admin,
          String.raw`select count(*) as n from auth_account where password like '$argon2id$v=19$%'`,
        ),
        totpSecretsStored: await one(admin, 'select count(*) as n from auth_two_factor'),
        totpSecretsStoredEncrypted: await one(
          admin,
          String.raw`select count(*) as n from auth_two_factor where secret like '$ba$1$%'`,
        ),
        outboundRequestsRefused: google.refused.length,
        outcomes,
        runId: randomUUID(),
      };
      google.uninstall();
      await app.end();
      await admin.end();
      await container.stop();
      console.info('[auth-spike evidence]', JSON.stringify(evidence));
      const ok =
        evidence.usersStored > 0 &&
        evidence.usersVisibleWithoutTenant === 0 &&
        evidence.sessionsStored > 0 &&
        evidence.sessionTokensStoredAsSha256 === evidence.sessionsStored &&
        evidence.rawSessionTokensFoundInDatabase === 0 &&
        evidence.passwordsStoredAsArgon2id === evidence.passwordsStored &&
        evidence.totpSecretsStoredEncrypted === evidence.totpSecretsStored &&
        evidence.outboundRequestsRefused === 0 &&
        // Every refusal must be for the intended reason, and every link must have gone through.
        only('agentSignInRefused', ['INVALID_EMAIL_OR_PASSWORD', 'INVALID_CODE']) &&
        only('googleSignInWithoutSession', ['account_not_linked', 'signup_disabled']) &&
        only('googleLinkWithForgedSession', ['HTTP 401']) &&
        only('googleLinkWithSession', ['ok /linked']);
      if (!ok) throw new Error(`auth spike tripwire failed: ${JSON.stringify(evidence)}`);
    },
  };
}
