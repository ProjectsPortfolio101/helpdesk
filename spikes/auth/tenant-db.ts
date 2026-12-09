/**
 * Tenant transaction for the spike (ARCH-02c, throwaway).
 *
 * `withTenant` opens one transaction as the non-bypass app role, sets `app.tenant_id` for that
 * transaction only, and makes the transaction the "current database" for everything that runs
 * inside it. `tenantBoundDb` is what Better Auth's Drizzle adapter is given: it has no connection of
 * its own and forwards every call to the current tenant transaction. Called outside `withTenant`
 * it throws, so Better Auth can never run a query without a tenant (and if it somehow did, RLS
 * would return nothing because `app.tenant_id` is unset).
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { Pool } from 'pg';

type Db = NodePgDatabase;
/** The transaction handle Drizzle passes to a `db.transaction` callback. */
export type TenantTx = Parameters<Parameters<Db['transaction']>[0]>[0];

export interface TenantDb {
  /** Runs `fn` in one transaction with `app.tenant_id` set to `tenantId`. Commits unless `fn` throws. */
  withTenant: <T>(tenantId: string, fn: (tx: TenantTx) => Promise<T>) => Promise<T>;
  /** Hand this to the Better Auth Drizzle adapter. */
  tenantBoundDb: Db;
}

export function createTenantDb(appPool: Pool): TenantDb {
  const db = drizzle({ client: appPool });
  const current = new AsyncLocalStorage<TenantTx>();

  const withTenant: TenantDb['withTenant'] = (tenantId, fn) =>
    db.transaction(async (tx) => {
      // set_config(..., true) is SET LOCAL with a bind parameter: it ends with the transaction, so a
      // pooled connection never carries one request's tenant into the next.
      await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`);
      return current.run(tx, () => fn(tx));
    });

  const tenantBoundDb = new Proxy(db, {
    get(target, property) {
      // Static metadata (table relations) is safe to read without a tenant; queries are not.
      if (property === '_' || property === '$client' || typeof property === 'symbol') {
        return Reflect.get(target, property) as unknown;
      }
      const tx = current.getStore();
      if (!tx) {
        throw new Error(
          `auth database call "${String(property)}" outside withTenant(): no tenant is set`,
        );
      }
      const value = Reflect.get(tx, property) as unknown;
      return typeof value === 'function' ? (value.bind(tx) as unknown) : value;
    },
  });

  return { withTenant, tenantBoundDb };
}
