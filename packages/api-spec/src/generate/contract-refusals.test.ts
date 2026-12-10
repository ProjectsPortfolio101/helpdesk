/**
 * @ARCH-02a The generator refuses a contract that breaks a rule the spec lint cannot see (story #12,
 * ADR 0008): a request object that accepts unknown keys, a visitor-token operation outside
 * `/chat/sessions`, and `audience: 'all'` with a staff-only capability. Each case adds one bad
 * operation to the real contract (the operations module is mocked) and expects a clear error that
 * names the operation or schema.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { guardCommittedFiles } from '../__fixtures__/committed-files-guard.fixture.ts';

guardCommittedFiles();

type BadOperation = (modules: {
  z: typeof import('zod').z;
  defineOperation: typeof import('../schemas/operation.ts').defineOperation;
  named: typeof import('../schemas/registry.ts').named;
}) => unknown;

/** Builds the document with the real operations plus the operation `makeBad` returns. */
async function buildWith(makeBad: BadOperation): Promise<unknown> {
  vi.resetModules();
  vi.doMock('../schemas/operations.ts', async (importOriginal) => {
    const original = await importOriginal<typeof import('../schemas/operations.ts')>();
    const { z } = await import('zod');
    const { defineOperation } = await import('../schemas/operation.ts');
    const { named } = await import('../schemas/registry.ts');
    return {
      ...original,
      operations: [...original.operations, makeBad({ z, defineOperation, named })],
    };
  });
  const { buildOpenApiDocument } = await import('./build-openapi-document.ts');
  return buildOpenApiDocument();
}

describe('@ARCH-02a the generator refuses a contract that breaks its rules', () => {
  afterEach(() => {
    vi.doUnmock('../schemas/operations.ts');
    vi.resetModules();
  });

  it('@ARCH-02a @unit builds when the extra operation is well formed (baseline for the refusals)', async () => {
    const document = await buildWith(({ z, defineOperation, named }) =>
      defineOperation({
        operationId: 'getFixtureThing',
        method: 'GET',
        path: '/fixture_things',
        tag: 'Fixture',
        summary: 'A well formed fixture operation',
        access: { kind: 'session', capability: 'ticket.read' },
        responses: {
          200: {
            description: 'ok',
            schema: named('FixtureThingResponse', z.object({ id: z.string() })),
          },
        },
      }),
    );
    expect(document).toHaveProperty(['paths', '/fixture_things', 'get', 'operationId']);
  });

  it('@ARCH-02a @unit refuses a request body object that accepts unknown keys, naming the schema', async () => {
    await expect(
      buildWith(({ z, defineOperation, named }) =>
        defineOperation({
          operationId: 'createFixtureThing',
          method: 'POST',
          path: '/fixture_things',
          tag: 'Fixture',
          summary: 'A fixture with a loose request body',
          access: { kind: 'session', capability: 'ticket.create' },
          body: named('FixtureLooseBody', z.object({ name: z.string() })),
          responses: {
            201: {
              description: 'ok',
              schema: named('FixtureCreated', z.object({ id: z.string() })),
            },
          },
        }),
      ),
    ).rejects.toThrow(/FixtureLooseBody.*unknown keys/s);
  });

  it('@ARCH-02a @unit refuses a visitor_token operation outside /chat/sessions, naming the operation', async () => {
    await expect(
      buildWith(({ z, defineOperation, named }) =>
        defineOperation({
          operationId: 'getFixtureVisitorThing',
          method: 'GET',
          path: '/fixture_visitor',
          tag: 'Fixture',
          summary: 'A visitor operation in the wrong place',
          access: { kind: 'visitor_token', capability: 'ticket.read' },
          responses: {
            200: {
              description: 'ok',
              schema: named('FixtureVisitorResponse', z.object({ id: z.string() })),
            },
          },
        }),
      ),
    ).rejects.toThrow(/getFixtureVisitorThing.*\/chat\/sessions/s);
  });

  it("@ARCH-02a @unit refuses audience 'all' with a staff-only capability, naming the operation", async () => {
    await expect(
      buildWith(({ z, defineOperation, named }) =>
        defineOperation({
          operationId: 'getFixtureCustomerThing',
          method: 'GET',
          path: '/fixture_customer',
          tag: 'Fixture',
          summary: 'A customer operation with a staff capability',
          access: { kind: 'session', capability: 'ticket.update', audience: 'all' },
          responses: {
            200: {
              description: 'ok',
              schema: named('FixtureCustomerResponse', z.object({ id: z.string() })),
            },
          },
        }),
      ),
    ).rejects.toThrow(/getFixtureCustomerThing.*END_USER_CAPABILITIES/s);
  });
});
