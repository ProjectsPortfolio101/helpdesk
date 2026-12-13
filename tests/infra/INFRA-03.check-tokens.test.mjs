// INFRA-03 tests (@unit) for scripts/check-tokens.mjs: scenario "Theme tokens cannot drift".
//
// Contract the script must meet (the test is the spec):
//   node scripts/check-tokens.mjs [--root <dir>]
//   - compares <dir>/docs/design/theme.css with <dir>/packages/ui/src/styles/theme.css byte for byte
//     (default <dir>: the repository root); no normalisation of line endings, BOM or whitespace;
//   - exits 0 when both exist and are identical, 1 otherwise;
//   - on failure prints the repo-relative path of the copy that drifted or is missing.
// Run: node --test tests/infra/INFRA-03.check-tokens.test.mjs
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, runScript } from './lib/infra-03.mjs';

const SOURCE = 'docs/design/theme.css';
const COPY = 'packages/ui/src/styles/theme.css';

/** The real source file as bytes, so every drift row starts from the real tokens. */
const realTokens = readFileSync(join(ROOT, SOURCE));

/** Runs check-tokens on a temp root holding `source` and (unless null) `copy`. */
function checkPair(source, copy) {
  const dir = mkdtempSync(join(tmpdir(), 'infra03-tokens-'));
  try {
    mkdirSync(join(dir, 'docs/design'), { recursive: true });
    mkdirSync(join(dir, 'packages/ui/src/styles'), { recursive: true });
    if (source !== null) writeFileSync(join(dir, SOURCE), source);
    if (copy !== null) writeFileSync(join(dir, COPY), copy);
    return runScript('check-tokens.mjs', dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Returns the text with one space inserted before the FIRST line break only. This row is about the
 * first line, so every later line break must stay unchanged; slice rather than replace makes that
 * intent explicit (a string replace of '\n' reads like a missed global replace).
 */
function withSpaceBeforeFirstNewline(bytes) {
  const text = bytes.toString('utf8');
  const first = text.indexOf('\n');
  return `${text.slice(0, first)} ${text.slice(first)}`;
}

describe('@INFRA-03 Theme tokens cannot drift (@unit)', () => {
  test('@INFRA-03 control: an identical copy passes check-tokens', () => {
    const { status, output } = checkPair(realTokens, realTokens);

    assert.equal(status, 0, output);
  });

  // Each row is a copy that differs from docs/design/theme.css by the smallest change of its kind.
  const DRIFT = [
    ['one changed character', Buffer.from(realTokens.toString('utf8').replace('oklch', 'okLch'))],
    ['one extra trailing newline', Buffer.concat([realTokens, Buffer.from('\n')])],
    ['one missing trailing newline', realTokens.subarray(0, realTokens.length - 1)],
    ['CRLF line endings', Buffer.from(realTokens.toString('utf8').replaceAll('\n', '\r\n'))],
    ['a byte order mark', Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), realTokens])],
    ['a trailing space on the first line', Buffer.from(withSpaceBeforeFirstNewline(realTokens))],
    ['an empty file', Buffer.alloc(0)],
  ];

  for (const [label, copy] of DRIFT) {
    test(`@INFRA-03 packages/ui theme.css differs by ${label}: check-tokens fails and names the copy`, () => {
      assert.notDeepEqual(copy, realTokens, 'the row must really differ');

      const { status, output } = checkPair(realTokens, copy);

      assert.notEqual(status, 0, `a copy with ${label} was accepted`);
      assert.ok(output.includes(COPY), `the output does not name ${COPY}:\n${output}`);
    });
  }

  test('@INFRA-03 a missing copy fails and names it', () => {
    const { status, output } = checkPair(realTokens, null);

    assert.notEqual(status, 0);
    assert.ok(output.includes(COPY), output);
  });

  test('@INFRA-03 a missing source fails and names it', () => {
    const { status, output } = checkPair(null, realTokens);

    assert.notEqual(status, 0);
    assert.ok(output.includes(SOURCE), output);
  });

  test('@INFRA-03 the change is in the source, not the copy: still a failure', () => {
    const { status } = checkPair(Buffer.concat([realTokens, Buffer.from('\n')]), realTokens);

    assert.notEqual(status, 0);
  });

  test('@INFRA-03 the real repository: packages/ui/src/styles/theme.css is a byte-for-byte copy', () => {
    const copy = readFileSync(join(ROOT, COPY));

    assert.ok(copy.equals(realTokens), `${COPY} differs from ${SOURCE}`);
  });

  test('@INFRA-03 the real repository passes check-tokens', () => {
    const { status, output } = runScript('check-tokens.mjs', ROOT);

    assert.equal(status, 0, output);
  });
});
