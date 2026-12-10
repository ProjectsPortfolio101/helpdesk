/**
 * @ARCH-02a The same schemas validate requests (story #12): a request that breaks the Zod schema
 * gets a 400 RFC 9457 problem naming the invalid field. No database: validation answers first.
 *
 * Interface assumptions (the architect keeps freedom over everything else):
 *  - `import { registerContract } from '@helpdesk/api-spec/fastify'`
 *      `(app: FastifyInstance, handlers: Record<operationId, (request, reply) => unknown>) => Promise<void>`
 *      Registers a route for each named contract operation (method, path, schemas from the contract),
 *      installs the Zod validator/serializer for the chosen type provider and the RFC 9457 error
 *      handler. Needs an `exports["./fastify"]` entry in package.json.
 *  - the contract has operationId `createTicket` for `POST /tickets` with a body field `requester_id`
 *    (uuid, PRD section 15 ticket table), and the route is mounted at the contract's path.
 *  - `fastify` is a dependency the architect adds (ADR 0008); the test builds its own instance.
 */
import Fastify from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerContract } from '@helpdesk/api-spec/fastify';
import { guardCommittedFiles } from '../__fixtures__/committed-files-guard.fixture.ts';

guardCommittedFiles();

describe('@ARCH-02a The same schemas validate requests', () => {
  const apps: Array<ReturnType<typeof Fastify>> = [];
  afterEach(async () => {
    await Promise.all(apps.splice(0).map((app) => app.close()));
  });

  it('@ARCH-02a @api a body that breaks the schema gets a 400 problem naming the invalid field', async () => {
    const app = Fastify();
    apps.push(app);
    const handler = vi.fn(async () => ({}));
    await registerContract(app, { createTicket: handler });

    const response = await app.inject({
      method: 'POST',
      url: '/tickets',
      headers: { 'content-type': 'application/json' },
      payload: { subject: 'Printer on fire', requester_id: 42 },
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers['content-type']).toMatch(/^application\/problem\+json/);
    const body = response.json() as {
      type: string;
      title: string;
      status: number;
      detail: string;
      errors: Array<{ field: string; code: string; message: string }>;
    };
    expect(body).toMatchObject({
      type: expect.any(String),
      title: expect.any(String),
      status: 400,
      detail: expect.any(String),
    });
    expect(body.errors.map((e) => e.field)).toContain('requester_id');
    for (const error of body.errors) {
      expect(error).toEqual({
        field: expect.any(String),
        code: expect.any(String),
        message: expect.any(String),
      });
    }
    // Validation answers before any handler work.
    expect(handler).not.toHaveBeenCalled();
  });
});
