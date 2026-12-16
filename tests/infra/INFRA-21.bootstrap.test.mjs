// INFRA-21 behaviour tests (@unit, @security): `node scripts/worktree-bootstrap.mjs` re-creates the symbolic
// links that Claude Code's node_modules copy drops from an agent worktree, then runs one offline pnpm install
// (docs/stories/INFRA-21.md, decision D45). Eight scenarios, the last one an outline of four rows, then the
// "rule:" tests that close the gaps the first code review found (unexpected file-system errors, a link target
// that leaves the worktree, exit-code precedence, and the refusal and unresolved reasons).
//
// Every case is built in a temporary folder from os.tmpdir(): a fake main checkout, a worktree, a neighbouring
// folder and a stand-in `pnpm` placed first on PATH. Nothing here reads or writes the real main checkout, the
// real node_modules, the real pnpm store or the network. One test (scenario 4) also runs a real `git init` and
// `git worktree add` inside the temporary folder, to prove the default folder detection and the refusal.
// Every test fails with "does not exist" until scripts/worktree-bootstrap.mjs is written.
// Run: node --test tests/infra/INFRA-21.bootstrap.test.mjs
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve, sep } from 'node:path';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT } from './lib/infra-03.mjs';

const SCRIPT = join(ROOT, 'scripts', 'worktree-bootstrap.mjs');
const INSTALL_ARGS = 'install --frozen-lockfile --ignore-scripts --offline';

// ---------------------------------------------------------------------------------------------------
// Fixture: the five links the "main checkout" of Scenario Outline 8 has. Same shape as the real ones:
// a link sits in `node_modules/.pnpm/<package>/node_modules/` (or in a scope folder inside it) and points,
// relatively, at `<package>/node_modules/<name>` in the same `.pnpm` store. Names are invented.
// ---------------------------------------------------------------------------------------------------

const APP = 'example-app@1.0.0';
const WEB = 'example-web@1.0.0';
const PLAIN_LIB = '../../example-lib@1.0.0/node_modules/example-lib';
const PLAIN_UTIL = '../../example-util@1.0.0/node_modules/example-util';
// A scoped link sits one folder deeper (inside "@example"), so its target needs one more "..".
const SCOPED = '../../../@example+scoped@1.0.0/node_modules/@example/scoped';

/** Link id -> the package folder it sits in, its name there and the exact target text it stores. */
const LINKS = {
  L1: { pkg: APP, name: 'example-lib', target: PLAIN_LIB },
  L2: { pkg: APP, name: 'example-util', target: PLAIN_UTIL },
  L3: { pkg: APP, name: '@example/scoped', target: SCOPED },
  L4: { pkg: WEB, name: 'example-lib', target: PLAIN_LIB },
  L5: { pkg: WEB, name: '@example/scoped', target: SCOPED },
};
const ALL = Object.keys(LINKS);

/** Absolute place of link `id` inside the checkout at `base`. */
const linkPath = (base, id) =>
  join(base, 'node_modules', '.pnpm', LINKS[id].pkg, 'node_modules', LINKS[id].name);

/**
 * Builds the `node_modules/.pnpm` tree of a checkout at `base`: both package folders (with an empty scope
 * folder "@example" in each, as the copy keeps it), the real folders the links lead to, and the links in
 * `linkIds`. A link id in `absent` gets no target folder, so its link would dangle.
 *
 * @param {string} base checkout folder (created if needed).
 * @param {string[]} linkIds links to create there.
 * @param {string[]} [absent] link ids whose target folder must not exist.
 */
function buildTree(base, linkIds, absent = []) {
  const store = join(base, 'node_modules', '.pnpm');
  for (const pkg of [APP, WEB])
    mkdirSync(join(store, pkg, 'node_modules', '@example'), { recursive: true });
  for (const id of ALL) {
    if (absent.includes(id)) continue;
    const folder = resolve(dirname(linkPath(base, id)), LINKS[id].target);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'index.js'), 'module.exports = {};\n');
  }
  for (const id of linkIds) symlinkSync(LINKS[id].target, linkPath(base, id));
}

/**
 * Writes the stand-in `pnpm` into `fx.bin`. Each start appends a block of `args=`, `cwd=` and
 * `links-present=<yes|no>` lines and a `---` line to `fx.log`, then exits with `exitCode`. `links-present`
 * says whether every path in `watch` existed (lstat) at the moment it started.
 */
function writeStandIn(fx, watch, exitCode) {
  mkdirSync(fx.bin, { recursive: true });
  // A package.json keeps Node from reading the stand-in as an ES module whatever folder holds the temp dir.
  writeFileSync(join(fx.bin, 'package.json'), '{"type":"commonjs"}\n');
  const file = join(fx.bin, 'pnpm');
  writeFileSync(
    file,
    [
      '#!/usr/bin/env node',
      "const fs = require('node:fs');",
      `const watch = ${JSON.stringify(watch)};`,
      'const present = watch.every((p) => { try { fs.lstatSync(p); return true; } catch { return false; } });',
      `fs.appendFileSync(${JSON.stringify(fx.log)}, ['args=' + process.argv.slice(2).join(' '), 'cwd=' + process.cwd(), 'links-present=' + (present ? 'yes' : 'no'), '---', ''].join('\\n'));`,
      `process.exit(${exitCode});`,
      '',
    ].join('\n'),
  );
  chmodSync(file, 0o755);
}

/** What the stand-in recorded: one `{ args, cwd, 'links-present' }` object per start. */
function readPnpmLog(fx) {
  if (!existsSync(fx.log)) return [];
  return readFileSync(fx.log, 'utf8')
    .split('---\n')
    .filter((block) => block.trim() !== '')
    .map((block) =>
      Object.fromEntries(
        block
          .trim()
          .split('\n')
          .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
      ),
    );
}

/**
 * Makes a temporary folder `root` holding `main`, `wt` (the worktree), `neighbour`, `bin` (the stand-in
 * `pnpm`) and `pnpm.log`.
 *
 * @param {object} [options]
 * @param {string[]} [options.mainLinks] links the main checkout has (default: all five).
 * @param {string[]} [options.wtLinks] links the worktree already has (default: none).
 * @param {string[]} [options.absent] link ids whose target folder exists in neither checkout.
 * @param {number} [options.pnpmExit] exit code of the stand-in `pnpm` (default 0).
 */
function makeFixture({ mainLinks = ALL, wtLinks = [], absent = [], pnpmExit = 0 } = {}) {
  // realpath: on macOS os.tmpdir() sits behind a link, and the script compares real paths.
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'infra-21-')));
  const fx = {
    root,
    main: join(root, 'main'),
    wt: join(root, 'wt'),
    neighbour: join(root, 'neighbour'),
    bin: join(root, 'bin'),
    log: join(root, 'pnpm.log'),
  };
  buildTree(fx.main, mainLinks, absent);
  buildTree(fx.wt, wtLinks, absent);
  mkdirSync(join(fx.neighbour, 'sub'), { recursive: true });
  writeFileSync(join(fx.neighbour, 'known.txt'), 'known contents\n');
  writeFileSync(join(fx.neighbour, 'sub', 'other.txt'), 'other contents\n');
  symlinkSync('known.txt', join(fx.neighbour, 'note-link'));
  const missing = mainLinks.filter((id) => !wtLinks.includes(id) && !absent.includes(id));
  writeStandIn(
    fx,
    missing.map((id) => linkPath(fx.wt, id)),
    pnpmExit,
  );
  fx.cleanup = () => {
    unlock(fx.main);
    unlock(fx.neighbour);
    unlock(fx.wt);
    rmSync(fx.root, { recursive: true, force: true });
  };
  return fx;
}

/** Runs `fn` with a fresh fixture and removes the temporary folder afterwards, even when an assertion throws. */
function withFixture(options, fn) {
  const fx = makeFixture(options);
  try {
    return fn(fx);
  } finally {
    fx.cleanup();
  }
}

/** Removes write permission from every file and folder under `dir` (links are skipped: chmod follows them). */
function lockDown(dir) {
  const walk = (abs) => {
    for (const entry of readdirSync(abs)) {
      const path = join(abs, entry);
      const st = lstatSync(path);
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) walk(path);
      else chmodSync(path, 0o444);
    }
    chmodSync(abs, 0o555);
  };
  walk(dir);
}

/** Gives write permission back under `dir`, so the temporary folder can be removed. Safe on a missing folder. */
function unlock(dir) {
  if (!existsSync(dir)) return;
  const walk = (abs) => {
    chmodSync(abs, 0o755);
    for (const entry of readdirSync(abs)) {
      const path = join(abs, entry);
      const st = lstatSync(path);
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) walk(path);
      else chmodSync(path, 0o644);
    }
  };
  walk(dir);
}

/**
 * Every file, folder and link under `dir` as `{ path, kind, detail }`, sorted by path: file bytes (sha-256),
 * link target text and inode, permissions and modification time. A folder's modification time changes when
 * anything is added to or removed from it, so a write that is undone afterwards still shows up.
 */
function snapshot(dir) {
  const out = [];
  const walk = (abs, rel) => {
    const entries = readdirSync(abs).sort();
    for (const name of entries) {
      const path = join(abs, name);
      const relPath = rel === '' ? name : `${rel}/${name}`;
      const st = lstatSync(path);
      const mode = (st.mode & 0o777).toString(8);
      if (st.isSymbolicLink()) {
        out.push({
          path: relPath,
          kind: 'link',
          detail: `${readlinkSync(path)} ino=${st.ino} mtime=${st.mtimeMs}`,
        });
      } else if (st.isDirectory()) {
        out.push({ path: relPath, kind: 'dir', detail: `mode=${mode} mtime=${st.mtimeMs}` });
        walk(path, relPath);
      } else {
        const sha = createHash('sha256').update(readFileSync(path)).digest('hex');
        out.push({
          path: relPath,
          kind: 'file',
          detail: `sha256=${sha} mode=${mode} mtime=${st.mtimeMs}`,
        });
      }
    }
  };
  walk(dir, '');
  return out;
}

/** The environment of every run: the stand-in `pnpm` first on PATH, no real home, no git configuration. */
function envFor(fx) {
  return {
    PATH: [fx.bin, dirname(process.execPath), process.env.PATH ?? ''].join(delimiter),
    HOME: join(fx.root, 'home'),
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
  };
}

/**
 * Starts the bootstrap script. Fails with a plain message when the script does not exist yet, because Node's
 * own "Cannot find module" would end with exit code 1, which some scenarios expect for a real reason.
 *
 * @param {object} fx fixture from makeFixture.
 * @param {object} [options]
 * @param {string} [options.cwd] working folder (default: the worktree, as an agent would run it).
 * @param {string[]} [options.args] command-line options (default: explicit --worktree and --main).
 * @returns {{ status: number | null, stdout: string, stderr: string, output: string }}
 */
function runBootstrap(fx, { cwd = fx.wt, args = ['--worktree', fx.wt, '--main', fx.main] } = {}) {
  assert.ok(
    existsSync(SCRIPT),
    'scripts/worktree-bootstrap.mjs does not exist: INFRA-21 is not built yet',
  );
  const run = spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd,
    encoding: 'utf8',
    env: envFor(fx),
    timeout: 30_000,
  });
  return {
    status: run.status,
    stdout: run.stdout ?? '',
    stderr: run.stderr ?? '',
    output: `${run.stdout ?? ''}${run.stderr ?? ''}`,
  };
}

/** The last line of standard output (the summary line), without the final line feed. */
const lastLine = (stdout) => stdout.replace(/\n+$/, '').split('\n').at(-1);

/** Asserts that link `id` in `base` is a link with exactly the target text of the main checkout's. */
function assertLinkInPlace(base, id, message) {
  const path = linkPath(base, id);
  const entry = lstatSync(path, { throwIfNoEntry: false });
  assert.ok(entry, `${message}: ${path} is missing`);
  assert.equal(entry.isSymbolicLink(), true, `${message}: ${path} is not a link`);
  assert.equal(readlinkSync(path), LINKS[id].target, `${message}: wrong target text at ${path}`);
}

/** Asserts that nothing exists at link `id`'s place in `base` (lstat finds no entry). */
function assertNoEntry(base, id, message) {
  assert.equal(lstatSync(linkPath(base, id), { throwIfNoEntry: false }), undefined, message);
}

/** A regular expression for the line `unresolved: <path containing `part`> (<reason>)`. */
const unresolvedLine = (part, reason) =>
  new RegExp(
    `^unresolved: .*${part.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}.* \\(${reason}\\)$`,
    'm',
  );

// ---------------------------------------------------------------------------------------------------
// The eight scenarios
// ---------------------------------------------------------------------------------------------------

describe('@INFRA-21 Missing links are re-created with the main checkout relative targets (@unit)', () => {
  test("@INFRA-21 Missing links are re-created with the main checkout's relative targets", () => {
    withFixture({ mainLinks: ['L1', 'L3'], wtLinks: [] }, (fx) => {
      assertNoEntry(fx.wt, 'L1', 'setup: the plain link must be missing in the worktree');
      assertNoEntry(fx.wt, 'L3', 'setup: the scoped link must be missing in the worktree');
      const run = runBootstrap(fx);
      assert.equal(run.status, 0, `exit code (output: ${run.output})`);
      for (const id of ['L1', 'L3']) {
        assertLinkInPlace(fx.wt, id, `link ${id} (${LINKS[id].name})`);
        const path = linkPath(fx.wt, id);
        assert.equal(
          readlinkSync(path),
          readlinkSync(linkPath(fx.main, id)),
          `${id}: same text as main`,
        );
        assert.ok(statSync(path).isDirectory(), `${id}: the link leads to a folder that exists`);
        assert.ok(
          realpathSync(path).startsWith(`${fx.wt}${sep}`),
          `${id}: the link leads into the worktree, not to the main checkout`,
        );
      }
    });
  });
});

describe('@INFRA-21 A worktree that already holds every link is left unchanged (@unit)', () => {
  test('@INFRA-21 A worktree that already holds every link is left unchanged', () => {
    withFixture({ mainLinks: ALL, wtLinks: ALL }, (fx) => {
      const before = snapshot(fx.wt);
      const run = runBootstrap(fx);
      assert.equal(run.status, 0, `exit code (output: ${run.output})`);
      assert.deepEqual(snapshot(fx.wt), before, 'a file, folder or link in the worktree changed');
      assert.match(
        lastLine(run.stdout),
        /^worktree-bootstrap: created=0 /,
        `summary: ${run.stdout}`,
      );
    });
  });
});

describe('@INFRA-21 A link whose target is absent in the main checkout is reported, not invented (@unit)', () => {
  test('@INFRA-21 A link whose target is absent in the main checkout is reported, not invented', () => {
    withFixture({ mainLinks: ['L1', 'L2'], wtLinks: [], absent: ['L2'] }, (fx) => {
      assert.equal(
        existsSync(linkPath(fx.main, 'L2')),
        false,
        'setup: the target must be absent in main',
      );
      assertNoEntry(fx.wt, 'L2', 'setup: the link must be missing in the worktree');
      const run = runBootstrap(fx);
      assertNoEntry(
        fx.wt,
        'L2',
        'something was created where the main checkout has a dangling link',
      );
      assert.match(
        run.output,
        unresolvedLine(`${APP}/node_modules/example-util`, 'main-target-missing'),
        run.output,
      );
      assert.equal(run.status, 1, `exit code (output: ${run.output})`);
    });
  });
});

describe('@INFRA-21 The script refuses to run in the main checkout (@unit @security)', () => {
  /** Runs `args` in `cwd` and asserts the refusal, no pnpm start and an untouched main checkout. */
  function assertRefused(fx, mainRealPath, cwd, args, label) {
    const before = snapshot(fx.main);
    const run = runBootstrap(fx, { cwd, args });
    assert.equal(
      run.stderr.includes(
        `worktree-bootstrap: refusing to run in the main checkout (${mainRealPath}); run it inside an agent worktree`,
      ),
      true,
      `${label}: refusal message with the real path missing from stderr: ${JSON.stringify(run.stderr)}`,
    );
    assert.equal(run.status, 2, `${label}: exit code (output: ${run.output})`);
    assert.deepEqual(readPnpmLog(fx), [], `${label}: pnpm was started`);
    assert.deepEqual(snapshot(fx.main), before, `${label}: a file in the main checkout changed`);
  }

  test('@INFRA-21 The script refuses to run in the main checkout', () => {
    withFixture({ mainLinks: ALL, wtLinks: [] }, (fx) => {
      // 1. The main checkout named as the worktree.
      assertRefused(
        fx,
        fx.main,
        fx.main,
        ['--worktree', fx.main, '--main', fx.main],
        'explicit options',
      );
      // 2. A link to the main checkout: "the same real path (after resolving links)".
      const alias = join(fx.root, 'alias-of-main');
      symlinkSync(fx.main, alias);
      assertRefused(fx, fx.main, fx.main, ['--worktree', alias, '--main', fx.main], 'link to main');

      // 3. A real git repository: with no options, both folders come from git (a plain repository has no
      //    linked worktree, so its top folder is its main checkout).
      const gitEnv = envFor(fx);
      const git = (cwd, ...args) => {
        const r = spawnSync(
          'git',
          [
            '-c',
            'commit.gpgsign=false',
            '-c',
            'user.name=Test Agent',
            '-c',
            'user.email=agent@example.com',
            ...args,
          ],
          { cwd, encoding: 'utf8', env: gitEnv },
        );
        assert.equal(r.status, 0, `git ${args.join(' ')} failed: ${r.stderr}`);
        return r.stdout;
      };
      const gitMain = join(fx.root, 'gitmain');
      buildTree(gitMain, ALL);
      git(fx.root, 'init', '--quiet', '-b', 'trunk', gitMain);
      git(gitMain, 'commit', '--quiet', '--allow-empty', '-m', 'empty start');
      const gitBefore = snapshot(gitMain);
      const refused = runBootstrap(fx, { cwd: gitMain, args: [] });
      assert.equal(refused.status, 2, `git repository: exit code (output: ${refused.output})`);
      assert.ok(
        refused.stderr.includes(
          `worktree-bootstrap: refusing to run in the main checkout (${gitMain});`,
        ),
        `git repository: refusal with the real path missing: ${JSON.stringify(refused.stderr)}`,
      );
      assert.deepEqual(snapshot(gitMain), gitBefore, 'git repository: a file changed');
      assert.deepEqual(readPnpmLog(fx), [], 'git repository: pnpm was started');

      // 4. The same repository's linked worktree, with no options: not refused, and both folders were found
      //    through git (the links are repaired from gitmain's, so main was found as the folder above .git).
      const gitWt = join(fx.root, 'gitwt');
      git(gitMain, 'worktree', 'add', '--quiet', '-b', 'agent-branch', gitWt);
      buildTree(gitWt, ['L2', 'L4', 'L5']);
      const repaired = runBootstrap(fx, { cwd: gitWt, args: [] });
      assert.equal(repaired.status, 0, `linked worktree: exit code (output: ${repaired.output})`);
      assert.equal(
        lastLine(repaired.stdout),
        'worktree-bootstrap: created=2 present=3 unresolved=0 install=ok',
        'linked worktree: summary',
      );
      assertLinkInPlace(gitWt, 'L1', 'linked worktree');
      assertLinkInPlace(gitWt, 'L3', 'linked worktree');
      const records = readPnpmLog(fx);
      assert.equal(records.length, 1, 'linked worktree: the stand-in must start once');
      assert.equal(realpathSync(records[0].cwd), gitWt, 'linked worktree: install folder');
    });
  });
});

describe('@INFRA-21 Nothing is written outside the worktree (@unit @security)', () => {
  test('@INFRA-21 Nothing is written outside the worktree', () => {
    withFixture({ mainLinks: ALL, wtLinks: [] }, (fx) => {
      lockDown(fx.main);
      lockDown(fx.neighbour);
      const mainBefore = snapshot(fx.main);
      const neighbourBefore = snapshot(fx.neighbour);
      const wtBefore = snapshot(fx.wt);

      const run = runBootstrap(fx);

      assert.equal(run.status, 0, `exit code (output: ${run.output})`);
      assert.deepEqual(snapshot(fx.main), mainBefore, 'the main checkout changed');
      assert.deepEqual(snapshot(fx.neighbour), neighbourBefore, 'the neighbouring folder changed');
      // Everything new in the worktree is a link, and sits under node_modules/.pnpm; all five were made.
      const known = new Set(wtBefore.map((e) => e.path));
      const added = snapshot(fx.wt).filter((e) => !known.has(e.path));
      assert.equal(
        added.length,
        5,
        `entries added to the worktree: ${JSON.stringify(added.map((e) => e.path))}`,
      );
      for (const entry of added) {
        assert.equal(entry.kind, 'link', `${entry.path} is not a link`);
        assert.ok(
          entry.path.startsWith('node_modules/.pnpm/'),
          `${entry.path} is outside node_modules/.pnpm`,
        );
      }
    });
  });
});

describe('@INFRA-21 A package folder that leads out of the worktree is not written through (@unit @security)', () => {
  test('@INFRA-21 A package folder that leads out of the worktree is not written through', () => {
    withFixture({ mainLinks: ALL, wtLinks: [] }, (fx) => {
      // The worktree's package folder of example-app is a link to an empty folder inside the main checkout.
      const outside = join(fx.main, 'outside-folder');
      mkdirSync(outside);
      const packageFolder = join(fx.wt, 'node_modules', '.pnpm', APP, 'node_modules');
      rmSync(packageFolder, { recursive: true });
      symlinkSync(outside, packageFolder);
      const mainBefore = snapshot(fx.main);

      const run = runBootstrap(fx);

      assert.deepEqual(readdirSync(outside), [], 'something was written inside the linked folder');
      assert.deepEqual(snapshot(fx.main), mainBefore, 'the main checkout changed');
      assert.equal(readlinkSync(packageFolder), outside, 'the package folder link was replaced');
      assert.match(
        run.output,
        unresolvedLine(`${APP}/node_modules`, 'outside-worktree'),
        run.output,
      );
      assert.equal(run.status, 1, `exit code (output: ${run.output})`);
    });
  });
});

describe('@INFRA-21 One offline install in the worktree follows the repair, so pnpm starts no install of its own (@unit)', () => {
  test('@INFRA-21 One offline install in the worktree follows the repair, so pnpm starts no install of its own', () => {
    withFixture({ mainLinks: ALL, wtLinks: ['L2', 'L4', 'L5'] }, (fx) => {
      const run = runBootstrap(fx);
      assert.equal(run.status, 0, `exit code (output: ${run.output})`);
      const records = readPnpmLog(fx);
      assert.equal(
        records.length,
        1,
        `the stand-in must start exactly once, started ${records.length} times`,
      );
      assert.equal(records[0].args, INSTALL_ARGS, 'arguments');
      assert.equal(realpathSync(records[0].cwd), fx.wt, "working folder is the worktree's root");
      assert.equal(
        records[0]['links-present'],
        'yes',
        'the missing links must exist before pnpm starts',
      );
    });
  });
});

describe('@INFRA-21 The summary line and the exit code report what happened (@unit)', () => {
  // Every row of the Examples table. `created` lists the links the script must have made; `missing` the ones
  // that must still have no entry afterwards.
  const ROWS = [
    {
      situation: 'all 5 links present',
      wtLinks: ALL,
      absent: [],
      pnpmExit: 0,
      created: [],
      missing: [],
      summary: 'worktree-bootstrap: created=0 present=5 unresolved=0 install=ok',
      exit: 0,
    },
    {
      situation: '2 links missing, both resolvable',
      wtLinks: ['L2', 'L4', 'L5'],
      absent: [],
      pnpmExit: 0,
      created: ['L1', 'L3'],
      missing: [],
      summary: 'worktree-bootstrap: created=2 present=3 unresolved=0 install=ok',
      exit: 0,
    },
    {
      situation: '2 links missing, 1 target absent in main',
      wtLinks: ['L1', 'L4', 'L5'],
      absent: ['L2'],
      pnpmExit: 0,
      created: ['L3'],
      missing: ['L2'],
      summary: 'worktree-bootstrap: created=1 present=3 unresolved=1 install=ok',
      exit: 1,
    },
    {
      situation: '2 links missing, the stand-in pnpm exits with 1',
      wtLinks: ['L2', 'L4', 'L5'],
      absent: [],
      pnpmExit: 1,
      created: ['L1', 'L3'],
      missing: [],
      summary: 'worktree-bootstrap: created=2 present=3 unresolved=0 install=failed',
      exit: 3,
    },
  ];

  for (const row of ROWS) {
    test(`@INFRA-21 The summary line and the exit code report what happened: ${row.situation}`, () => {
      withFixture(
        { mainLinks: ALL, wtLinks: row.wtLinks, absent: row.absent, pnpmExit: row.pnpmExit },
        (fx) => {
          const run = runBootstrap(fx);
          assert.equal(
            lastLine(run.stdout),
            row.summary,
            `last line of stdout (output: ${run.output})`,
          );
          assert.equal(run.status, row.exit, `exit code (output: ${run.output})`);
          // Links made before an install failure stay in place; links that could not be made leave no trace.
          for (const id of row.created) assertLinkInPlace(fx.wt, id, `link ${id} created`);
          for (const id of row.missing) assertNoEntry(fx.wt, id, `link ${id} must not exist`);
          assert.equal(readPnpmLog(fx).length, 1, 'the install runs once, whatever the links');
        },
      );
    });
  }
});

// ---------------------------------------------------------------------------------------------------
// Rule tests added after the first code review. Same story tag; each is a boundary or branch of the
// scenarios above (docs/stories/INFRA-21.md, Definitions "Unresolved" and "Exit codes").
// ---------------------------------------------------------------------------------------------------

describe('@INFRA-21 rule: unexpected file-system errors (@unit @security)', () => {
  // chmod cannot forbid anything to the super-user, so these cases only mean something for a normal user
  // (the CI runner and the Mac mini both are). The skip is explicit and carries its reason.
  const NOT_ROOT = process.getuid?.() !== 0 ? false : 'running as root: chmod cannot block root';

  /**
   * Each case breaks one folder in a way that makes a read or a write fail with EACCES, so the script meets a
   * file-system error that no scenario names. `break` receives the fixture and returns nothing.
   */
  const CASES = [
    {
      name: 'a package folder in the worktree cannot be read',
      break: (fx) => chmodSync(join(fx.wt, 'node_modules', '.pnpm', APP, 'node_modules'), 0o000),
    },
    {
      name: 'a package folder in the worktree cannot be written',
      break: (fx) => chmodSync(join(fx.wt, 'node_modules', '.pnpm', APP, 'node_modules'), 0o555),
    },
    {
      name: 'a package folder in the main checkout cannot be read',
      break: (fx) => chmodSync(join(fx.main, 'node_modules', '.pnpm', APP, 'node_modules'), 0o000),
    },
  ];

  for (const row of CASES) {
    test(
      `@INFRA-21 rule: an unexpected file-system error stops the run with exit 2 (${row.name})`,
      {
        skip: NOT_ROOT,
      },
      () => {
        withFixture({ mainLinks: ALL, wtLinks: [] }, (fx) => {
          row.break(fx);
          const run = runBootstrap(fx);
          assert.equal(run.status, 2, `exit code (output: ${run.output})`);
          assert.match(run.stderr, /worktree-bootstrap:/, `a message on stderr: ${run.stderr}`);
          assert.doesNotMatch(
            run.stderr,
            /^\s+at .+:\d+:\d+\)?$/m,
            `a stack trace is not a message: ${run.stderr}`,
          );
          assert.doesNotMatch(
            run.stdout,
            /^worktree-bootstrap: created=/m,
            `no summary line may pretend the run finished: ${run.stdout}`,
          );
          assert.deepEqual(readPnpmLog(fx), [], 'pnpm must not be started after the error');
        });
      },
    );
  }

  test(
    '@INFRA-21 rule: an unexpected file-system error stops the run with exit 2 (after some links were made, the message says they stay)',
    { skip: NOT_ROOT },
    () => {
      withFixture({ mainLinks: ALL, wtLinks: [] }, (fx) => {
        // Packages are visited in name order, so every link of example-app is made before example-web is reached;
        // example-web's folder cannot be written, so its first link fails.
        chmodSync(join(fx.wt, 'node_modules', '.pnpm', WEB, 'node_modules'), 0o555);
        const run = runBootstrap(fx);
        // The links that really exist on disk, counted independently of what the script says about them.
        const onDisk = ALL.filter((id) =>
          lstatSync(linkPath(fx.wt, id), { throwIfNoEntry: false })?.isSymbolicLink(),
        ).length;
        assert.ok(onDisk > 0, 'the case must make at least one link before the failure');
        assert.ok(onDisk < ALL.length, 'the case must fail before the last link');
        assert.equal(run.status, 2, `exit code (output: ${run.output})`);
        assert.match(run.stderr, /Links already made stay in place/, run.stderr);
        assert.match(
          run.stderr,
          new RegExp(`made so far: ${onDisk}\\)`),
          `${onDisk} links are on disk: ${run.stderr}`,
        );
        assert.doesNotMatch(
          run.stdout,
          /^worktree-bootstrap: created=/m,
          `no summary line may pretend the run finished: ${run.stdout}`,
        );
        assert.deepEqual(readPnpmLog(fx), [], 'pnpm must not be started after the error');
      });
    },
  );
});

describe('@INFRA-21 rule: a link target must stay inside the worktree (@unit @security)', () => {
  test('@INFRA-21 rule: a link whose relative target lands outside the worktree is not created', () => {
    withFixture({ mainLinks: ['L1'], wtLinks: ['L1'] }, (fx) => {
      // From the folder that holds the link, five ".." reach the folder that holds both checkouts, so the
      // target is the neighbouring folder: it exists, in main and in the worktree, and is not in the worktree.
      const escape = '../../../../../neighbour';
      symlinkSync(escape, join(fx.main, 'node_modules', '.pnpm', APP, 'node_modules', 'escape'));
      const neighbourBefore = snapshot(fx.neighbour);
      const mainBefore = snapshot(fx.main);

      const run = runBootstrap(fx);

      const place = join(fx.wt, 'node_modules', '.pnpm', APP, 'node_modules', 'escape');
      assert.equal(
        lstatSync(place, { throwIfNoEntry: false }) === undefined,
        true,
        `a link was created at ${place}`,
      );
      assert.match(
        run.output,
        unresolvedLine(`${APP}/node_modules/escape`, 'outside-worktree'),
        run.output,
      );
      assert.equal(
        lastLine(run.stdout),
        'worktree-bootstrap: created=0 present=1 unresolved=1 install=ok',
        'summary',
      );
      assert.equal(run.status, 1, `exit code (output: ${run.output})`);
      assert.deepEqual(snapshot(fx.neighbour), neighbourBefore, 'the neighbouring folder changed');
      assert.deepEqual(snapshot(fx.main), mainBefore, 'the main checkout changed');
    });
  });

  test('@INFRA-21 rule: a link whose absolute target lies outside the worktree is not created', () => {
    withFixture({ mainLinks: ['L1'], wtLinks: ['L1'] }, (fx) => {
      // An absolute target ignores the folder that holds the link, so it must be judged on its own: the
      // neighbouring folder exists, in main and in the worktree, and is not inside the worktree.
      symlinkSync(
        fx.neighbour,
        join(fx.main, 'node_modules', '.pnpm', APP, 'node_modules', 'escape'),
      );
      const neighbourBefore = snapshot(fx.neighbour);
      const mainBefore = snapshot(fx.main);

      const run = runBootstrap(fx);

      const place = join(fx.wt, 'node_modules', '.pnpm', APP, 'node_modules', 'escape');
      assert.equal(
        lstatSync(place, { throwIfNoEntry: false }) === undefined,
        true,
        `a link was created at ${place}`,
      );
      assert.match(
        run.output,
        unresolvedLine(`${APP}/node_modules/escape`, 'outside-worktree'),
        run.output,
      );
      assert.equal(
        lastLine(run.stdout),
        'worktree-bootstrap: created=0 present=1 unresolved=1 install=ok',
        'summary',
      );
      assert.equal(run.status, 1, `exit code (output: ${run.output})`);
      assert.deepEqual(snapshot(fx.neighbour), neighbourBefore, 'the neighbouring folder changed');
      assert.deepEqual(snapshot(fx.main), mainBefore, 'the main checkout changed');
    });
  });

  test('@INFRA-21 rule: a main checkout laid out deeper than the worktree cannot make a link leave the worktree', () => {
    withFixture({ mainLinks: [], wtLinks: ['L1'] }, (fx) => {
      // The main checkout sits one folder deeper than the worktree. The same five ".." end in
      // <root>/deep from the main checkout (where the target exists, so the link looks sound there) and in
      // <root> from the worktree, where <root>/neighbour exists but is outside the worktree.
      const deepMain = join(fx.root, 'deep', 'main');
      buildTree(deepMain, ['L1']);
      mkdirSync(join(fx.root, 'deep', 'neighbour'));
      const escape = '../../../../../neighbour';
      symlinkSync(escape, join(deepMain, 'node_modules', '.pnpm', APP, 'node_modules', 'escape'));
      assert.ok(
        existsSync(join(deepMain, 'node_modules', '.pnpm', APP, 'node_modules', 'escape')),
        'setup: the link must resolve in the main checkout',
      );
      const neighbourBefore = snapshot(fx.neighbour);

      const run = runBootstrap(fx, { args: ['--worktree', fx.wt, '--main', deepMain] });

      const place = join(fx.wt, 'node_modules', '.pnpm', APP, 'node_modules', 'escape');
      assert.equal(
        lstatSync(place, { throwIfNoEntry: false }) === undefined,
        true,
        `a link was created at ${place}`,
      );
      assert.match(
        run.output,
        unresolvedLine(`${APP}/node_modules/escape`, 'outside-worktree'),
        run.output,
      );
      assert.equal(run.status, 1, `exit code (output: ${run.output})`);
      assert.deepEqual(snapshot(fx.neighbour), neighbourBefore, 'the neighbouring folder changed');
    });
  });
});

describe('@INFRA-21 rule: exit-code precedence and refusals (@unit)', () => {
  test('@INFRA-21 rule: a failed install and an unresolved link give exit 3 and install=failed', () => {
    withFixture(
      { mainLinks: ALL, wtLinks: ['L1', 'L4', 'L5'], absent: ['L2'], pnpmExit: 1 },
      (fx) => {
        const run = runBootstrap(fx);
        assert.equal(
          lastLine(run.stdout),
          'worktree-bootstrap: created=1 present=3 unresolved=1 install=failed',
          `summary (output: ${run.output})`,
        );
        assert.equal(run.status, 3, `exit code (output: ${run.output})`);
        assert.match(
          run.output,
          unresolvedLine(`${APP}/node_modules/example-util`, 'main-target-missing'),
          run.output,
        );
        assertLinkInPlace(fx.wt, 'L3', 'the link made before the install failed stays');
      },
    );
  });

  test('@INFRA-21 rule: a main checkout without node_modules/.pnpm exits 2 and starts nothing', () => {
    withFixture({ mainLinks: ALL, wtLinks: [] }, (fx) => {
      rmSync(join(fx.main, 'node_modules'), { recursive: true });
      const wtBefore = snapshot(fx.wt);
      const run = runBootstrap(fx);
      assert.equal(run.status, 2, `exit code (output: ${run.output})`);
      assert.match(run.stderr, /worktree-bootstrap:/, `a message on stderr: ${run.stderr}`);
      assert.doesNotMatch(run.stdout, /^worktree-bootstrap: created=/m, 'no summary line');
      assert.deepEqual(readPnpmLog(fx), [], 'pnpm was started');
      assert.deepEqual(snapshot(fx.wt), wtBefore, 'the worktree changed');
    });
  });

  // Every option the script does not know, or knows but is given no value, ends in exit 2 before any work.
  const BAD_OPTIONS = [
    { label: 'an unknown option with a value', args: () => ['--bogus', 'x'] },
    { label: 'a force option, which does not exist', args: () => ['--force'] },
    { label: 'a loose argument', args: () => ['somewhere'] },
    { label: '--worktree without a folder', args: (fx) => ['--main', fx.main, '--worktree'] },
    { label: '--main without a folder', args: (fx) => ['--worktree', fx.wt, '--main'] },
  ];
  for (const row of BAD_OPTIONS) {
    test(`@INFRA-21 rule: a bad option exits 2 and starts nothing (${row.label})`, () => {
      withFixture({ mainLinks: ALL, wtLinks: [] }, (fx) => {
        const wtBefore = snapshot(fx.wt);
        const run = runBootstrap(fx, { args: row.args(fx) });
        assert.equal(run.status, 2, `exit code (output: ${run.output})`);
        assert.match(run.stderr, /worktree-bootstrap:/, `a message on stderr: ${run.stderr}`);
        assert.deepEqual(readPnpmLog(fx), [], 'pnpm was started');
        assert.deepEqual(snapshot(fx.wt), wtBefore, 'the worktree changed');
      });
    });
  }
});

describe('@INFRA-21 rule: a scope folder that leads out of the worktree is not written through (@unit @security)', () => {
  test('@INFRA-21 rule: a scope folder that is a link out of the worktree gets nothing written and is outside-worktree', () => {
    withFixture({ mainLinks: ALL, wtLinks: [] }, (fx) => {
      // The scope folder "@example" of example-app in the worktree is a link to <root>/o1/o2/o3. Three ".."
      // from there reach <root>, where the scoped link's target folder exists, so without the boundary check
      // the script would create the link inside that outside folder.
      const outside = join(fx.root, 'o1', 'o2', 'o3');
      mkdirSync(outside, { recursive: true });
      mkdirSync(join(fx.root, '@example+scoped@1.0.0', 'node_modules', '@example', 'scoped'), {
        recursive: true,
      });
      const scopeFolder = join(fx.wt, 'node_modules', '.pnpm', APP, 'node_modules', '@example');
      rmSync(scopeFolder, { recursive: true });
      symlinkSync(outside, scopeFolder);
      const outsideBefore = snapshot(join(fx.root, 'o1'));
      const mainBefore = snapshot(fx.main);

      const run = runBootstrap(fx);

      assert.deepEqual(
        snapshot(join(fx.root, 'o1')),
        outsideBefore,
        'something was written outside',
      );
      assert.deepEqual(readdirSync(outside), [], 'something was written inside the linked folder');
      assert.deepEqual(snapshot(fx.main), mainBefore, 'the main checkout changed');
      assert.equal(readlinkSync(scopeFolder), outside, 'the scope folder link was replaced');
      assert.match(
        run.output,
        unresolvedLine(`${APP}/node_modules/@example/scoped`, 'outside-worktree'),
        run.output,
      );
      assert.equal(
        lastLine(run.stdout),
        'worktree-bootstrap: created=4 present=0 unresolved=1 install=ok',
        'summary',
      );
      assert.equal(run.status, 1, `exit code (output: ${run.output})`);
    });
  });
});

describe('@INFRA-21 rule: worktree-folder-missing (@unit)', () => {
  test('@INFRA-21 rule: a package folder the worktree lacks is reported worktree-folder-missing and not made', () => {
    withFixture({ mainLinks: ALL, wtLinks: [] }, (fx) => {
      const packageDir = join(fx.wt, 'node_modules', '.pnpm', APP);
      rmSync(packageDir, { recursive: true });

      const run = runBootstrap(fx);

      for (const name of ['example-lib', 'example-util', '@example/scoped']) {
        assert.match(
          run.output,
          unresolvedLine(`${APP}/node_modules/${name}`, 'worktree-folder-missing'),
          run.output,
        );
      }
      assert.equal(existsSync(packageDir), false, 'the missing package folder was invented');
      assert.equal(
        lastLine(run.stdout),
        'worktree-bootstrap: created=2 present=0 unresolved=3 install=ok',
        'summary',
      );
      assert.equal(run.status, 1, `exit code (output: ${run.output})`);
    });
  });

  test('@INFRA-21 rule: a scope folder the worktree lacks is reported worktree-folder-missing and not made', () => {
    withFixture({ mainLinks: ALL, wtLinks: [] }, (fx) => {
      const scopeFolder = join(fx.wt, 'node_modules', '.pnpm', APP, 'node_modules', '@example');
      rmSync(scopeFolder, { recursive: true });

      const run = runBootstrap(fx);

      assert.match(
        run.output,
        unresolvedLine(`${APP}/node_modules/@example/scoped`, 'worktree-folder-missing'),
        run.output,
      );
      assert.equal(existsSync(scopeFolder), false, 'the missing scope folder was invented');
      assertLinkInPlace(fx.wt, 'L1', 'a link whose folder exists is still made');
      assert.equal(run.status, 1, `exit code (output: ${run.output})`);
    });
  });

  test('@INFRA-21 rule: a link whose target folder is missing in the worktree is reported worktree-folder-missing and not made', () => {
    withFixture({ mainLinks: ALL, wtLinks: [] }, (fx) => {
      // example-lib's own folder is what L1 and L4 point at; the copy dropped it from the worktree.
      const targetFolder = join(fx.wt, 'node_modules', '.pnpm', 'example-lib@1.0.0');
      rmSync(targetFolder, { recursive: true });

      const run = runBootstrap(fx);

      for (const id of ['L1', 'L4']) {
        assertNoEntry(fx.wt, id, `link ${id} would dangle, so it must not exist`);
        assert.match(
          run.output,
          unresolvedLine(`${LINKS[id].pkg}/node_modules/example-lib`, 'worktree-folder-missing'),
          run.output,
        );
      }
      assert.equal(existsSync(targetFolder), false, 'the missing target folder was invented');
      assertLinkInPlace(fx.wt, 'L2', 'a link whose target folder exists is still made');
      assert.equal(
        lastLine(run.stdout),
        'worktree-bootstrap: created=3 present=0 unresolved=2 install=ok',
        'summary',
      );
      assert.equal(run.status, 1, `exit code (output: ${run.output})`);
    });
  });
});
