/**
 * @ARCH-02a Generated client builds (story #12): the typed client the generator writes compiles
 * with the shared strict TypeScript config and no errors.
 *
 * Fix round 1: the generator runs with `--out <temp dir>` (see `__fixtures__/contract-renderer.fixture.ts`)
 * and the file it writes there is the one compiled, so this test never touches the committed client.
 * The check runs the real `tsc` (TypeScript 7) with `@helpdesk/typescript-config` (strict).
 */
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { guardCommittedFiles } from '../__fixtures__/committed-files-guard.fixture.ts';
import {
  packageRoot,
  readIfExists,
  runGenerateCliToTempDir,
} from '../__fixtures__/contract-renderer.fixture.ts';

guardCommittedFiles();

const baseConfig = fileURLToPath(new URL('../../../typescript-config/base.json', import.meta.url));

describe('@ARCH-02a Generated client builds', () => {
  it('@ARCH-02a @unit the client generated from the contract compiles under TypeScript 7 strict', () => {
    const { dir, status, output } = runGenerateCliToTempDir();
    expect(status, output).toBe(0);
    const clientPath = join(dir, 'api-client.ts');
    expect(
      readIfExists(clientPath),
      `generate --out ${dir} must write api-client.ts there`,
    ).toBeDefined();

    const tsconfig = join(dir, 'tsconfig.json');
    writeFileSync(
      tsconfig,
      JSON.stringify({
        extends: baseConfig,
        compilerOptions: { noEmit: true, rootDir: dir },
        include: [clientPath],
      }),
    );
    const result = spawnSync('pnpm', ['exec', 'tsc', '--noEmit', '-p', tsconfig], {
      cwd: packageRoot,
      encoding: 'utf8',
    });
    expect(result.stdout + result.stderr).toBe('');
    expect(result.status).toBe(0);
  });
});
