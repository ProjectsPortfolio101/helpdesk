// `pnpm --filter @helpdesk/api-spec generate`: builds openapi.json and the typed client from the
// Zod contract, lints the document, and writes both only when the lint is clean.
// ARCH-02a, ADR 0008 section 1. Output is formatted with the repo's Prettier config, so running it
// twice leaves the tree unchanged.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { lintSpec } from '../rules/lint-spec.ts';
import { buildClientSource } from './build-client.ts';
import { buildOpenApiDocument } from './build-openapi-document.ts';

const packageRoot = new URL('../../', import.meta.url);
const documentPath = fileURLToPath(new URL('openapi.json', packageRoot));
const clientDirectory = fileURLToPath(new URL('src/client/', packageRoot));
const clientPath = fileURLToPath(new URL('src/client/api-client.ts', packageRoot));

async function formatted(text: string, filepath: string): Promise<string> {
  const config = (await resolveConfig(filepath)) ?? {};
  return format(text, { ...config, filepath });
}

const document = buildOpenApiDocument();
const problems = lintSpec(document);
if (problems.length > 0) {
  for (const problem of problems) console.error(`spec lint: ${problem.message}`);
  console.error(`spec lint: ${problems.length} problem(s); nothing written.`);
  process.exitCode = 1;
} else {
  await writeFile(documentPath, await formatted(JSON.stringify(document), documentPath));
  await mkdir(clientDirectory, { recursive: true });
  await writeFile(clientPath, await formatted(buildClientSource(document), clientPath));
  console.log(
    'Wrote packages/api-spec/openapi.json and packages/api-spec/src/client/api-client.ts',
  );
}
