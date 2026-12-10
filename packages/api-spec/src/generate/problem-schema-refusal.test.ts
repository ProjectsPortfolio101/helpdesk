/**
 * @ARCH-02a Security review round 2, N5: the generator refuses an operation whose declared problem
 * schema (`problemSchemas[status]`) is a `z.looseObject`, because a loose schema would pass unknown
 * fields (for example a leaked value) through to the client. Same throwaway-operation approach as
 * contract-refusals.test.ts; the real contract is untouched.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { guardCommittedFiles } from '../__fixtures__/committed-files-guard.fixture.ts';

guardCommittedFiles();

/** Builds the document with the real operations plus one fixture operation declaring `problem`. */
async function buildWithProblem(
  problem: (z: typeof import('zod').z) => import('zod').ZodType,
): Promise<unknown> {
  vi.resetModules();
  vi.doMock('../schemas/operations.ts', async (importOriginal) => {
    const original = await importOriginal<typeof import('../schemas/operations.ts')>();
    const { z } = await import('zod');
    const { defineOperation } = await import('../schemas/operation.ts');
    const { named } = await import('../schemas/registry.ts');
    const bad = defineOperation({
      operationId: 'getFixtureLooseProblem',
      method: 'GET',
      path: '/fixture_loose_problem',
      tag: 'Fixture',
      summary: 'A fixture whose 409 problem schema is loose',
      access: { kind: 'session', capability: 'ticket.read' },
      responses: {
        200: { description: 'ok', schema: named('FixtureLooseOk', z.object({ id: z.string() })) },
      },
      errors: [409],
      problemSchemas: { 409: named('FixtureProblem', problem(z)) },
    });
    return { ...original, operations: [...original.operations, bad] };
  });
  const { buildOpenApiDocument } = await import('./build-openapi-document.ts');
  return buildOpenApiDocument();
}

describe('@ARCH-02a the generator refuses a loose declared problem schema', () => {
  afterEach(() => {
    vi.doUnmock('../schemas/operations.ts');
    vi.resetModules();
  });

  it('@ARCH-02a @unit builds when the declared problem schema is a strict object (baseline)', async () => {
    const document = await buildWithProblem((z) =>
      z.strictObject({ type: z.string(), title: z.string(), status: z.number() }),
    );
    expect(document).toHaveProperty(['paths', '/fixture_loose_problem', 'get', 'operationId']);
  });

  it('@ARCH-02a @unit refuses a z.looseObject problem schema, naming the operationId and the status', async () => {
    await expect(
      buildWithProblem((z) => z.looseObject({ type: z.string(), title: z.string() })),
    ).rejects.toThrow(/getFixtureLooseProblem.*409|409.*getFixtureLooseProblem/s);
  });
});
