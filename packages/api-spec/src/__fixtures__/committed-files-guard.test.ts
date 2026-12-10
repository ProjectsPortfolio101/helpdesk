/**
 * @ARCH-02a Contract drift fails CI (story #12, fix round 1): the committed openapi.json and
 * src/client/api-client.ts must be byte-identical before and after the api-spec tests, so no test
 * can overwrite them and make the drift check compare a file with itself.
 *
 * Every test file in the package registers `guardCommittedFiles()`; this file proves the guard
 * detects a change, and that no test file forgets to register it.
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  changedFiles,
  COMMITTED_FILES,
  guardCommittedFiles,
  hashCommittedFiles,
} from './committed-files-guard.fixture.ts';

guardCommittedFiles();

const srcDir = fileURLToPath(new URL('../', import.meta.url));

describe('@ARCH-02a the committed generated files are guarded', () => {
  it('@ARCH-02a @unit a change to either committed file is detected, and an unchanged tree is not', () => {
    const root = mkdtempSync(join(tmpdir(), 'api-spec-guard-'));
    mkdirSync(join(root, 'src', 'client'), { recursive: true });
    for (const file of COMMITTED_FILES) writeFileSync(join(root, file), `// ${file}\n`);
    const rootUrl = pathToFileURL(`${root}/`);

    const before = hashCommittedFiles(rootUrl);
    expect(changedFiles(before, hashCommittedFiles(rootUrl))).toEqual([]);

    writeFileSync(join(root, 'openapi.json'), '{"stale":true}\n');
    expect(changedFiles(before, hashCommittedFiles(rootUrl))).toEqual(['openapi.json']);

    writeFileSync(join(root, 'src/client/api-client.ts'), '// stale\n');
    expect(changedFiles(before, hashCommittedFiles(rootUrl))).toEqual([...COMMITTED_FILES]);
  });

  it('@ARCH-02a @unit every test file in the package registers guardCommittedFiles()', () => {
    const testFiles = readdirSync(srcDir, { recursive: true, encoding: 'utf8' }).filter(
      (file) => file.endsWith('.test.ts') && !file.includes('node_modules'),
    );
    expect(testFiles.length).toBeGreaterThan(1);
    const unguarded = testFiles.filter(
      (file) => !readFileSync(join(srcDir, file), 'utf8').includes('guardCommittedFiles();'),
    );
    expect(unguarded).toEqual([]);
  });
});
