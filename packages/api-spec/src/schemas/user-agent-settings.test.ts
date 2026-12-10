/**
 * @ARCH-02a Staff user updates are split three ways (security review H1, ADR 0008 section 15 rule 18):
 * `PATCH /users/me` (self service, see user-self-service.test.ts), `PATCH /users/{id}` (`updateUser`,
 * profile fields only, capability user.create_end_user) and `PATCH /users/{id}/agent_settings`
 * (`updateAgentSettings`, role, ticket_scope, chat_capacity, capability user.manage_agents).
 *
 * Names fixed by this file: operationId `updateAgentSettings`, body schema `UpdateAgentSettingsRequest`
 * (strict, at least one of role, ticket_scope, chat_capacity 0..100).
 */
import Fastify from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildOpenApiDocument } from '@helpdesk/api-spec/generate';
import { registerContract } from '@helpdesk/api-spec/fastify';
import { guardCommittedFiles } from '../__fixtures__/committed-files-guard.fixture.ts';

guardCommittedFiles();

type Operation = Record<string, unknown>;
type PathItem = Record<string, Operation | undefined>;

const USER_ID = '3f2b8c1e-5d4a-4e6b-9a7c-1d2e3f4a5b6c';
const ORG_ID = '7a1c9d2e-4b3f-4c5d-8e6f-0a1b2c3d4e5f';

const apps: Array<ReturnType<typeof Fastify>> = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

/** Builds an app with the given handlers and sends one PATCH with a JSON body. */
async function patch(
  url: string,
  payload: unknown,
  handlers: Record<string, ReturnType<typeof vi.fn>>,
) {
  const app = Fastify();
  apps.push(app);
  await registerContract(app, handlers as never);
  return app.inject({
    method: 'PATCH',
    url,
    headers: { 'content-type': 'application/json' },
    payload: payload as object,
  });
}

describe('@ARCH-02a PATCH /users/{id} (updateUser) is trimmed to profile fields', () => {
  it.each([
    ['role', 'admin'],
    ['ticket_scope', 'all'],
    ['chat_capacity', 10],
  ])(
    '@ARCH-02a @api a body with %s is a 400 unrecognized_key and the handler does not run',
    async (field, value) => {
      const handler = vi.fn(async () => ({}));
      const response = await patch(
        `/users/${USER_ID}`,
        { name: 'Tom', [field]: value },
        { updateUser: handler },
      );
      expect(response.statusCode).toBe(400);
      const body = response.json() as { errors: Array<{ field: string; code: string }> };
      expect(body.errors).toContainEqual(
        expect.objectContaining({ field, code: 'unrecognized_key' }),
      );
      expect(handler).not.toHaveBeenCalled();
    },
  );

  it('@ARCH-02a @api a body of name and organization_id reaches the handler', async () => {
    const handler = vi.fn(async () => ({}));
    await patch(
      `/users/${USER_ID}`,
      { name: 'Tom', organization_id: ORG_ID },
      { updateUser: handler },
    );
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('@ARCH-02a PATCH /users/{id}/agent_settings (updateAgentSettings)', () => {
  it('@ARCH-02a @unit is documented as staff only with capability user.manage_agents', () => {
    const paths = buildOpenApiDocument()['paths'] as Record<string, PathItem>;
    const operation = paths['/users/{id}/agent_settings']?.['patch'];
    expect(
      operation,
      'PATCH /users/{id}/agent_settings must be in the generated document',
    ).toBeDefined();
    expect(operation).toMatchObject({
      operationId: 'updateAgentSettings',
      'x-audience': 'staff',
      'x-capability': 'user.manage_agents',
    });
  });

  it.each([
    ['an empty body', {}],
    ['chat_capacity 101', { chat_capacity: 101 }],
    ['chat_capacity -1', { chat_capacity: -1 }],
    ['an unknown key', { role: 'agent', name: 'Tom' }],
  ])('@ARCH-02a @api %s is a 400 and the handler does not run', async (_label, payload) => {
    const handler = vi.fn(async () => ({}));
    const response = await patch(`/users/${USER_ID}/agent_settings`, payload, {
      updateAgentSettings: handler,
    });
    expect(response.statusCode).toBe(400);
    expect(handler).not.toHaveBeenCalled();
  });

  it('@ARCH-02a @api a valid body reaches updateAgentSettings, not updateUser', async () => {
    const settings = vi.fn(async () => ({}));
    const profile = vi.fn(async () => ({}));
    await patch(
      `/users/${USER_ID}/agent_settings`,
      { role: 'agent', ticket_scope: 'all', chat_capacity: 100 },
      { updateAgentSettings: settings, updateUser: profile },
    );
    expect(settings).toHaveBeenCalledTimes(1);
    expect(profile).not.toHaveBeenCalled();
  });
});

describe('@ARCH-02a every PATCH under /users other than /users/me is staff only', () => {
  it('@ARCH-02a @unit lists exactly updateUser and updateAgentSettings, both staff', () => {
    const paths = buildOpenApiDocument()['paths'] as Record<string, PathItem>;
    const found: Array<{ key: string; audience: unknown }> = [];
    for (const [path, item] of Object.entries(paths)) {
      if (!/^\/users(\/|$)/.test(path) || path === '/users/me') continue;
      const operation = item['patch'];
      if (operation) {
        found.push({
          key: `${path} ${String(operation['operationId'])}`,
          audience: operation['x-audience'],
        });
      }
    }
    expect(found.map((f) => f.key).sort()).toEqual([
      '/users/{id} updateUser',
      '/users/{id}/agent_settings updateAgentSettings',
    ]);
    expect(found.every((f) => f.audience === 'staff')).toBe(true);
  });
});
