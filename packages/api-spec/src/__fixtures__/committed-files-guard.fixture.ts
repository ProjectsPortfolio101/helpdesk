// Guard for the two generated files that are committed: openapi.json and src/client/api-client.ts.
// ARCH-02a (#12), fix round 1: a test that overwrote them once masked the drift scenario, because
// the drift test then compared a file with itself. Every api-spec test file calls
// `guardCommittedFiles()`; a meta test (committed-files-guard.test.ts) fails any file that does not.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll } from 'vitest';

/** The generated files that are committed, relative to `packages/api-spec/`. */
export const COMMITTED_FILES = ['openapi.json', 'src/client/api-client.ts'] as const;

const packageRoot = new URL('../../', import.meta.url);

/** SHA-256 of each committed generated file, keyed by its path relative to the package. */
export function hashCommittedFiles(root: URL = packageRoot): Record<string, string> {
  const hashes: Record<string, string> = {};
  for (const file of COMMITTED_FILES) {
    hashes[file] = createHash('sha256')
      .update(readFileSync(new URL(file, root)))
      .digest('hex');
  }
  return hashes;
}

/** The files whose hash differs between two snapshots (empty when nothing changed). */
export function changedFiles(
  before: Record<string, string>,
  after: Record<string, string>,
): string[] {
  return COMMITTED_FILES.filter((file) => before[file] !== after[file]);
}

/**
 * Registers a hook pair for the calling test file: hashes the committed generated files before the
 * file's tests run and fails after them if either changed. Call once at the top level of a test file.
 */
export function guardCommittedFiles(): void {
  let before: Record<string, string> = {};
  beforeAll(() => {
    before = hashCommittedFiles();
  });
  afterAll(() => {
    const changed = changedFiles(before, hashCommittedFiles());
    if (changed.length > 0) {
      throw new Error(
        `${changed.join(', ')} changed while the tests ran. Tests must write generated output ` +
          'to a temporary directory (generate.cli.ts --out <dir>), never to the committed files.',
      );
    }
  });
}
