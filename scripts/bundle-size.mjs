// Bundle size budgets for `pnpm bundle-size` (INFRA-01; PERF-04 agent app, PERF-05 widget).
// Sums the gzipped size of every matching file under each budget's build output directory and fails
// if a total exceeds its budget. A directory that does not exist yet (no build output) is skipped,
// so the step passes on the empty skeleton and bites as soon as a build produces files.
// Budgets live in scripts/bundle-budgets.json. The agent-app budget is measured over all chunks as
// an upper bound until the web story narrows it to the ticket route.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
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
  const dir = join(root, budget.dir);
  if (!existsSync(dir)) {
    console.log(`bundle-size: ${budget.name}: no build output at ${budget.dir}, skipped`);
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
