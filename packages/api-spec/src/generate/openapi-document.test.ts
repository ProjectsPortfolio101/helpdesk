/**
 * @ARCH-02a generation and drift scenarios (story #12): the OpenAPI document and the typed client
 * are generated from the Zod contract and committed, and any difference between the committed
 * files and a fresh render fails `pnpm verify`.
 *
 * Fix round 1: no test here writes to the committed files. The generate command is run with
 * `--out <temp dir>`, and the drift test compares the committed bytes with an in-memory render
 * (`renderContract()`, see `__fixtures__/contract-renderer.fixture.ts` for the contract).
 *
 * Other interface assumptions:
 *  - `import { buildOpenApiDocument } from '@helpdesk/api-spec/generate'`
 *      `() => Record<string, unknown>`: builds the OpenAPI 3.1 document in memory, no file writes.
 * Validator: @apidevtools/swagger-parser (validates OpenAPI 3.1 against the official schema).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import SwaggerParser from '@apidevtools/swagger-parser';
import { describe, expect, it } from 'vitest';
import { buildOpenApiDocument } from '@helpdesk/api-spec/generate';
import { guardCommittedFiles } from '../__fixtures__/committed-files-guard.fixture.ts';
import {
  committedClientPath,
  committedDocumentPath,
  readIfExists,
  renderContract,
  runGenerateCliToTempDir,
} from '../__fixtures__/contract-renderer.fixture.ts';

guardCommittedFiles();

/**
 * The drift check as CI runs it: throws, naming the out-of-date file and the command to fix it,
 * when the committed bytes differ from the freshly rendered bytes.
 */
function assertNoDrift(file: string, committed: string, fresh: string): void {
  if (committed !== fresh) {
    throw new Error(
      `${file} is out of date with the Zod contract. ` +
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

  it('@ARCH-02a @unit the generate command writes a valid openapi.json to the --out directory', async () => {
    const { dir, status, output } = runGenerateCliToTempDir();
    expect(status, output).toBe(0);
    const written = readIfExists(join(dir, 'openapi.json'));
    expect(written, `generate --out ${dir} must write openapi.json there`).toBeDefined();
    const document = JSON.parse(written ?? '{}') as Record<string, unknown>;
    expect(document['openapi']).toMatch(/^3\.1\.\d+$/);
    await expect(SwaggerParser.validate(structuredClone(document) as never)).resolves.toBeDefined();
    expect(document).toEqual(buildOpenApiDocument());
  });

  it('@ARCH-02a @unit the generate command and renderContract() produce the same bytes', async () => {
    const { dir, status, output } = runGenerateCliToTempDir();
    expect(status, output).toBe(0);
    const rendered = await renderContract();
    expect(readIfExists(join(dir, 'openapi.json'))).toBe(rendered.openapiJson);
    expect(readIfExists(join(dir, 'api-client.ts'))).toBe(rendered.clientSource);
  });
});

describe('@ARCH-02a Contract drift fails CI', () => {
  it('@ARCH-02a @unit the committed openapi.json is byte-identical to a fresh render', async () => {
    const fresh = await renderContract();
    assertNoDrift(
      'packages/api-spec/openapi.json',
      readFileSync(committedDocumentPath, 'utf8'),
      fresh.openapiJson,
    );
  });

  it('@ARCH-02a @unit the committed src/client/api-client.ts is byte-identical to a fresh render', async () => {
    const fresh = await renderContract();
    assertNoDrift(
      'packages/api-spec/src/client/api-client.ts',
      readFileSync(committedClientPath, 'utf8'),
      fresh.clientSource,
    );
  });

  it('@ARCH-02a @unit a stale file is reported, naming the file and the fix', () => {
    // Proves the check above can fail: a stale file must throw with the actionable message.
    const committed = readFileSync(committedDocumentPath, 'utf8');
    expect(() =>
      assertNoDrift('packages/api-spec/openapi.json', `${committed} `, committed),
    ).toThrow(/packages\/api-spec\/openapi\.json.*pnpm --filter @helpdesk\/api-spec generate/s);
    expect(() =>
      assertNoDrift(
        'packages/api-spec/src/client/api-client.ts',
        '// stale',
        readFileSync(committedClientPath, 'utf8'),
      ),
    ).toThrow(/packages\/api-spec\/src\/client\/api-client\.ts/);
  });
});
