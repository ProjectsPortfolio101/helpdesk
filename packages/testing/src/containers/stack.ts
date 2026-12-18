// The shared integration-test stack: Postgres 18 (migrated, RLS on, app role) and Valkey 9, started
// once per Vitest worker, with data reset between tests. Serves INFRA-03 and INFRA-04; ADR 0001
// (stack), ADR 0002 (tenancy: tests connect as the app role, never as one that bypasses RLS, and the
// schema is migrated by a non-superuser owner, as in production).
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import pg from 'pg';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { migrate } from '@helpdesk/db/migrate';
import { ROLES } from '@helpdesk/db/roles';

/**
 * Postgres 18, pinned by tag and digest. Same pin as docker-compose.yml, so tests run on the
 * database the product runs on; Renovate bumps both and `stack.test.ts` fails if they drift.
 */
export const POSTGRES_IMAGE =
  'postgres:18.7-alpine@sha256:4239b4eefbca93fc6c8acc998198c6fdccfdf74d1c05f4aebf882998bdc01411';

/** Valkey 9, pinned by tag and digest. Same pin as docker-compose.yml. */
export const VALKEY_IMAGE =
  'valkey/valkey:9.2.1-alpine@sha256:89a978dab433c98ba6dfcd06cb94a8adb57ccc465306d35e4e03bd3ce5083b66';

/**
 * The production-shape owner (INFRA-04, ADR 0002): not a superuser, no BYPASSRLS, CREATEROLE because
 * migration 0001 creates the two app roles, and it owns the database. The same name and attributes as
 * `scripts/db-setup.sh` gives the local stack. `packages/db/src/__fixtures__/postgres.ts` carries a
 * copy of this set-up: the two fixtures cannot share code, because `@helpdesk/testing` depends on
 * `@helpdesk/db` and `@helpdesk/db` tests cannot import `@helpdesk/testing` (INFRA-04, answer C2).
 */
export const OWNER_ROLE = 'helpdesk_migrator';

/**
 * Password given to the owner and the two app roles inside the throw-away container, so tests can
 * log in as them.
 * The migrations create the roles with no password on purpose (ADR 0002); this is test-only, on a
 * container that lives for one test run and listens on localhost.
 */
const TEST_ROLE_PASSWORD = 'helpdesk-test-only';

/** A running stack. Obtain it with {@link startStack}; never construct one by hand. */
export interface TestStack {
  /**
   * Superuser connection string of the migrated database. For setup, planting rows and assertions;
   * it never runs a migration and code under test never uses it.
   */
  readonly adminUrl: string;
  /** Connection string for the owner `helpdesk_migrator`: no superuser, no BYPASSRLS. It ran every migration. */
  readonly ownerUrl: string;
  /** Connection string for `helpdesk_api`: no superuser, no BYPASSRLS, owns nothing, so RLS applies. */
  readonly appUrl: string;
  /** Connection string for `helpdesk_worker`, with the same guarantees. */
  readonly workerUrl: string;
  /** Valkey address as a URL, `redis://host:port` (the scheme every Valkey and Redis client accepts). */
  readonly valkeyUrl: string;
  readonly valkeyHost: string;
  readonly valkeyPort: number;
  /**
   * Empties every table of the public schema (except migration bookkeeping) and flushes Valkey, so
   * the next test starts clean whatever ran before. Call it in `beforeEach`, never rely on order.
   * It first runs the cleanups registered with {@link TestStack.registerCleanup}, so no app-role
   * connection opened by a helper survives into the next test.
   */
  reset(): Promise<void>;
  /**
   * Registers a function that closes something a helper keeps open between queries (INFRA-15: the
   * two-tenant handles keep one app-role connection each). The stack runs every registered cleanup
   * at the next `reset()` or `stop()`, so a test cannot leave a connection behind. Registering the
   * same function twice keeps one entry; a cleanup must be safe to call when nothing is open.
   */
  registerCleanup(cleanup: () => Promise<void>): void;
  /**
   * Runs the registered cleanups, then stops both containers and forgets the stack, so the next
   * `startStack` starts fresh.
   */
  stop(): Promise<void>;
}

let starting: Promise<TestStack> | undefined;

/**
 * Starts the stack, or returns the one this worker already started. Containers are expensive, so a
 * Vitest worker pays once: call it in `beforeAll` of every file; later files in the same worker
 * reuse it. Testcontainers' reaper removes the containers when the process exits.
 *
 * @returns a stack whose database has every migration applied.
 * @throws if Docker is not running or an image cannot be pulled; a failed start is not remembered.
 */
export function startStack(): Promise<TestStack> {
  starting ??= boot().catch((error: unknown) => {
    starting = undefined;
    throw error;
  });
  return starting;
}

/** Builds a connection string for `role` on the same server and database as `adminUrl`. */
function asRole(adminUrl: string, role: string): string {
  const url = new URL(adminUrl);
  url.username = role;
  url.password = TEST_ROLE_PASSWORD;
  return url.toString();
}

async function boot(): Promise<TestStack> {
  const postgres: StartedPostgreSqlContainer = await new PostgreSqlContainer(
    POSTGRES_IMAGE,
  ).start();
  let valkey: StartedTestContainer | undefined;
  try {
    valkey = await new GenericContainer(VALKEY_IMAGE)
      .withExposedPorts(6379)
      .withWaitStrategy(Wait.forLogMessage(/Ready to accept connections/))
      .start();
    const adminUrl = postgres.getConnectionUri();
    const ownerUrl = asRole(adminUrl, OWNER_ROLE);

    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    try {
      // The owner is made before the first migration, so every table is created by it (ADR 0002).
      await admin.query(
        `CREATE ROLE ${admin.escapeIdentifier(OWNER_ROLE)} LOGIN PASSWORD ${admin.escapeLiteral(TEST_ROLE_PASSWORD)} NOSUPERUSER NOBYPASSRLS CREATEROLE NOCREATEDB`,
      );
      const database = new URL(adminUrl).pathname.slice(1);
      await admin.query(
        `ALTER DATABASE ${admin.escapeIdentifier(database)} OWNER TO ${admin.escapeIdentifier(OWNER_ROLE)}`,
      );
      await migrate(ownerUrl);
      for (const role of [ROLES.api, ROLES.worker]) {
        await admin.query(
          `ALTER ROLE ${admin.escapeIdentifier(role)} PASSWORD ${admin.escapeLiteral(TEST_ROLE_PASSWORD)}`,
        );
      }
    } finally {
      await admin.end();
    }

    const startedValkey = valkey;
    const valkeyHost = startedValkey.getHost();
    const valkeyPort = startedValkey.getMappedPort(6379);
    const cleanups = new Set<() => Promise<void>>();
    /** Runs and forgets every registered cleanup; one failing must not stop the others. */
    const runCleanups = async (): Promise<void> => {
      const pending = [...cleanups];
      cleanups.clear();
      await Promise.allSettled(pending.map((cleanup) => cleanup()));
    };
    const stack: TestStack = {
      adminUrl,
      ownerUrl,
      appUrl: asRole(adminUrl, ROLES.api),
      workerUrl: asRole(adminUrl, ROLES.worker),
      valkeyUrl: `redis://${valkeyHost}:${valkeyPort}`,
      valkeyHost,
      valkeyPort,
      registerCleanup(cleanup) {
        cleanups.add(cleanup);
      },
      async reset() {
        await runCleanups();
        const client = new pg.Client({ connectionString: adminUrl });
        await client.connect();
        try {
          const { rows } = await client.query<{ name: string }>(
            `SELECT quote_ident(tablename) AS name FROM pg_tables
              WHERE schemaname = 'public' AND tablename <> 'schema_migration'`,
          );
          // One statement with CASCADE, so foreign keys never decide the order.
          await client.query(
            `TRUNCATE TABLE ${rows.map((r) => `public.${r.name}`).join(', ')} RESTART IDENTITY CASCADE`,
          );
        } finally {
          await client.end();
        }
        const flushed = await startedValkey.exec(['valkey-cli', 'FLUSHALL']);
        if (flushed.exitCode !== 0) throw new Error(`Valkey FLUSHALL failed: ${flushed.output}`);
      },
      async stop() {
        starting = undefined;
        await runCleanups();
        await Promise.all([postgres.stop(), startedValkey.stop()]);
      },
    };
    return stack;
  } catch (error) {
    await Promise.allSettled([postgres.stop(), valkey?.stop()]);
    throw error;
  }
}
