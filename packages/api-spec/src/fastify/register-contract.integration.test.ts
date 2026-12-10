/**
 * @ARCH-02a registerContract behaviour beyond the 400 scenario (story #12, code review finding 4):
 * 428 for a missing If-Match, unrecognized_key on a request body, response stripping, a 500 problem
 * when a response breaks its schema, and a clear error for an unknown operationId.
 * In-process Fastify, no database: validation and serialisation answer first.
 */
import Fastify from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerContract } from '@helpdesk/api-spec/fastify';
import { ProblemError } from '@helpdesk/api-spec/problems';
import { guardCommittedFiles } from '../__fixtures__/committed-files-guard.fixture.ts';

guardCommittedFiles();

const TICKET_ID = '3f2b8c1e-5d4a-4e6b-9a7c-1d2e3f4a5b6c';
const REQUESTER_ID = '9b1d7a52-0c3e-4f8a-8d6b-2e4f6a8c0e1d';

interface ProblemJson {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance?: string;
  errors?: Array<{ field: string; code: string; message: string }>;
}

/** The response body as an RFC 9457 problem. */
function problemOf(response: { body: string }): ProblemJson {
  return JSON.parse(response.body) as ProblemJson;
}

describe('@ARCH-02a registerContract enforces the contract on every route', () => {
  const apps: Array<ReturnType<typeof Fastify>> = [];
  afterEach(async () => {
    await Promise.all(apps.splice(0).map((app) => app.close()));
  });
  const newApp = (): ReturnType<typeof Fastify> => {
    const app = Fastify();
    apps.push(app);
    return app;
  };

  it('@ARCH-02a @api a PATCH /tickets/{id} without If-Match gets a 428 problem and the handler does not run', async () => {
    const app = newApp();
    const handler = vi.fn(async () => ({}));
    await registerContract(app, { updateTicket: handler });

    const response = await app.inject({
      method: 'PATCH',
      url: `/tickets/${TICKET_ID}`,
      headers: { 'content-type': 'application/json' },
      payload: { subject: 'New subject' },
    });

    expect(response.statusCode).toBe(428);
    expect(response.headers['content-type']).toMatch(/^application\/problem\+json/);
    const body = problemOf(response);
    expect(body).toMatchObject({
      status: 428,
      type: expect.any(String),
      title: expect.any(String),
    });
    expect(body.errors?.map((e) => e.field)).toEqual(['if-match']);
    expect(handler).not.toHaveBeenCalled();
  });

  it('@ARCH-02a @api a body with a key outside the contract gets a 400 problem naming it as unrecognized_key', async () => {
    const app = newApp();
    const handler = vi.fn(async () => ({}));
    await registerContract(app, { createTicket: handler });

    const response = await app.inject({
      method: 'POST',
      url: '/tickets',
      headers: { 'content-type': 'application/json' },
      payload: {
        subject: 'Printer on fire',
        requester_id: REQUESTER_ID,
        priority_override: 'urgent',
      },
    });

    expect(response.statusCode).toBe(400);
    expect(problemOf(response).errors).toContainEqual({
      field: 'priority_override',
      code: 'unrecognized_key',
      message: expect.any(String),
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it('@ARCH-02a @api a field outside the contract never leaves the API (response stripping)', async () => {
    const app = newApp();
    await registerContract(app, {
      getHealth: async () => ({ status: 'ok', internal_note: 'do not leak' }),
    });

    const response = await app.inject({ method: 'GET', url: '/healthz' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });
    expect(response.body).not.toContain('do not leak');
  });

  it('@ARCH-02a @api a response that breaks its schema is a 500 problem that says nothing about the cause', async () => {
    const app = newApp();
    await registerContract(app, { getHealth: async () => ({ status: 'degraded-secret-detail' }) });

    const response = await app.inject({ method: 'GET', url: '/healthz' });

    expect(response.statusCode).toBe(500);
    expect(response.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(problemOf(response)).toMatchObject({ status: 500, type: expect.any(String) });
    expect(response.body).not.toContain('degraded-secret-detail');
  });

  it('@ARCH-02a @unit registering an operationId that is not in the contract fails and names it', async () => {
    const app = newApp();
    // Wrapped so both a synchronous throw and a rejected promise count as "fails".
    const register = async (): Promise<void> => {
      await registerContract(app, { notInTheContract: async () => ({}) } as never);
    };

    await expect(register()).rejects.toThrow(/notInTheContract/);
  });

  // Security review M3: the 412 carries a whole ticket, so it must go through its declared schema.
  const staleTicket = {
    id: TICKET_ID,
    number: 101,
    subject: 'Printer on fire',
    status: 'open',
    priority: null,
    type: null,
    due_at: null,
    requester_id: REQUESTER_ID,
    submitter_id: null,
    assignee_id: null,
    group_id: null,
    organization_id: null,
    channel: 'portal',
    tags: [],
    custom_fields: [],
    locale: null,
    follow_up_of_id: null,
    is_demo: false,
    created_at: '2026-12-10T09:00:00.000Z',
    updated_at: '2026-12-10T09:30:00.000Z',
    solved_at: null,
    closed_at: null,
  };
  const staleRequest = {
    method: 'PATCH' as const,
    url: `/tickets/${TICKET_ID}`,
    headers: { 'content-type': 'application/json', 'if-match': '"v1"' },
    payload: { subject: 'New subject' },
  };

  it('@ARCH-02a @api a 412 keeps the declared ticket but drops every field outside StaleTicketProblem', async () => {
    const app = newApp();
    await registerContract(app, {
      updateTicket: async () => {
        throw new ProblemError('precondition_failed', 'The ticket changed.', {
          extensions: {
            ticket: { ...staleTicket, tenant_id: 'tenant-a-secret', internal_flag: 'x' },
            tenant_id: 'tenant-a-secret',
            internal_flag: 'x',
          },
        });
      },
    });

    const response = await app.inject(staleRequest);

    expect(response.statusCode).toBe(412);
    expect(response.headers['content-type']).toMatch(/^application\/problem\+json/);
    const body = response.json() as Record<string, unknown>;
    expect(body).toMatchObject({ status: 412, ticket: { id: TICKET_ID, number: 101 } });
    expect(body).not.toHaveProperty('tenant_id');
    expect(body).not.toHaveProperty('internal_flag');
    expect(body['ticket']).not.toHaveProperty('tenant_id');
    expect(body['ticket']).not.toHaveProperty('internal_flag');
    expect(response.body).not.toContain('tenant-a-secret');
  });

  it('@ARCH-02a @api a 412 whose ticket breaks StaleTicketProblem is a generic 500 that leaks nothing', async () => {
    const app = newApp();
    await registerContract(app, {
      updateTicket: async () => {
        throw new ProblemError('precondition_failed', 'The ticket changed.', {
          extensions: { ticket: { id: TICKET_ID, tenant_id: 'tenant-a-secret' } },
        });
      },
    });

    const response = await app.inject(staleRequest);

    expect(response.statusCode).toBe(500);
    expect(response.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(problemOf(response)).toMatchObject({ status: 500 });
    expect(response.body).not.toContain('tenant-a-secret');
  });

  it('@ARCH-02a @api an error with no declared schema keeps only the RFC 9457 members and errors', async () => {
    const app = newApp();
    await registerContract(app, {
      // createTicket declares no problem schema for 422.
      createTicket: async () => {
        throw new ProblemError('unprocessable', 'The ticket breaks a rule.', {
          errors: [{ field: 'subject', code: 'too_long', message: 'Too long' }],
          extensions: { tenant_id: 'tenant-a-secret', internal_flag: 'x', ticket: staleTicket },
        });
      },
    });

    const response = await app.inject({
      method: 'POST',
      url: '/tickets',
      headers: { 'content-type': 'application/json' },
      payload: {
        subject: 'Printer on fire',
        requester_id: REQUESTER_ID,
        comment: { body_md: 'Hello' },
      },
    });

    expect(response.statusCode).toBe(422);
    const body = response.json() as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(
      ['detail', 'errors', 'instance', 'status', 'title', 'type'].sort(),
    );
    expect(body['errors']).toEqual([{ field: 'subject', code: 'too_long', message: 'Too long' }]);
    expect(response.body).not.toContain('tenant-a-secret');
  });
});
