// INFRA-05b tests: loose ends from the INFRA-05 review (docs/stories/INFRA-05b.md, issue #218).
// Covers the .env.example docs, the generator temp-file ignore rule, the atomic dashboard write and the
// board script default. Needs node and git only; no Docker, no network, never calls GitHub.
// Run: node --test tests/infra/INFRA-05b.static.test.mjs
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { GENERATOR_PATH, ROOT } from './lib/spend-dashboard.mjs';

describe('@INFRA-05b .env.example documents the host user for the dashboard generator', () => {
  /** The value of `NAME=value` in .env.example, commented out or not; undefined when absent. */
  const documented = (name) => {
    const text = readFileSync(join(ROOT, '.env.example'), 'utf8');
    return text.match(new RegExp(`^#?\\s*${name}=(.*)$`, 'm'))?.[1].trim();
  };

  test('@INFRA-05b HOST_UID and HOST_GID are listed with numeric or empty placeholders', () => {
    for (const name of ['HOST_UID', 'HOST_GID']) {
      const value = documented(name);
      assert.notEqual(value, undefined, `.env.example has no ${name}= line (compose reads it)`);
      assert.match(value, /^\d*$/, `${name} in .env.example must be a numeric placeholder`);
    }
  });
});

describe('@INFRA-05b The generator temporary files are git-ignored', () => {
  test('@INFRA-05b build-spend.json.tmp-<pid> is ignored by infra/grafana/dashboards/.gitignore', () => {
    const path = 'infra/grafana/dashboards/build-spend.json.tmp-12345';
    const res = spawnSync('git', ['check-ignore', '--verbose', path], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    assert.equal(res.status, 0, `git does not ignore ${path}`);
    assert.match(
      res.stdout,
      /infra\/grafana\/dashboards\/\.gitignore:\d+:/,
      `${path} must be ignored by the dashboards folder's own .gitignore, got: ${res.stdout.trim()}`,
    );
  });
});

describe('@INFRA-05b The generator writes the dashboard atomically', () => {
  /** Each round rewrites a stale file, so the generator always has something to replace. */
  const ROUNDS = 5;

  /**
   * Runs the real generator once on `file` while this process reads `file` in a loop.
   * Returns every read that was not valid JSON (an ENOENT counts: the file existed before the run).
   */
  async function rewriteWhileReading(file) {
    const child = spawn(process.execPath, [GENERATOR_PATH, '--file', file], { stdio: 'ignore' });
    let exited = false;
    const done = new Promise((resolve, reject) => {
      child.on('error', reject);
      child.on('exit', (code) => {
        exited = true;
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`generator exited with ${code}`));
        }
      });
    });
    const bad = [];
    let reads = 0;
    // Poll until the child has exited. Yielding each turn lets the exit event arrive; no sleeping.
    while (!exited) {
      for (let i = 0; i < 20; i++) {
        reads++;
        try {
          JSON.parse(readFileSync(file, 'utf8'));
        } catch (error) {
          bad.push(error.code ?? error.message);
        }
      }
      await nextTurn();
    }
    await done;
    return { bad, reads };
  }

  test('@INFRA-05b a reader polling the file never parses partial JSON and no temp file is left', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'infra05b-'));
    const file = join(dir, 'build-spend.json');
    try {
      let reads = 0;
      for (let round = 0; round < ROUNDS; round++) {
        writeFileSync(file, '{"stale":true}\n'); // valid JSON that differs, so the generator rewrites
        const result = await rewriteWhileReading(file);
        assert.deepEqual(
          result.bad,
          [],
          `round ${round}: the reader saw a partial or missing file`,
        );
        reads += result.reads;
      }
      assert.ok(reads >= ROUNDS, 'the reader did not poll at all');
      const written = JSON.parse(readFileSync(file, 'utf8'));
      assert.ok(Array.isArray(written.panels), 'the generator did not replace the stale file');
      assert.deepEqual(
        readdirSync(dir),
        ['build-spend.json'],
        'a temporary file was left next to the dashboard',
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('@INFRA-05b scripts/board.sh uses the live board by default', () => {
  test('@INFRA-05b BOARD_NUMBER defaults to project 2, the "Helpdesk build" board', () => {
    const script = readFileSync(join(ROOT, 'scripts', 'board.sh'), 'utf8');
    const fallback = script.match(/^NUM=\$\{BOARD_NUMBER:-(\d+)\}/m)?.[1];
    assert.equal(fallback, '2', `scripts/board.sh defaults to project ${fallback}, not 2`);
  });
});
