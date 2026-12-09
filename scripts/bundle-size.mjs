// Bundle size budgets for `pnpm bundle-size` (INFRA-01; PERF-04 agent app, PERF-05 widget).
// Sums the gzipped size of every matching file under each budget's build output directory and fails
// if a total exceeds its budget. A budget is skipped only while its workspace has no `build` script
// (the empty skeleton). Once it has one, this step builds the workspace through turbo (cached, so
// repeat runs are cheap) and then measures; a missing build output is a failure, never a skip.
// Budgets live in scripts/bundle-budgets.json. The agent-app budget is measured over all chunks as
// an upper bound until the web story narrows it to the ticket route.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = new URL('..', import.meta.url).pathname;
const { budgets } = JSON.parse(readFileSync(join(root, 'scripts/bundle-budgets.json'), 'utf8'));

/** Lists files under `dir` recursively. */
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
  );
}

let failed = false;
for (const budget of budgets) {
  const pkg = JSON.parse(readFileSync(join(root, budget.workspace, 'package.json'), 'utf8'));
  if (!pkg.scripts?.build) {
    console.log(`bundle-size: ${budget.name}: ${pkg.name} has no build script yet, skipped`);
    continue;
  }
  const build = spawnSync('pnpm', ['exec', 'turbo', 'run', 'build', `--filter=${pkg.name}`], {
    cwd: root,
    stdio: 'inherit',
  });
  if (build.status !== 0) {
    console.error(`bundle-size: ${budget.name}: build of ${pkg.name} failed`);
    failed = true;
    continue;
  }
  const dir = join(root, budget.dir);
  if (!existsSync(dir)) {
    console.error(
      `bundle-size: ${budget.name}: ${pkg.name} has a build script but ${budget.dir} is missing`,
    );
    failed = true;
    continue;
  }
  const files = walk(dir).filter((f) => budget.extensions.some((e) => f.endsWith(e)));
  const total = files.reduce((sum, f) => sum + gzipSync(readFileSync(f)).length, 0);
  const ok = total <= budget.maxGzipBytes;
  console.log(
    `bundle-size: ${budget.name}: ${total} B gzipped over ${files.length} files, budget ${budget.maxGzipBytes} B: ${ok ? 'ok' : 'OVER BUDGET'}`,
  );
  if (!ok) failed = true;
}
process.exit(failed ? 1 : 0);
