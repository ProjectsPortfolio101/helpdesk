// INFRA-14e shape tests (@unit, @security): `node scripts/pr-policy.mjs check` on a docs-only candidate head
// ends with exit code 2, never a pass, when an entries line is valid JSON but not an entry, or when the file
// holds more entries than PR_CHANGED_FILES_TOTAL (docs/stories/INFRA-14e.md, Checkable rule 3).
// Needs node only. Run: node --test tests/infra/INFRA-14e.shape.test.mjs
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT } from './lib/infra-03.mjs';

const SCRIPT = join(ROOT, 'scripts', 'pr-policy.mjs');
const BARE_BODY = readFileSync(
  join(ROOT, 'tests', 'infra', 'fixtures', 'INFRA-14e', 'bodies', 'bare.md'),
  'utf8',
);

/**
 * Writes `lines` as an entries file in a temp directory, runs the CLI as the workflow would (PATH plus the
 * given variables only) and removes the directory, even when an assertion throws.
 *
 * @param {string[]} lines the raw lines of the entries file.
 * @param {string} total the value of PR_CHANGED_FILES_TOTAL.
 * @param {string} head the head branch name.
 * @returns {{ status: number | null, stdout: string, stderr: string }}
 */
function runWithEntries(lines, total, head = 'docs/changelog-20261213') {
  const dir = mkdtempSync(join(tmpdir(), 'infra-14e-shape-'));
  try {
    const entries = join(dir, 'entries.jsonl');
    writeFileSync(entries, lines.map((line) => `${line}\n`).join(''));
    const run = spawnSync(process.execPath, [SCRIPT, 'check'], {
      cwd: dir,
      encoding: 'utf8',
      env: {
        PATH: process.env.PATH,
        PR_TITLE: 'Update the changelog',
        PR_BODY: BARE_BODY,
        PR_HEAD_REF: head,
        PR_CHANGED_FILES_TOTAL: total,
        PR_CHANGED_ENTRIES_PATH: entries,
      },
      timeout: 20_000,
    });
    return { status: run.status, stdout: run.stdout, stderr: run.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const good = JSON.stringify({ name: 'CHANGELOG.md', previous: null });

describe('@INFRA-14e The CLI refuses an entries file of the wrong shape or with too many entries (@unit @security)', () => {
  test('@INFRA-14e control: a well-formed entries file, including a rename with a string previous name, passes', () => {
    const lines = [good, JSON.stringify({ name: 'docs/a.md', previous: 'docs/b.md' })];
    const run = runWithEntries(lines, '2');
    assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
    assert.ok(run.stdout.includes('exempt because of the prefix "docs/"'), run.stdout);
  });

  const wrongShapes = [
    ['a JSON array', '[]'],
    ['a JSON string', '"CHANGELOG.md"'],
    ['a JSON number', '7'],
    ['JSON null', 'null'],
    ['JSON true', 'true'],
    ['an object without a name', JSON.stringify({ previous: null })],
    ['an object whose name is a number', JSON.stringify({ name: 7, previous: null })],
    ['an object whose name is null', JSON.stringify({ name: null, previous: null })],
    ['an object without a previous key', JSON.stringify({ name: 'CHANGELOG.md' })],
    ['an object whose previous is a number', JSON.stringify({ name: 'CHANGELOG.md', previous: 1 })],
    [
      'an object whose previous is an object',
      JSON.stringify({ name: 'CHANGELOG.md', previous: { name: 'x' } }),
    ],
  ];

  for (const [what, line] of wrongShapes) {
    test(`@INFRA-14e check exits 2, never a pass, when an entries line is ${what}`, () => {
      // The wrong line sits after a good one, so the first line cannot be the only one read.
      const run = runWithEntries([good, line], '2');
      assert.equal(run.status, 2, `${run.stdout}${run.stderr}`);
      assert.ok(!run.stdout.includes('exempt because'), `a pass was printed:\n${run.stdout}`);
    });
  }

  test('@INFRA-14e check exits 2, never a pass, when the file holds more entries than the total', () => {
    const run = runWithEntries([good, JSON.stringify({ name: 'docs/a.md', previous: null })], '1');
    assert.equal(run.status, 2, `${run.stdout}${run.stderr}`);
    assert.ok(!run.stdout.includes('exempt because'), `a pass was printed:\n${run.stdout}`);
  });

  test('@INFRA-14e check exits 2 for too many entries even when one of them names code', () => {
    const run = runWithEntries(
      [good, JSON.stringify({ name: 'scripts/pr-policy.mjs', previous: null })],
      '1',
    );
    assert.equal(run.status, 2, `${run.stdout}${run.stderr}`);
  });

  test('@INFRA-14e a story head ignores a wrong-shape file and too many entries', () => {
    const run = runWithEntries(['[]', good], '1', 'story/INFRA-99-example');
    // The bare body fails the story rules (exit 1); the file list is not read, so it is not exit 2.
    assert.equal(run.status, 1, `${run.stdout}${run.stderr}`);
    assert.ok(run.stdout.includes('missing-closes'), run.stdout);
  });
});
