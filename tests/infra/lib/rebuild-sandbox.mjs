// Sandbox for the INFRA-05 "kept current" tests: a throwaway copy of the generator and its three input
// files, so a test can edit a budget, a phase start or the plan and watch the dashboard follow.
// Serves docs/stories/INFRA-05.md (Definitions: "Kept current"). Never writes inside the real repo.
import { spawn, spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './spend-dashboard.mjs';

/** Where the generator writes, relative to its root (the sandbox mirrors the repo layout). */
const OUT_REL = join('infra', 'grafana', 'dashboards', 'build-spend.json');

/**
 * Preload for `--watch` runs. The generator ticks every 15 s, which is too slow for a test, so this
 * shortens only that one interval and prints a TICK line after each tick, so a test can wait for "two
 * more ticks happened" instead of sleeping. Every other line of the watch loop runs unchanged, so the
 * tests still prove the real loop reads, compares and writes. It changes no product file.
 */
const FAST_TICK = `
const real = globalThis.setInterval;
globalThis.setInterval = (fn, ms, ...rest) =>
  real(
    (...args) => {
      fn(...args);
      console.log('INFRA05_TICK');
    },
    ms === 15_000 ? 100 : ms,
    ...rest,
  );
`;

/**
 * Copies `scripts/spend-dashboard/generate.mjs`, `docs/phase.json`, `.claude/budget.json` and
 * `BUILD-PLAN.md` into a fresh temp directory laid out like the repo, with an empty dashboards folder.
 * The generator derives its root from its own location, so it reads only the copies.
 * Returns paths and helpers; call `cleanup()` when done.
 */
export function makeSandbox() {
  // realpath: on macOS tmpdir() is itself a symlink. Every test except the symlink one is about the
  // rebuild logic, so it runs the generator by its real path; the symlink behaviour has its own test
  // (see `symlinkedGenerators`), so this does not hide that case.
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'infra05-rebuild-')));
  mkdirSync(join(root, 'scripts', 'spend-dashboard'), { recursive: true });
  mkdirSync(join(root, 'docs'), { recursive: true });
  mkdirSync(join(root, '.claude'), { recursive: true });
  mkdirSync(join(root, 'infra', 'grafana', 'dashboards'), { recursive: true });
  const copy = (rel) => cpSync(join(ROOT, rel), join(root, rel));
  copy('scripts/spend-dashboard/generate.mjs');
  copy('docs/phase.json');
  copy('.claude/budget.json');
  copy('BUILD-PLAN.md');
  const generator = join(root, 'scripts', 'spend-dashboard', 'generate.mjs');
  const out = join(root, OUT_REL);
  const extraLinks = [];
  const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
  const writeJson = (rel, value) =>
    writeFileSync(join(root, rel), `${JSON.stringify(value, null, 2)}\n`);
  return {
    root,
    generator,
    out,
    /** Reads, edits in place and rewrites one of the sandbox JSON inputs. */
    editJson(rel, edit) {
      const value = readJson(rel);
      edit(value);
      writeJson(rel, value);
    },
    readText: (rel) => readFileSync(join(root, rel), 'utf8'),
    writeText: (rel, text) => writeFileSync(join(root, rel), text),
    /** The generated dashboard, parsed. */
    dashboard: () => JSON.parse(readFileSync(out, 'utf8')),
    /** Runs the generator once with `args` and returns { status, stdout, stderr }. */
    run: (args = []) =>
      spawnSync('node', [generator, ...args], { cwd: root, encoding: 'utf8', timeout: 20_000 }),
    /**
     * Starts `--watch` with the fast tick. Returns the child and a `stop()` that kills it.
     * Stderr is collected in `logs.err` so a test can read the "kept the previous dashboard" line, and
     * `ticks()` returns how many interval ticks have finished.
     */
    startWatch() {
      const preload = join(root, 'fast-tick.mjs');
      writeFileSync(preload, FAST_TICK);
      const logs = { out: '', err: '' };
      const child = spawn('node', ['--import', preload, generator, '--watch'], {
        cwd: root,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      child.stdout.on('data', (b) => (logs.out += b));
      child.stderr.on('data', (b) => (logs.err += b));
      return {
        child,
        logs,
        ticks: () => logs.out.split('INFRA05_TICK').length - 1,
        stop: () => child.kill('SIGKILL'),
      };
    },
    /**
     * Two other ways to reach the same generator, both through a symlink: a link to the script file,
     * and a link to the whole checkout (a symlinked repo folder, as with /tmp or a linked home folder).
     * Each is the path to pass to `node`; the generator still reads and writes the sandbox files.
     */
    symlinkedGenerators() {
      const fileLink = join(root, 'scripts', 'spend-dashboard', 'generate-via-link.mjs');
      symlinkSync(generator, fileLink);
      const rootLink = `${root}-via-link`;
      symlinkSync(root, rootLink);
      extraLinks.push(rootLink);
      return {
        'a symlink to the script file': fileLink,
        'a symlink to the checkout folder': join(
          rootLink,
          'scripts',
          'spend-dashboard',
          'generate.mjs',
        ),
      };
    },
    /** Runs `node <script> ...args` from the sandbox root and returns { status, stdout, stderr }. */
    runScript: (script, args = []) =>
      spawnSync('node', [script, ...args], { cwd: root, encoding: 'utf8', timeout: 20_000 }),
    cleanup() {
      for (const link of extraLinks) rmSync(link, { force: true });
      rmSync(root, { recursive: true, force: true });
    },
  };
}

/**
 * Polls `check()` until it returns a truthy value or `ms` passes, then returns it (or throws with
 * `what`). Polls for the real condition instead of sleeping a fixed time.
 */
export async function eventually(check, what, ms = 8000) {
  const end = Date.now() + ms;
  for (;;) {
    let value;
    try {
      value = check();
    } catch {
      value = undefined; // the file may not exist yet, or be half written: try again
    }
    if (value) return value;
    if (Date.now() > end) throw new Error(`timed out after ${ms} ms waiting for: ${what}`);
    await new Promise((r) => setTimeout(r, 50));
  }
}
