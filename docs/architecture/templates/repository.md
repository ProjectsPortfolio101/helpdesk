# Template: repository

**Copy to:** `packages/services/src/<aggregate>/<aggregate>.repository.ts`
**Test:** covered by the use-case integration tests; add `<aggregate>.repository.integration.test.ts`
only for non-trivial queries (search, pagination).
**Rules:** Drizzle queries only. Every function takes the transaction `tx` from `withTenant`, so it can
never run outside a tenant scope. No business rules, no `select *`, no tenant filter as the only guard
(RLS isolates; an explicit `tenant_id` filter is allowed for index use). Cursor pagination only.

```ts
// Data access for tickets. Story: TKT-01. Schema: packages/db/src/schema/tickets.ts (ARCH-01a).
import { and, desc, eq, lt } from 'drizzle-orm';
import { tickets } from '@helpdesk/db/schema/tickets';
import type { TenantTx } from '@helpdesk/db/tenant';
import type { Ticket, TicketId } from '@helpdesk/domain/ticket/ticket.types';
import { toTicket, toTicketRow } from './ticket.mapper';

/** Columns read by the agent app; listed explicitly so new columns are never leaked by accident. */
const ticketColumns = {
  id: tickets.id,
  number: tickets.number,
  subject: tickets.subject,
  status: tickets.status,
  priority: tickets.priority,
  assigneeId: tickets.assigneeId,
  groupId: tickets.groupId,
  updatedAt: tickets.updatedAt,
};

/** Ticket persistence. Every method must be called inside `withTenant` (RLS relies on app.tenant_id). */
export const ticketRepository = {
  /** Loads one ticket and locks its row until the transaction ends (prevents lost updates). */
  async findForUpdate(tx: TenantTx, id: TicketId): Promise<Ticket | undefined> {
    const [row] = await tx.select(ticketColumns).from(tickets).where(eq(tickets.id, id)).for('update');
    return row ? toTicket(row) : undefined;
  },

  /** Writes the ticket and returns it with its new version (updated_at). */
  async save(tx: TenantTx, ticket: Ticket): Promise<Ticket> {
    const [row] = await tx
      .update(tickets)
      .set(toTicketRow(ticket))
      .where(eq(tickets.id, ticket.id))
      .returning(ticketColumns);
    return toTicket(row!);
  },

  /** One page of a group's open tickets, newest first; `after` is the previous page's last updated_at. */
  async pageOpenByGroup(tx: TenantTx, groupId: string, size: number, after?: Date) {
    return tx
      .select(ticketColumns)
      .from(tickets)
      .where(and(eq(tickets.groupId, groupId), eq(tickets.status, 'open'), after ? lt(tickets.updatedAt, after) : undefined))
      .orderBy(desc(tickets.updatedAt))
      .limit(size + 1); // one extra row tells the caller whether there is a next page
  },
};
```
