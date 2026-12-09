// Command line for the migration runner (ARCH-01a): `pnpm --filter @helpdesk/db db:migrate`.
// DATABASE_URL must be the migrator's connection (the role that owns the tables), never an app role.
import { migrate } from './migrate.ts';

const connectionString = process.env['DATABASE_URL'];
if (!connectionString) {
  console.error('db:migrate needs DATABASE_URL (the migrator connection, not an app role).');
  process.exit(2);
}

await migrate(connectionString);
console.log('Migrations are up to date.');
