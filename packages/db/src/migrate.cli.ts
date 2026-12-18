// Command line for the migration runner (ARCH-01a, INFRA-04): `pnpm db:migrate`.
// Reads MIGRATION_DATABASE_URL and nothing else. It never falls back to the api's DATABASE_URL, so a
// misconfigured environment cannot migrate as an app role; migrate() also refuses a superuser or
// BYPASSRLS login, with no switch (ADR 0002, architect answer C1).
import { migrate } from './migrate.ts';

const connectionString = process.env['MIGRATION_DATABASE_URL'];
if (!connectionString) {
  console.error(
    'db:migrate needs MIGRATION_DATABASE_URL (the owner login: not a superuser, no BYPASSRLS, not an app role).',
  );
  process.exit(2);
}

await migrate(connectionString);
console.log('Migrations are up to date.');
