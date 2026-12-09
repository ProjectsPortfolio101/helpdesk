/**
 * Local mock of Google's OIDC endpoints (ARCH-02c spike, throwaway). No real Google account and no
 * network call: it replaces `globalThis.fetch` so that the two Google URLs Better Auth's built-in
 * Google provider calls are answered in-process, and every other outbound request is refused and
 * recorded. Using the built-in provider (not a look-alike plugin) means the spike exercises the
 * same code path production would.
 */
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { SignJWT, exportJWK } from 'jose';

const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const CERTS_ENDPOINT = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUER = 'https://accounts.google.com';

export interface GoogleIdentity {
  /** The provider subject: Google's stable id for the account. Links are keyed on this. */
  subject: string;
  /** The email Google reports. Never used to match an account. */
  email: string;
}

export interface MockGoogle {
  /** Registers a one-time authorization code that the token endpoint will exchange for `identity`. */
  issueCode(identity: GoogleIdentity): string;
  /** Outbound requests that were refused because they were not one of the two mocked URLs. */
  readonly refused: readonly string[];
  /** Puts the real `fetch` back. */
  uninstall(): void;
}

export function installMockGoogle(clientId: string): MockGoogle {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const keyId = `mock-${randomUUID()}`;
  const codes = new Map<string, GoogleIdentity>();
  const refused: string[] = [];
  const realFetch = globalThis.fetch;

  const json = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });

  const exchange = async (form: URLSearchParams): Promise<Response> => {
    const code = form.get('code') ?? '';
    const identity = codes.get(code);
    codes.delete(code); // single use, like the real endpoint
    if (!identity) return json({ error: 'invalid_grant' }, 400);
    const now = Math.floor(Date.now() / 1000);
    const idToken = await new SignJWT({
      email: identity.email,
      email_verified: true,
      name: 'Mock Google User',
    })
      .setProtectedHeader({ alg: 'RS256', kid: keyId })
      .setIssuer(ISSUER)
      .setAudience(clientId)
      .setSubject(identity.subject)
      .setIssuedAt(now)
      .setExpirationTime(now + 3600)
      .sign(privateKey);
    return json({
      access_token: `mock-access-${randomUUID()}`,
      id_token: idToken,
      token_type: 'Bearer',
      expires_in: 3600,
      scope: 'openid email profile',
    });
  };

  const mockFetch: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.href === TOKEN_ENDPOINT && request.method === 'POST') {
      return exchange(new URLSearchParams(await request.text()));
    }
    if (url.href === CERTS_ENDPOINT) {
      const jwk = await exportJWK(publicKey);
      return json({ keys: [{ ...jwk, kid: keyId, alg: 'RS256', use: 'sig' }] });
    }
    refused.push(`${request.method} ${url.origin}${url.pathname}`);
    throw new Error(
      `spike: outbound request refused (${url.origin}); only the mock Google is reachable`,
    );
  };

  globalThis.fetch = mockFetch;

  return {
    issueCode(identity) {
      const code = `mock-code-${randomUUID()}`;
      codes.set(code, identity);
      return code;
    },
    refused,
    uninstall() {
      globalThis.fetch = realFetch;
    },
  };
}
