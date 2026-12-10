/**
 * @ARCH-02a Security review round 2: S1 (an admin must not be able to set role owner or end_user
 * through `updateAgentSettings`) and N1 (`PATCH /users/me` text fields are validated: no control
 * characters in `name`, an IANA zone in `timezone`, a BCP 47 tag in `locale`; null still clears the
 * last two). Contract only: the handler must not run on a 400.
 */
import Fastify from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildOpenApiDocument } from '@helpdesk/api-spec/generate';
import { registerContract } from '@helpdesk/api-spec/fastify';
import { guardCommittedFiles } from '../__fixtures__/committed-files-guard.fixture.ts';

guardCommittedFiles();

const USER_ID = '3f2b8c1e-5d4a-4e6b-9a7c-1d2e3f4a5b6c';

const apps: Array<ReturnType<typeof Fastify>> = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

/** Sends one PATCH with a JSON body to an app that has only `handlers` registered. */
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

describe('@ARCH-02a S1 updateAgentSettings.role accepts only agent and admin', () => {
  it.each(['owner', 'end_user'])(
    '@ARCH-02a @api role %s is a 400 and the handler does not run',
    async (role) => {
      const handler = vi.fn(async () => ({}));
      const response = await patch(
        `/users/${USER_ID}/agent_settings`,
        { role },
        { updateAgentSettings: handler },
      );
      expect(response.statusCode).toBe(400);
      expect(handler).not.toHaveBeenCalled();
    },
  );

  it.each(['agent', 'admin'])('@ARCH-02a @api role %s reaches the handler', async (role) => {
    const handler = vi.fn(async () => ({}));
    await patch(`/users/${USER_ID}/agent_settings`, { role }, { updateAgentSettings: handler });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('@ARCH-02a @unit the generated UpdateAgentSettingsRequest.role enum is exactly agent, admin', () => {
    type Schema = { properties?: Record<string, { enum?: string[]; $ref?: string }> };
    const schemas = (buildOpenApiDocument()['components'] as { schemas: Record<string, Schema> })
      .schemas;
    let role = schemas['UpdateAgentSettingsRequest']?.properties?.['role'];
    expect(role, 'UpdateAgentSettingsRequest.role must be documented').toBeDefined();
    if (role?.$ref !== undefined) {
      role = schemas[role.$ref.split('/').pop() as string] as unknown as typeof role;
    }
    expect(role?.enum).toEqual(['agent', 'admin']);
  });
});

describe('@ARCH-02a N1 PATCH /users/me validates its text fields', () => {
  const bad: Array<[string, Record<string, unknown>]> = [
    ['name with NUL', { name: 'Tom\u0000' }],
    ['name with newline', { name: 'Tom\nSmith' }],
    ['name with ESC', { name: 'Tom\u001bSmith' }],
    ['name with DEL', { name: 'Tom\u007fSmith' }],
    ['timezone Mars/Olympus', { timezone: 'Mars/Olympus' }],
    ['timezone with SQL text', { timezone: "'; drop" }],
    ['locale en_GB!', { locale: 'en_GB!' }],
    ['locale of 40 characters', { locale: 'a'.repeat(40) }],
  ];

  it.each(bad)('@ARCH-02a @api %s is a 400 and the handler does not run', async (_l, payload) => {
    const handler = vi.fn(async () => ({}));
    const response = await patch('/users/me', payload, { updateCurrentUser: handler });
    expect(response.statusCode).toBe(400);
    expect(handler).not.toHaveBeenCalled();
  });

  const good: Array<[string, Record<string, unknown>]> = [
    ['a plain name', { name: 'Tom Smith' }],
    ['timezone Europe/London', { timezone: 'Europe/London' }],
    ['timezone UTC', { timezone: 'UTC' }],
    ['locale en', { locale: 'en' }],
    ['locale en-GB', { locale: 'en-GB' }],
    ['locale pt-BR', { locale: 'pt-BR' }],
    ['null locale and timezone (clears them)', { locale: null, timezone: null }],
  ];

  it.each(good)('@ARCH-02a @api %s reaches the handler', async (_l, payload) => {
    const handler = vi.fn(async () => ({}));
    const response = await patch('/users/me', payload, { updateCurrentUser: handler });
    expect(response.statusCode).not.toBe(400);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
