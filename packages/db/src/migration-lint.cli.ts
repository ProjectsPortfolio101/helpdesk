// Command line for the migration lint (ARCH-01c): `pnpm --filter @helpdesk/db lint:migrations`.
// Lints packages/db/migrations, prints one line per problem and exits 1 if there is any.
import { fileURLToPath } from 'node:url';
import { lintMigrations } from './migration-lint.ts';

const dir = fileURLToPath(new URL('../migrations/', import.meta.url));
const problems = lintMigrations(dir);
for (const { file, table, problem } of problems) {
  console.error(`${file} [${table}]: ${problem}`);
}
if (problems.length > 0) {
  console.error(
    `Migration lint FAILED: ${problems.length} problem(s) (ADR 0002, migrations under forced RLS).`,
  );
  process.exit(1);
}
console.log('Migration lint passed.');
