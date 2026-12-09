/**
 * @ARCH-02a Generated client builds (story #12): the typed client in `src/client/` compiles with
 * the shared strict TypeScript config and no errors.
 *
 * Interface assumption: the generator (`pnpm --filter @helpdesk/api-spec generate`) writes one or
 * more `.ts` files under `packages/api-spec/src/client/`. Nothing else about the client is assumed.
 * The check runs the real `tsc` (TypeScript 7) with `@helpdesk/typescript-config` (strict).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const packageRoot = fileURLToPath(new URL('../../', import.meta.url));
const clientDir = join(packageRoot, 'src', 'client');
const baseConfig = fileURLToPath(new URL('../../../typescript-config/base.json', import.meta.url));

function clientFiles(): string[] {
  try {
    return readdirSync(clientDir, { recursive: true, encoding: 'utf8' }).filter(
      (f) => f.endsWith('.ts') && !f.endsWith('.test.ts'),
    );
  } catch {
    return [];
  }
}

describe('@ARCH-02a Generated client builds', () => {
  it('@ARCH-02a @unit the client generated from the contract compiles under TypeScript 7 strict', () => {
    execFileSync('pnpm', ['--filter', '@helpdesk/api-spec', 'generate'], { stdio: 'pipe' });
    const files = clientFiles();
    expect(
      files,
      'generate should write .ts files to packages/api-spec/src/client/',
    ).not.toHaveLength(0);

    const dir = mkdtempSync(join(tmpdir(), 'api-spec-client-'));
    const tsconfig = join(dir, 'tsconfig.json');
    writeFileSync(
      tsconfig,
      JSON.stringify({
        extends: baseConfig,
        compilerOptions: { noEmit: true, rootDir: packageRoot },
        include: [join(clientDir, '**/*.ts')],
        exclude: [join(clientDir, '**/*.test.ts')],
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
