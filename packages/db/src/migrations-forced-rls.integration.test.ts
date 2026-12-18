// ARCH-01c (ADR 0002 "Migrations under forced RLS"): a migration run by a NON-superuser table owner
// is filtered by forced RLS, so a foreign-key check or a data change silently sees no rows.
// These tests run migrations as such a migrator (never the container superuser) and prove that a
// migration written from the template (docs/architecture/templates/migration.md) is not fooled.
//
// FIXTURE CONTRACT (the architect writes both files; the tests read them and fail until they exist).
// Both are plain SQL, applied through migrate() as the migrator after the 14 frozen migrations, each in
// migrate()'s own transaction (so no BEGIN/COMMIT inside), numbered 0015 and 0016 by this test:
//
//  packages/db/src/__fixtures__/migrations/template/add-foreign-key.sql
//    Adds the foreign key  view (tenant_id, visibility_user_id) -> "user" (tenant_id, id)
//    ON DELETE CASCADE, VALIDATED (not NOT VALID), written from the template: NO FORCE ROW LEVEL
//    SECURITY on BOTH "view" and "user", the ALTER TABLE ... ADD CONSTRAINT, then FORCE again on
//    both. The test drops the existing foreign key between those two columns first (found by
//    catalog, whatever its name), so any constraint name is fine. It must fail with 23503 when a
//    view row has a visibility_user_id that no "user" row of the same tenant has.
//
//  packages/db/src/__fixtures__/migrations/template/backfill.sql
//    Sets ticket.locale = 'en' for EVERY ticket whose locale IS NULL, written from the template:
//    NO FORCE ROW LEVEL SECURITY on "ticket", the UPDATE, FORCE again. The test sets locale to NULL
//    on every seeded ticket (tenants A and B) first and expects 'en' on all of them afterwards.
import { readFileSync } from 'node:fs';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import type pg from 'pg';

// migrate() reads a fixed directory and may not be changed for tests, so its two file reads are
// wrapped here: extra "migrations" are listed and read as if they sat in packages/db/migrations.
const extra = vi.hoisted(() => new Map<string, string>());
vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  const inMigrationsDir = (p: unknown): boolean =>
    typeof p === 'string' && /\/packages\/db\/migrations\/?$/.test(p);
  return {
    ...real,
    readdir: async (p: never, ...rest: never[]) => {
      const names = (await real.readdir(p, ...rest)) as unknown as string[];
      return inMigrationsDir(p) ? [...names, ...extra.keys()] : names;
    },
    readFile: async (p: unknown, ...rest: unknown[]) => {
      const name = typeof p === 'string' ? p.split('/').pop() : undefined;
      const injected = name === undefined ? undefined : extra.get(name);
      return injected !== undefined ? injected : real.readFile(p as never, ...(rest as never[]));
    },
  };
});

import { closeDatabase, connectDatabase } from '@helpdesk/db/client';
import { migrate } from '@helpdesk/db/migrate';
import { lintRls } from '@helpdesk/db/rls-lint';
import { ROLES } from '@helpdesk/db/roles';
import { seedTwoTenants } from '@helpdesk/db/seed';
import { TENANT_TABLES } from '@helpdesk/db/tables';
import { sql } from 'drizzle-orm';
import { withTenant } from '@helpdesk/db/tenant';
import { OWNER_ROLE, startPostgres, withClient, type TestPostgres } from './__fixtures__/postgres';

const MIGRATIONS_DIR = fileURLToPath(new URL('../migrations/', import.meta.url));
const TEMPLATE_DIR = fileURLToPath(new URL('./__fixtures__/migrations/template/', import.meta.url));
const FK_MIGRATION = '0015_template-add-foreign-key';
const BACKFILL_MIGRATION = '0016_template-backfill';

const API_PASSWORD = 'arch01c-api-test-only';
const BACKFILL_VALUE = 'en';

let pgc: TestPostgres;

beforeAll(async () => {
  // INFRA-04: the fixture creates the production-shape owner (NOSUPERUSER NOBYPASSRLS CREATEROLE)
  // that this file used to build by hand, and every database it hands out is owned by it.
  pgc = await startPostgres();
}, 180_000);
afterAll(async () => {
  await closeDatabase();
  await pgc?.stop();
});

/** The same database as `superUrl`, reached as the given login. */
function urlAs(superUrl: string, user: string, password: string): string {
  const u = new URL(superUrl);
  u.username = user;
  u.password = password;
  return u.toString();
}

interface Env {
  /** Container superuser: only for setup, planting rows and reading back; never runs a migration. */
  readonly superUrl: string;
  /** The non-superuser migrator that owns every table. */
  readonly migratorUrl: string;
}

/** A new empty database owned by the non-superuser migrator (made by the INFRA-04 fixture). */
async function newEnv(): Promise<Env> {
  const superUrl = await pgc.createDatabase();
  return { superUrl, migratorUrl: pgc.ownerUrl(superUrl) };
}

/** Migrates the 14 frozen migrations as the migrator and seeds tenants A and B. */
async function migrateAndSeed(env: Env): Promise<{ tenantA: string; tenantB: string }> {
  await migrate(env.migratorUrl);
  return seedTwoTenants(env.superUrl);
}

/** Drops the existing view -> user foreign key, so the fixture can add it (the "before" state). */
async function dropViewUserForeignKey(env: Env): Promise<void> {
  await withClient(env.superUrl, async (c) => {
    const { rows } = await c.query<{ conname: string }>(
      `SELECT conname FROM pg_constraint
        WHERE contype = 'f' AND conrelid = 'public.view'::regclass AND confrelid = 'public."user"'::regclass`,
    );
    expect(rows.length, 'setup: view has no foreign key to "user" to drop').toBeGreaterThan(0);
    for (const { conname } of rows) {
      await c.query(`ALTER TABLE public.view DROP CONSTRAINT ${c.escapeIdentifier(conname)}`);
    }
  });
}

/** Plants a view row whose personal-view owner does not exist. Superuser: the migrator cannot see or write it. */
async function plantOrphanView(env: Env, tenantId: string): Promise<void> {
  await withClient(env.superUrl, async (c) => {
    await c.query(
      `INSERT INTO public.view (tenant_id, title, visibility, visibility_user_id, conditions)
       VALUES ($1, 'Orphan view', 'user', gen_random_uuid(), '[]'::jsonb)`,
      [tenantId],
    );
  });
}

/** Reads a fixture file written by the architect; throws (so the test fails) while it is missing. */
function readTemplateFixture(name: string): string {
  return readFileSync(`${TEMPLATE_DIR}${name}`, 'utf8');
}

/** Runs `fn` with `sql` registered as an extra migration, always unregistering it. */
async function withExtraMigration(
  name: string,
  migrationSql: string,
  run: () => Promise<void>,
): Promise<void> {
  extra.set(`${name}.sql`, migrationSql);
  try {
    await run();
  } finally {
    extra.delete(`${name}.sql`);
  }
}

async function appliedMigrations(env: Env): Promise<string[]> {
  return withClient(env.superUrl, async (c) => {
    const { rows } = await c.query<{ name: string }>('SELECT name FROM schema_migration');
    return rows.map((r) => r.name);
  });
}

/** Counts rows the migrator itself can see in `table` (forced RLS, no tenant set). */
async function migratorVisibleRows(env: Env, table: string): Promise<number> {
  return withClient(env.migratorUrl, async (c) => {
    const { rows } = await c.query<{ n: string }>(`SELECT count(*) AS n FROM public.${table}`);
    return Number(rows[0]?.n);
  });
}

describe('@ARCH-01c Control: the gap exists without the template', () => {
  test('@ARCH-01c the migrator is not a superuser and does not bypass RLS', async () => {
    const env = await newEnv();
    await migrate(env.migratorUrl);
    await withClient(env.migratorUrl, async (c) => {
      const { rows } = await c.query<{ rolsuper: boolean; rolbypassrls: boolean }>(
        `SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`,
      );
      expect(rows[0]).toEqual({ rolsuper: false, rolbypassrls: false });
      const owners = await c.query<{ tableowner: string }>(
        `SELECT DISTINCT tableowner FROM pg_tables WHERE schemaname = 'public'`,
      );
      expect(owners.rows.map((r) => r.tableowner)).toEqual([OWNER_ROLE]);
    });
  });

  test('@ARCH-01c control: the same foreign key WITHOUT the template accepts an orphan row', async () => {
    const env = await newEnv();
    const { tenantA } = await migrateAndSeed(env);
    await dropViewUserForeignKey(env);
    await plantOrphanView(env, tenantA);
    // Guard: the orphan exists, yet the migrator (forced RLS, no tenant) cannot see it.
    await withClient(env.superUrl, async (c) => {
      const { rows } = await c.query<{ n: string }>(
        `SELECT count(*) AS n FROM public.view WHERE title = 'Orphan view'`,
      );
      expect(Number(rows[0]?.n)).toBe(1);
    });
    expect(await migratorVisibleRows(env, 'view')).toBe(0);

    await withClient(env.migratorUrl, async (c) => {
      // No template: Postgres validates the key against rows the migrator cannot see, and accepts it.
      await c.query(
        `ALTER TABLE public.view ADD CONSTRAINT view_control_fkey
           FOREIGN KEY (tenant_id, visibility_user_id) REFERENCES public."user" (tenant_id, id)`,
      );
      const { rows } = await c.query<{ convalidated: boolean }>(
        `SELECT convalidated FROM pg_constraint WHERE conname = 'view_control_fkey'`,
      );
      expect(rows[0]?.convalidated).toBe(true);
    });
  });

  test('@ARCH-01c control: an UPDATE WITHOUT the template changes no row', async () => {
    const env = await newEnv();
    await migrateAndSeed(env);
    await withClient(env.migratorUrl, async (c) => {
      const result = await c.query(`UPDATE public.ticket SET locale = '${BACKFILL_VALUE}'`);
      expect(result.rowCount).toBe(0);
    });
  });
});

describe('@ARCH-01c A foreign key is refused when a row has no parent', () => {
  test('@ARCH-01c the template foreign key fails with 23503 and is not recorded as applied', async () => {
    const env = await newEnv();
    const { tenantA } = await migrateAndSeed(env);
    await dropViewUserForeignKey(env);
    await plantOrphanView(env, tenantA);
    const fixture = readTemplateFixture('add-foreign-key.sql');

    let failure: unknown;
    await withExtraMigration(FK_MIGRATION, fixture, async () => {
      failure = await migrate(env.migratorUrl).then(
        () => undefined,
        (error: unknown) => error,
      );
    });

    expect(failure, 'the migration must fail').toBeInstanceOf(Error);
    expect((failure as Error).message).toContain(FK_MIGRATION);
    expect(((failure as Error).cause as { code?: string } | undefined)?.code).toBe('23503');
    // Rolled back: not recorded, and the key was not added.
    expect(await appliedMigrations(env)).not.toContain(FK_MIGRATION);
    await withClient(env.superUrl, async (c) => {
      const { rows } = await c.query(
        `SELECT 1 FROM pg_constraint
          WHERE contype = 'f' AND conrelid = 'public.view'::regclass AND confrelid = 'public."user"'::regclass`,
      );
      expect(rows).toEqual([]);
    });
  });

  test('@ARCH-01c the template foreign key is accepted when no row is an orphan', async () => {
    const env = await newEnv();
    await migrateAndSeed(env);
    await dropViewUserForeignKey(env);
    const fixture = readTemplateFixture('add-foreign-key.sql');

    await withExtraMigration(FK_MIGRATION, fixture, () => migrate(env.migratorUrl));

    expect(await appliedMigrations(env)).toContain(FK_MIGRATION);
    await withClient(env.superUrl, async (c) => {
      const { rows } = await c.query<{ convalidated: boolean }>(
        `SELECT convalidated FROM pg_constraint
          WHERE contype = 'f' AND conrelid = 'public.view'::regclass AND confrelid = 'public."user"'::regclass`,
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]?.convalidated).toBe(true);
    });
  });
});

describe('@ARCH-01c A data change reaches every tenant rows', () => {
  test('@ARCH-01c the template backfill changes the rows of tenant A and tenant B', async () => {
    const env = await newEnv();
    const { tenantA, tenantB } = await migrateAndSeed(env);
    await withClient(env.superUrl, async (c) => {
      await c.query(`UPDATE public.ticket SET locale = NULL`);
    });
    const fixture = readTemplateFixture('backfill.sql');

    await withExtraMigration(BACKFILL_MIGRATION, fixture, () => migrate(env.migratorUrl));

    // Read back as the application, in each tenant's own context.
    await withClient(env.superUrl, async (c) => {
      await c.query(`ALTER ROLE ${ROLES.api} PASSWORD '${API_PASSWORD}'`);
    });
    await connectDatabase({ connectionString: urlAs(env.superUrl, ROLES.api, API_PASSWORD) });
    try {
      for (const tenantId of [tenantA, tenantB]) {
        const locales = await withTenant(tenantId, async (tx) => {
          const result = await tx.execute<{ locale: string | null }>(
            sql`SELECT locale FROM ticket ORDER BY id`,
          );
          return result.rows.map((r) => r.locale);
        });
        // Guard against passing on an empty table.
        expect(locales.length, `tenant ${tenantId} has no ticket`).toBeGreaterThan(0);
        expect(locales.every((l) => l === BACKFILL_VALUE)).toBe(true);
      }
    } finally {
      await closeDatabase();
    }
  });
});

describe('@ARCH-01c A hidden data change fails loudly instead of skipping rows', () => {
  const GUARD_MIGRATION = '0015_guard-do-block';
  const GUARD_LINE = /^SET LOCAL row_security = off;.*\n/m;

  /** Plain SQL, no template: a DO block that updates every ticket without a locale, after the guard. */
  function readGuardFixture(): string {
    return readFileSync(
      fileURLToPath(new URL('./__fixtures__/migrations/guard/do-block.sql', import.meta.url)),
      'utf8',
    );
  }

  /** Locales of every ticket of every tenant, read as the superuser (setup and read-back only). */
  async function allLocales(env: Env): Promise<(string | null)[]> {
    return withClient(env.superUrl, async (c) => {
      const { rows } = await c.query<{ locale: string | null }>(`SELECT locale FROM public.ticket`);
      return rows.map((r) => r.locale);
    });
  }

  // Passes as soon as the fixture exists: the guard is plain SQL in the fixture, so no product code
  // is needed. It protects the guard rule against a Postgres change and the fixture against edits.
  test('@ARCH-01c a DO block after the guard and without the template fails with 42501 and is not recorded', async () => {
    const env = await newEnv();
    const { tenantA, tenantB } = await migrateAndSeed(env);
    await withClient(env.superUrl, async (c) => {
      await c.query(`UPDATE public.ticket SET locale = NULL`);
    });
    // Guard against passing on empty tables: both tenants hold tickets.
    const owners = await withClient(env.superUrl, async (c) => {
      const { rows } = await c.query<{ tenant_id: string }>(
        `SELECT DISTINCT tenant_id FROM public.ticket`,
      );
      return rows.map((r) => r.tenant_id);
    });
    expect(owners).toEqual(expect.arrayContaining([tenantA, tenantB]));
    expect(readGuardFixture()).toMatch(GUARD_LINE);

    let failure: unknown;
    await withExtraMigration(GUARD_MIGRATION, readGuardFixture(), async () => {
      failure = await migrate(env.migratorUrl).then(
        () => undefined,
        (error: unknown) => error,
      );
    });

    expect(failure, 'the migration must fail').toBeInstanceOf(Error);
    expect((failure as Error).message).toContain(GUARD_MIGRATION);
    expect(((failure as Error).cause as { code?: string } | undefined)?.code).toBe('42501');
    expect(await appliedMigrations(env)).not.toContain(GUARD_MIGRATION);
    // Nothing changed for either tenant.
    const locales = await allLocales(env);
    expect(locales.length).toBeGreaterThan(0);
    expect(locales.every((l) => l === null)).toBe(true);
  });

  test('@ARCH-01c control: the same DO block WITHOUT the guard succeeds, is recorded and changes no row', async () => {
    const env = await newEnv();
    await migrateAndSeed(env);
    await withClient(env.superUrl, async (c) => {
      await c.query(`UPDATE public.ticket SET locale = NULL`);
    });
    const withoutGuard = readGuardFixture().replace(GUARD_LINE, '');
    expect(withoutGuard).not.toMatch(/^SET LOCAL row_security/m);
    expect(withoutGuard).toContain('UPDATE ticket SET locale');

    await withExtraMigration(GUARD_MIGRATION, withoutGuard, () => migrate(env.migratorUrl));

    // The silent failure the guard exists to stop: applied, and no row changed.
    expect(await appliedMigrations(env)).toContain(GUARD_MIGRATION);
    const locales = await allLocales(env);
    expect(locales.length).toBeGreaterThan(0);
    expect(locales.every((l) => l === null)).toBe(true);
  });
});

describe('@ARCH-01c Every tenant table is sealed again after the template runs', () => {
  /** Real migrations, then the view/user key set-up, then the two template fixtures. */
  async function applyEverything(env: Env): Promise<void> {
    await migrate(env.migratorUrl);
    await dropViewUserForeignKey(env);
    extra.set(`${FK_MIGRATION}.sql`, readTemplateFixture('add-foreign-key.sql'));
    extra.set(`${BACKFILL_MIGRATION}.sql`, readTemplateFixture('backfill.sql'));
    try {
      await migrate(env.migratorUrl);
    } finally {
      extra.clear();
    }
  }

  /** Every `.down.sql` of the 14 frozen migrations from the newest to the oldest, as the migrator. */
  async function rollBackEverything(env: Env): Promise<void> {
    const downs = readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.down.sql'))
      .sort((a, b) => b.localeCompare(a));
    expect(downs.length).toBeGreaterThanOrEqual(14);
    await withClient(env.migratorUrl, async (c: pg.Client) => {
      for (const file of downs) {
        await c.query(readFileSync(`${MIGRATIONS_DIR}${file}`, 'utf8'));
      }
      // The fixtures have no down file; forget them so the second pass applies them again.
      await c.query(`DELETE FROM schema_migration WHERE name = ANY($1)`, [
        [FK_MIGRATION, BACKFILL_MIGRATION],
      ]);
    });
  }

  test('@ARCH-01c apply, roll back and apply again leaves the RLS lint empty', async () => {
    const env = await newEnv();
    await applyEverything(env);
    expect(await lintRls(env.superUrl)).toEqual([]);
    expect(await appliedMigrations(env)).toEqual(
      expect.arrayContaining([FK_MIGRATION, BACKFILL_MIGRATION]),
    );

    await rollBackEverything(env);
    expect(await appliedMigrations(env)).toEqual([]);

    await applyEverything(env);
    expect(await lintRls(env.superUrl)).toEqual([]);
  });

  test('@ARCH-01c every tenant table is forced after the template fixtures ran', async () => {
    const env = await newEnv();
    await applyEverything(env);
    await withClient(env.superUrl, async (c) => {
      const { rows } = await c.query<{ relname: string; relforcerowsecurity: boolean }>(
        `SELECT c.relname, c.relforcerowsecurity FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public' AND c.relname = ANY($1)`,
        [TENANT_TABLES],
      );
      expect(rows.length).toBe(TENANT_TABLES.length);
      expect(rows.filter((r) => !r.relforcerowsecurity).map((r) => r.relname)).toEqual([]);
    });
  });
});

describe('@INFRA-04 A migration that needs a superuser fails in CI', () => {
  const SUPERUSER_ONLY_MIGRATION = '0015_superuser-only-backfill';

  /** Plain SQL, no guard line: backfills ticket.locale, then makes the column NOT NULL. */
  function readSuperuserOnlyFixture(): string {
    return readFileSync(
      fileURLToPath(
        new URL('./__fixtures__/migrations/superuser-only/backfill-not-null.sql', import.meta.url),
      ),
      'utf8',
    );
  }

  /** Whether ticket.locale accepts NULL, read as the superuser (read-back only). */
  async function localeIsNullable(env: Env): Promise<boolean> {
    return withClient(env.superUrl, async (c) => {
      const { rows } = await c.query<{ is_nullable: string }>(
        `SELECT is_nullable FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'ticket' AND column_name = 'locale'`,
      );
      return rows[0]?.is_nullable === 'YES';
    });
  }

  /** Seeds both tenants and clears ticket.locale for all of them, so the backfill has rows to fill. */
  async function seedTicketsWithoutLocale(env: Env): Promise<void> {
    await migrateAndSeed(env);
    await withClient(env.superUrl, async (c) => {
      await c.query(`UPDATE public.ticket SET locale = NULL`);
      // Guard against passing on empty tables.
      const { rows } = await c.query<{ n: string }>(`SELECT count(*) AS n FROM public.ticket`);
      expect(Number(rows[0]?.n)).toBeGreaterThan(0);
    });
  }

  test('@INFRA-04 an unguarded backfill plus SET NOT NULL fails as the owner with 23502 and is not recorded', async () => {
    const env = await newEnv();
    await seedTicketsWithoutLocale(env);
    const fixture = readSuperuserOnlyFixture();
    expect(fixture).not.toMatch(/^\s*SET LOCAL row_security/m); // the file really has no guard line

    let failure: unknown;
    await withExtraMigration(SUPERUSER_ONLY_MIGRATION, fixture, async () => {
      failure = await migrate(env.migratorUrl).then(
        () => undefined,
        (error: unknown) => error,
      );
    });

    expect(failure, 'the migration must fail').toBeInstanceOf(Error);
    expect((failure as Error).message).toContain(
      `Migration ${SUPERUSER_ONLY_MIGRATION} failed and was rolled back`,
    );
    expect(((failure as Error).cause as { code?: string } | undefined)?.code).toBe('23502');
    expect(await appliedMigrations(env)).not.toContain(SUPERUSER_ONLY_MIGRATION);
    expect(await localeIsNullable(env)).toBe(true); // rolled back: the column is unchanged
  });

  // Not vacuous: shows the fixture is exactly the kind of file a superuser run lets through. Plain
  // SQL as the container superuser, not migrate(), which refuses that login (INFRA-04 scenario 2).
  test('@INFRA-04 control: the same file run directly as a superuser succeeds, which is how the bug stayed hidden', async () => {
    const env = await newEnv();
    await seedTicketsWithoutLocale(env);

    await withClient(env.superUrl, async (c) => {
      await c.query(readSuperuserOnlyFixture());
      const { rows } = await c.query<{ locale: string | null }>(`SELECT locale FROM public.ticket`);
      expect(rows.every((r) => r.locale === 'en')).toBe(true);
    });
    expect(await localeIsNullable(env)).toBe(false);
  });
});
