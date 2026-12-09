// Command line for the RLS lint (ARCH-01a): `pnpm --filter @helpdesk/db lint:rls`.
// Reads DATABASE_URL, prints one line per unsealed table and exits 1 if there is any.
import { lintRls } from './rls-lint.ts';

const connectionString = process.env['DATABASE_URL'];
if (!connectionString) {
  console.error('lint:rls needs DATABASE_URL to point at a migrated database.');
  process.exit(2);
}

const problems = await lintRls(connectionString);
for (const { table, problem } of problems) {
  console.error(`${table}: ${problem}`);
}
if (problems.length > 0) {
  console.error(`RLS lint FAILED: ${problems.length} table(s) are not sealed (ADR 0002).`);
  process.exit(1);
}
console.log('RLS lint passed: every tenant-owned table is sealed.');
