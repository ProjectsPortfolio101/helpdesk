// Shared helpers for the INFRA-03 script tests (docs/stories/INFRA-03.md): a throwaway copy of the
// workspace manifests, so a test can break one dependency and run check-boundaries on the copy.
// Never writes inside the real repo.
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repository root (this file is tests/infra/lib/). */
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** Workspace folders as the repo map defines them: apps/*, packages/*, e2e and evals. */
export function workspaceDirs(root = ROOT) {
  const dirs = [];
  for (const parent of ['apps', 'packages']) {
    if (!existsSync(join(root, parent))) continue;
    for (const entry of readdirSync(join(root, parent), { withFileTypes: true })) {
      if (entry.isDirectory() && existsSync(join(root, parent, entry.name, 'package.json'))) {
        dirs.push(`${parent}/${entry.name}`);
      }
    }
  }
  for (const single of ['e2e', 'evals']) {
    if (existsSync(join(root, single, 'package.json'))) dirs.push(single);
  }
  return dirs.sort();
}

/** Reads and parses a workspace's package.json. */
export function readManifest(dir, root = ROOT) {
  return JSON.parse(readFileSync(join(root, dir, 'package.json'), 'utf8'));
}

/**
 * Copies every workspace's package.json (and pnpm-workspace.yaml) into a new temp directory and
 * returns that directory plus helpers. `check-boundaries.mjs --root <dir>` reads the copy, while its
 * rules (boundaries.json) stay the repository's own, so the copy is real data with one change.
 */
export function manifestSandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'infra03-'));
  for (const ws of workspaceDirs()) {
    mkdirSync(join(dir, ws), { recursive: true });
    cpSync(join(ROOT, ws, 'package.json'), join(dir, ws, 'package.json'));
  }
  cpSync(join(ROOT, 'pnpm-workspace.yaml'), join(dir, 'pnpm-workspace.yaml'));
  return {
    dir,
    /** Adds `name` as a `workspace:*` dependency in `field` of the workspace at `ws`. */
    addDependency(ws, name, field = 'dependencies') {
      const file = join(dir, ws, 'package.json');
      const manifest = JSON.parse(readFileSync(file, 'utf8'));
      manifest[field] = { ...manifest[field], [name]: 'workspace:*' };
      writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
    },
    dispose() {
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

/**
 * Runs `node <script> --root <root>` and returns the exit status and all output. A missing script is
 * reported as a failure of the test, not as a failure of the check, so a red test says why.
 */
export function runScript(script, root, extraArgs = []) {
  const path = join(ROOT, 'scripts', script);
  if (!existsSync(path)) {
    throw new Error(`scripts/${script} does not exist yet (INFRA-03 devops-engineer deliverable)`);
  }
  const run = spawnSync(process.execPath, [path, '--root', root, ...extraArgs], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  return { status: run.status, output: `${run.stdout}${run.stderr}` };
}
