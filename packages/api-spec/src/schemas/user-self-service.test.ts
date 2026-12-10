/**
 * @ARCH-02a A customer can edit only their own profile (story #12, security review H1, OWASP
 * API3:2023). `PATCH /users/me` takes a strict `{ name, locale, timezone }` body and is the only
 * user-update operation open to end users; `PATCH /users/{id}` is staff only. The contract, not a
 * use-case `if`, makes `role`, `ticket_scope`, `chat_capacity`, `organization_id` and `tags`
 * impossible for a customer to send.
 *
 * Names fixed by this file (the architect and backend-dev implement to them):
 * operationId `updateCurrentUser`, `PATCH /users/me`, capability `user.update_self`.
 */
import Fastify from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildOpenApiDocument } from '@helpdesk/api-spec/generate';
import { registerContract } from '@helpdesk/api-spec/fastify';
import { operations } from '@helpdesk/api-spec/operations';
import { CAPABILITIES, END_USER_CAPABILITIES } from '@helpdesk/api-spec/schemas/capabilities';
import { guardCommittedFiles } from '../__fixtures__/committed-files-guard.fixture.ts';

guardCommittedFiles();

type Operation = Record<string, unknown>;
type PathItem = Record<string, Operation | undefined>;

/** The generated operation object at `method path`, or undefined. */
function documented(path: string, method: string): Operation | undefined {
  const paths = buildOpenApiDocument()['paths'] as Record<string, PathItem>;
  return paths[path]?.[method];
}

const STAFF_ONLY_FIELDS: Array<[string, unknown]> = [
  ['role', 'admin'],
  ['ticket_scope', 'all'],
  ['chat_capacity', 10],
  ['organization_id', '3f2b8c1e-5d4a-4e6b-9a7c-1d2e3f4a5b6c'],
  ['tags', ['vip']],
];

describe('@ARCH-02a PATCH /users/me is the customer self-service operation', () => {
  it('@ARCH-02a @unit exists as updateCurrentUser, open to all audiences, naming user.update_self', () => {
    const operation = documented('/users/me', 'patch');
    expect(operation, 'PATCH /users/me must be in the generated document').toBeDefined();
    expect(operation).toMatchObject({
      operationId: 'updateCurrentUser',
      'x-audience': 'all',
      'x-capability': 'user.update_self',
      // An unsafe session operation: the cookie and the CSRF token (ADR 0008 section 5).
      security: [{ session: [], csrf: [] }],
    });
  });

  it('@ARCH-02a @unit has a request body of exactly name, locale and timezone, and no extras', () => {
    const operation = documented('/users/me', 'patch') as
      { requestBody?: { content?: Record<string, { schema?: unknown }> } } | undefined;
    expect(operation?.requestBody, 'PATCH /users/me must have a request body').toBeDefined();
    const found = (operations as ReadonlyArray<{ operationId: string }>).find(
      (o) => o.operationId === 'updateCurrentUser',
    ) as { body?: { safeParse(value: unknown): { success: boolean } } } | undefined;
    expect(found?.body, 'updateCurrentUser must be in operations.ts with a body').toBeDefined();
    expect(
      found?.body?.safeParse({ name: 'Tom', locale: 'en-GB', timezone: 'Europe/London' }).success,
    ).toBe(true);
    expect(found?.body?.safeParse({ name: 'Tom' }).success).toBe(true);
    expect(found?.body?.safeParse({ timezone: 'Europe/London' }).success).toBe(true);
    // The email cannot be changed in the MVP (WS-08).
    expect(found?.body?.safeParse({ email: 'tom@example.com' }).success).toBe(false);
  });

  it('@ARCH-02a @unit PATCH /users/{id} is staff only', () => {
    const operation = documented('/users/{id}', 'patch');
    expect(operation).toMatchObject({ operationId: 'updateUser', 'x-audience': 'staff' });
  });

  it('@ARCH-02a @unit user.update_self is a capability and an end-user capability', () => {
    expect(CAPABILITIES).toContain('user.update_self');
    expect(END_USER_CAPABILITIES).toContain('user.update_self');
  });

  it('@ARCH-02a @unit user.create_end_user is staff only: it is not an end-user capability', () => {
    expect(END_USER_CAPABILITIES).not.toContain('user.create_end_user');
    // Staff still hold it: createUser and updateUser name it.
    expect(CAPABILITIES).toContain('user.create_end_user');
  });

  it('@ARCH-02a @unit PATCH /users/me is the only user update open to all audiences', () => {
    const paths = buildOpenApiDocument()['paths'] as Record<string, PathItem>;
    const openToAll: string[] = [];
    for (const [path, item] of Object.entries(paths)) {
      for (const [method, operation] of Object.entries(item)) {
        if (operation?.['x-audience'] === 'all' && /\/users(\/|$)/.test(path)) {
          openToAll.push(`${method.toUpperCase()} ${path}`);
        }
      }
    }
    // A customer may read users (own scope) and edit themselves; nothing else under /users.
    expect(openToAll.filter((entry) => entry.startsWith('PATCH'))).toEqual(['PATCH /users/me']);
  });
});

describe('@ARCH-02a PATCH /users/me refuses staff-only fields through registerContract', () => {
  const apps: Array<ReturnType<typeof Fastify>> = [];
  afterEach(async () => {
    await Promise.all(apps.splice(0).map((app) => app.close()));
  });

  it.each(STAFF_ONLY_FIELDS)(
    '@ARCH-02a @api a body with %s is a 400 naming the field and the handler does not run',
    async (field, value) => {
      const app = Fastify();
      apps.push(app);
      const handler = vi.fn(async () => ({}));
      await registerContract(app, { updateCurrentUser: handler } as never);

      const response = await app.inject({
        method: 'PATCH',
        url: '/users/me',
        headers: { 'content-type': 'application/json' },
        payload: { name: 'Tom', [field]: value },
      });

      expect(response.statusCode).toBe(400);
      const body = response.json() as { errors: Array<{ field: string; code: string }> };
      expect(body.errors).toContainEqual(
        expect.objectContaining({ field, code: 'unrecognized_key' }),
      );
      expect(handler).not.toHaveBeenCalled();
    },
  );

  it('@ARCH-02a @api a body of name, locale and timezone reaches the handler, not updateUser', async () => {
    const app = Fastify();
    apps.push(app);
    const self = vi.fn(async () => ({}));
    const other = vi.fn(async () => ({}));
    await registerContract(app, { updateCurrentUser: self, updateUser: other } as never);

    await app.inject({
      method: 'PATCH',
      url: '/users/me',
      headers: { 'content-type': 'application/json' },
      payload: { name: 'Tom', locale: 'en-GB', timezone: 'Europe/London' },
    });

    // "me" is not a UUID, so if the request fell through to /users/{id} it would be a 400 there.
    expect(self).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
  });
});
