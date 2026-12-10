// Helpers that reach the generator without touching the committed files.
// ARCH-02a (#12), fix round 1. Contract under test (set by the architect):
//  - `src/generate/render-contract.ts` exports `renderContract(): Promise<{ openapiJson: string;
//    clientSource: string }>`: the lint-checked, Prettier-formatted bytes the CLI writes, built in
//    memory (formatting must use the committed files' paths, so the bytes equal the committed ones
//    when the contract has not changed). It throws when the spec lint finds a problem.
//  - `node src/generate/generate.cli.ts --out <dir>` writes `<dir>/openapi.json` and
//    `<dir>/api-client.ts` (the same bytes) and nothing else; without `--out` it writes the
//    committed files.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** What `renderContract()` returns. */
export interface RenderedContract {
  openapiJson: string;
  clientSource: string;
}

export const packageRoot = fileURLToPath(new URL('../../', import.meta.url));
export const committedDocumentPath = join(packageRoot, 'openapi.json');
export const committedClientPath = join(packageRoot, 'src', 'client', 'api-client.ts');

/**
 * Loads `renderContract` from `src/generate/render-contract.ts`. The path goes through a variable so
 * the test files typecheck before the module exists; the failure is then a clear runtime message.
 */
export async function renderContract(): Promise<RenderedContract> {
  const specifier = '../generate/render-contract.ts';
  let loaded: { renderContract?: () => Promise<RenderedContract> };
  try {
    loaded = (await import(/* @vite-ignore */ specifier)) as typeof loaded;
  } catch (error) {
    throw new Error(
      `src/generate/render-contract.ts must export renderContract(): ${String(error)}`,
      { cause: error },
    );
  }
  if (typeof loaded.renderContract !== 'function') {
    throw new Error('src/generate/render-contract.ts must export renderContract()');
  }
  return loaded.renderContract();
}

/** Runs the generator CLI with `--out <new temp dir>`; returns the directory and the CLI result. */
export function runGenerateCliToTempDir(): {
  dir: string;
  status: number | null;
  output: string;
} {
  const dir = mkdtempSync(join(tmpdir(), 'api-spec-generate-'));
  const result = spawnSync('node', ['src/generate/generate.cli.ts', '--out', dir], {
    cwd: packageRoot,
    encoding: 'utf8',
  });
  return { dir, status: result.status, output: result.stdout + result.stderr };
}

/** The text of a file, or `undefined` when it does not exist. */
export function readIfExists(path: string): string | undefined {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return undefined;
  }
}
