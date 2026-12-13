// Helper for the INFRA-03 lint tests: runs the real root ESLint config over code as if it lived at a
// given repo path. Serves INFRA-03 (boundary rules, package rules, tenant-safety rules).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint, type Linter } from 'eslint';

/** Absolute path of the repository root (three levels up from this file). */
export const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

let eslint: ESLint | undefined;

/**
 * Lints `source` with the repository's own `eslint.config.js`, pretending the file sits at
 * `repoPath` (for example `apps/web/src/app/page.tsx`). The file does not have to exist: the path
 * only decides which override blocks of the config apply, so this proves the config, not a copy.
 *
 * @param repoPath repo-relative path with forward slashes.
 * @param source the code to lint.
 * @returns every message ESLint reports, with `ruleId` and `severity` (2 = error).
 */
export async function lintAs(repoPath: string, source: string): Promise<Linter.LintMessage[]> {
  eslint ??= new ESLint({ cwd: REPO_ROOT });
  const [result] = await eslint.lintText(source, { filePath: join(REPO_ROOT, repoPath) });
  return result?.messages ?? [];
}

/**
 * Reads a violation fixture from `packages/eslint-config/fixtures/<name>.ts.txt`. The `.txt`
 * extension keeps Oxlint, ESLint, Prettier and tsc from treating the deliberate violation as
 * real code in the repository.
 *
 * @param name file name without the `.ts.txt` suffix.
 */
export function readFixture(name: string): string {
  return readFileSync(join(REPO_ROOT, 'packages/eslint-config/fixtures', `${name}.ts.txt`), 'utf8');
}

/** The rule ids of the error-level messages, in order, for readable assertions. */
export function errorRuleIds(messages: readonly Linter.LintMessage[]): string[] {
  return messages.filter((m) => m.severity === 2).map((m) => m.ruleId ?? '(parse error)');
}
