/**
 * @ARCH-02a generation and drift scenarios (story #12): the OpenAPI document is generated from the
 * Zod contract and committed, and any difference between the two fails `pnpm verify`.
 *
 * Interface assumptions (the architect keeps freedom over everything else):
 *  - `import { buildOpenApiDocument } from '@helpdesk/api-spec/generate'`
 *      `() => Record<string, unknown>`: builds the OpenAPI 3.1 document in memory from the Zod
 *      contract, with no file writes. Needs an `exports["./generate"]` entry in package.json.
 *  - package.json script `generate` (`pnpm --filter @helpdesk/api-spec generate`) writes
 *    `packages/api-spec/openapi.json` (the committed file) as JSON.
 * Validator: @apidevtools/swagger-parser (validates OpenAPI 3.1 against the official schema).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import SwaggerParser from '@apidevtools/swagger-parser';
import { describe, expect, it } from 'vitest';
import { buildOpenApiDocument } from '@helpdesk/api-spec/generate';

const packageRoot = new URL('../../', import.meta.url);
const committedPath = new URL('openapi.json', packageRoot);

function readCommitted(): Record<string, unknown> {
  return JSON.parse(readFileSync(committedPath, 'utf8')) as Record<string, unknown>;
}

/**
 * The drift check as CI runs it: throws, naming the out-of-date file and the command to fix it,
 * when the committed document differs from the freshly generated one.
 */
function assertNoDrift(committed: unknown, generated: unknown): void {
  if (!isDeepStrictEqual(committed, generated)) {
    throw new Error(
      'packages/api-spec/openapi.json is out of date with the Zod contract. ' +
        'Run `pnpm --filter @helpdesk/api-spec generate` and commit the result.',
    );
  }
}

describe('@ARCH-02a OpenAPI is generated from the contract, never hand-written', () => {
  it('@ARCH-02a @unit builds a valid OpenAPI 3.1 document from the Zod schemas', async () => {
    const doc = buildOpenApiDocument();
    expect(doc['openapi']).toMatch(/^3\.1\.\d+$/);
    // validate() throws with the validator's message when the document breaks the 3.1 schema.
    await expect(SwaggerParser.validate(structuredClone(doc) as never)).resolves.toBeDefined();
  });

  it('@ARCH-02a @unit the generate command writes a valid openapi.json that matches the contract', async () => {
    execFileSync('pnpm', ['--filter', '@helpdesk/api-spec', 'generate'], { stdio: 'pipe' });
    const written = readCommitted();
    expect(written['openapi']).toMatch(/^3\.1\.\d+$/);
    await expect(SwaggerParser.validate(structuredClone(written) as never)).resolves.toBeDefined();
    assertNoDrift(written, buildOpenApiDocument());
  });
});

describe('@ARCH-02a Contract drift fails CI', () => {
  it('@ARCH-02a @unit the committed openapi.json equals the regenerated document', () => {
    assertNoDrift(readCommitted(), buildOpenApiDocument());
  });

  it('@ARCH-02a @unit a document that differs from the contract is reported, naming the file and the fix', () => {
    // Proves the check above can fail: a stale document must throw with the actionable message.
    const stale = buildOpenApiDocument();
    stale['info'] = { ...(stale['info'] as object), title: 'Hand edited title' };
    expect(() => assertNoDrift(stale, buildOpenApiDocument())).toThrow(
      /packages\/api-spec\/openapi\.json.*generate/s,
    );
  });
});
