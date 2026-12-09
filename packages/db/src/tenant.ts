// withTenant(): the only way application code reaches tenant data (ARCH-01a, ADR 0002).
// It opens one transaction and sets app.tenant_id for that transaction only, so every RLS policy
// sees exactly one tenant and the setting cannot leak to the next user of a pooled connection.
import { AsyncLocalStorage } from 'node:async_hooks';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { getDatabase } from './client.ts';

/**
 * The transaction handed to the callback of {@link withTenant}. Repositories take it as their
 * first argument, so a query cannot be written outside a tenant scope.
 */
export type TenantTx = Parameters<Parameters<NodePgDatabase['transaction']>[0]>[0];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The tenant of the `withTenant` call this async context is inside, if any. */
const activeTenant = new AsyncLocalStorage<string>();

/**
 * Runs `fn` in one database transaction scoped to `tenantId`.
 *
 * - `set_config('app.tenant_id', tenantId, true)` is transaction-local: it is gone at COMMIT or
 *   ROLLBACK, which keeps it safe behind a transaction-mode connection pooler.
 * - Everything `fn` does through `tx` commits together, or rolls back together if `fn` throws.
 * - RLS then limits every read and write to that tenant, whatever the query says.
 *
 * Do not nest calls: pass `tx` down instead. A nested call would take a second connection and a
 * second transaction, which breaks atomicity and can exhaust the pool.
 *
 * @param tenantId the tenant's UUID, from the authenticated session or the job payload, never
 * from a request body.
 * @throws TypeError if `tenantId` is not a UUID (a missing tenant fails closed before any query).
 * @throws Error if called inside another `withTenant`.
 */
export async function withTenant<T>(
  tenantId: string,
  fn: (tx: TenantTx) => Promise<T>,
): Promise<T> {
  if (typeof tenantId !== 'string' || !UUID.test(tenantId)) {
    throw new TypeError('withTenant needs a tenant id (UUID); refusing to run without one.');
  }
  if (activeTenant.getStore() !== undefined) {
    throw new Error('withTenant cannot be nested; pass the transaction (tx) down instead.');
  }
  return getDatabase().transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.tenant_id', ${tenantId}, true)`);
    return activeTenant.run(tenantId, () => fn(tx));
  });
}
