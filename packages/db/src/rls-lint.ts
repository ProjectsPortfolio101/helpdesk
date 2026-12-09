// RLS lint (ARCH-01a, ADR 0002): reads the catalog of a migrated database and reports every
// tenant-owned table that is not sealed. It checks the result of the migrations, not their text,
// so it cannot be fooled by SQL that looks right but was never applied.
import pg from 'pg';
import { TENANT_TABLES } from './tables.ts';

/** One unsealed table and everything wrong with it (problems joined with "; "). */
export interface RlsProblem {
  readonly table: string;
  readonly problem: string;
}

/**
 * The one policy expression ADR 0002 allows, as PostgreSQL 18 prints it back from the catalog
 * (compared with whitespace removed). `nullif(..., '')` turns an unset or empty setting into NULL,
 * so the comparison is never true and never an error: no context means zero rows.
 * If a PostgreSQL upgrade changes how expressions are printed, this lint fails loudly on every
 * table; update the string here after checking the new output by hand.
 */
const TENANT_PREDICATE =
  "(tenant_id=(NULLIF(current_setting('app.tenant_id'::text,true),''::text))::uuid)";

/** The source to write in a migration; quoted in problem messages so the fix can be pasted. */
const TENANT_PREDICATE_SQL = "tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid";

interface TableRow {
  table_name: string;
  rls_enabled: boolean;
  rls_forced: boolean;
  tenant_id_type: string | null;
  tenant_id_not_null: boolean | null;
}

interface PolicyRow {
  table_name: string;
  policy_name: string;
  permissive: boolean;
  command: 'r' | 'a' | 'w' | 'd' | '*';
  using_expr: string | null;
  check_expr: string | null;
}

interface ForeignKeyRow {
  table_name: string;
  constraint_name: string;
  references_table: string;
}

const squash = (expr: string | null): string => (expr ?? '').replaceAll(/\s+/g, '');

/** What is wrong with one policy, or undefined when it is the ADR 0002 rule or only narrows access. */
function policyProblem(policy: PolicyRow): string | undefined {
  // A restrictive policy can only remove rows (it is ANDed with the others), so any shape is safe.
  if (!policy.permissive) return undefined;
  const readsRows = policy.command !== 'a'; // every command but INSERT filters existing rows
  const writesRows = policy.command === '*' || policy.command === 'a' || policy.command === 'w';
  if (readsRows && squash(policy.using_expr) !== TENANT_PREDICATE) {
    return `policy ${policy.policy_name} USING is not (${TENANT_PREDICATE_SQL})`;
  }
  if (writesRows && squash(policy.check_expr) !== TENANT_PREDICATE) {
    return `policy ${policy.policy_name} WITH CHECK is not (${TENANT_PREDICATE_SQL})`;
  }
  return undefined;
}

/**
 * Lints tenant isolation in the database at `connectionString` (any role that can read the catalog).
 *
 * Checked tables: every name in `TENANT_TABLES`, plus every `public` table that has a `tenant_id`
 * column (so a table left off the list is still checked). For each one:
 *  - it exists and has `tenant_id uuid NOT NULL`;
 *  - row-level security is enabled and forced (forced = the table owner obeys it too);
 *  - it has at least one permissive policy, and every permissive policy is exactly the ADR 0002
 *    rule in USING and in WITH CHECK, so reads and writes are both sealed and a missing or empty
 *    `app.tenant_id` gives zero rows, never an error;
 *  - every foreign key to another tenant-owned table includes `tenant_id`, so a row can never
 *    point at another tenant's row.
 *
 * @returns one entry per table with a problem; an empty array means every table is sealed.
 */
export async function lintRls(connectionString: string): Promise<RlsProblem[]> {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    const tables = await client.query<TableRow>(`
      SELECT c.relname AS table_name,
             c.relrowsecurity AS rls_enabled,
             c.relforcerowsecurity AS rls_forced,
             format_type(a.atttypid, a.atttypmod) AS tenant_id_type,
             a.attnotnull AS tenant_id_not_null
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      LEFT JOIN pg_attribute a
        ON a.attrelid = c.oid AND a.attname = 'tenant_id' AND a.attnum > 0 AND NOT a.attisdropped
      WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')`);
    const policies = await client.query<PolicyRow>(`
      SELECT c.relname AS table_name,
             p.polname AS policy_name,
             p.polpermissive AS permissive,
             p.polcmd AS command,
             pg_get_expr(p.polqual, p.polrelid) AS using_expr,
             pg_get_expr(p.polwithcheck, p.polrelid) AS check_expr
      FROM pg_policy p
      JOIN pg_class c ON c.oid = p.polrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'`);
    // Foreign keys between two tables that both have tenant_id, where tenant_id is missing from
    // the referencing columns or from the referenced columns.
    const looseForeignKeys = await client.query<ForeignKeyRow>(`
      SELECT c.relname AS table_name, con.conname AS constraint_name, rc.relname AS references_table
      FROM pg_constraint con
      JOIN pg_class c ON c.oid = con.conrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_class rc ON rc.oid = con.confrelid
      JOIN pg_attribute a
        ON a.attrelid = con.conrelid AND a.attname = 'tenant_id' AND NOT a.attisdropped
      JOIN pg_attribute ra
        ON ra.attrelid = con.confrelid AND ra.attname = 'tenant_id' AND NOT ra.attisdropped
      WHERE n.nspname = 'public' AND con.contype = 'f'
        AND NOT (a.attnum = ANY (con.conkey) AND ra.attnum = ANY (con.confkey))`);

    const byName = new Map(tables.rows.map((t) => [t.table_name, t]));
    const names = new Set<string>(TENANT_TABLES);
    for (const t of tables.rows) if (t.tenant_id_type !== null) names.add(t.table_name);

    const problems: RlsProblem[] = [];
    for (const name of [...names].sort((a, b) => a.localeCompare(b))) {
      const table = byName.get(name);
      if (!table) {
        problems.push({
          table: name,
          problem: 'listed in TENANT_TABLES but missing from the database',
        });
        continue;
      }
      const found: string[] = [];
      if (table.tenant_id_type === null) found.push('no tenant_id column');
      else if (table.tenant_id_type !== 'uuid')
        found.push(`tenant_id is ${table.tenant_id_type}, not uuid`);
      else if (!table.tenant_id_not_null) found.push('tenant_id is nullable');
      if (!table.rls_enabled) found.push('row-level security is not enabled');
      if (!table.rls_forced) found.push('row-level security is not forced');

      const own = policies.rows.filter((p) => p.table_name === name);
      if (!own.some((p) => p.permissive)) found.push('no policy using app.tenant_id');
      for (const policy of own) {
        const problem = policyProblem(policy);
        if (problem) found.push(problem);
      }
      for (const fk of looseForeignKeys.rows.filter((f) => f.table_name === name)) {
        found.push(
          `foreign key ${fk.constraint_name} to ${fk.references_table} does not include tenant_id`,
        );
      }
      if (found.length > 0) problems.push({ table: name, problem: found.join('; ') });
    }
    return problems;
  } finally {
    await client.end();
  }
}
