// Deliberately broken tables for the ARCH-01a migration-lint test: each has tenant_id but breaks one RLS rule.
// Applied to a migrated test database only; never part of the real schema.

/** One broken-table fixture: a name and the SQL that creates it. */
export interface LeakyTable {
  readonly name: string;
  readonly sql: string;
}

const POLICY = `USING (tenant_id = current_setting('app.tenant_id', true)::uuid)`;

/** Tables the lint must name. Every one carries tenant_id, so any tenant-owned detection finds it. */
export const LEAKY_TABLES: readonly LeakyTable[] = [
  {
    name: 'fixture_no_policy',
    sql: `CREATE TABLE public.fixture_no_policy (id uuid PRIMARY KEY, tenant_id uuid NOT NULL);
          ALTER TABLE public.fixture_no_policy ENABLE ROW LEVEL SECURITY;
          ALTER TABLE public.fixture_no_policy FORCE ROW LEVEL SECURITY;`,
  },
  {
    name: 'fixture_rls_not_enabled',
    sql: `CREATE TABLE public.fixture_rls_not_enabled (id uuid PRIMARY KEY, tenant_id uuid NOT NULL);
          CREATE POLICY p ON public.fixture_rls_not_enabled ${POLICY};`,
  },
  {
    name: 'fixture_rls_not_forced',
    sql: `CREATE TABLE public.fixture_rls_not_forced (id uuid PRIMARY KEY, tenant_id uuid NOT NULL);
          ALTER TABLE public.fixture_rls_not_forced ENABLE ROW LEVEL SECURITY;
          CREATE POLICY p ON public.fixture_rls_not_forced ${POLICY};`,
  },
  {
    name: 'fixture_policy_ignores_tenant',
    sql: `CREATE TABLE public.fixture_policy_ignores_tenant (id uuid PRIMARY KEY, tenant_id uuid NOT NULL);
          ALTER TABLE public.fixture_policy_ignores_tenant ENABLE ROW LEVEL SECURITY;
          ALTER TABLE public.fixture_policy_ignores_tenant FORCE ROW LEVEL SECURITY;
          CREATE POLICY p ON public.fixture_policy_ignores_tenant USING (true);`,
  },
];
