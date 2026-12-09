# Template: use case (application service)

**Copy to:** `packages/services/src/<aggregate>/<verb>-<noun>.ts`
**Test:** `<verb>-<noun>.integration.test.ts` beside it, with a cross-tenant case.
**Rules:** one exported function per file. It opens the tenant transaction, calls pure functions in
`@helpdesk/domain` and `@helpdesk/rules`, persists through repositories, records a `ticket_event` with a
`source`, and writes side effects to the outbox. Never sends email, calls a webhook or emits a socket event inline.

```ts
// Use case: update a ticket's fields as an actor, with triggers and outbox. Stories: TKT-01, RUL-03.
import { withTenant } from '@helpdesk/db/tenant';
import { applyTicketChanges } from '@helpdesk/domain/ticket/lifecycle';
import { runTriggers } from '@helpdesk/rules/evaluate';
import type { Actor, EventSource, TenantId, TicketId } from '@helpdesk/domain/shared/ids';
import type { UpdateTicketInput } from '@helpdesk/api-spec/schemas/ticket.schema';
import { AppError } from '../errors/app-error';
import { recordTicketEvent } from '../events/record-ticket-event';
import { enqueueOutbox } from '../outbox/enqueue-outbox';
import { ticketRepository } from './ticket.repository';
import { triggerRepository } from '../rules/trigger.repository';

/** Input for {@link updateTicket}. */
export interface UpdateTicketCommand {
  tenantId: TenantId;
  actor: Actor;
  /** Who caused the change; written to ticket_event.source (CLAUDE.md conventions). */
  source: EventSource;
  ticketId: TicketId;
  /** updated_at etag from If-Match; a mismatch is a 412 (PRD 15). Omit only for system sources. */
  expectedVersion?: string;
  changes: UpdateTicketInput;
}

/**
 * Applies `changes` to one ticket, runs active triggers once, and records every change.
 * Runs in one tenant transaction: RLS sees only `tenantId`'s rows, and the event and outbox rows
 * commit or roll back with the update.
 * @throws AppError `ticket.not_found` | `ticket.version_conflict` | `ticket.invalid_transition`
 */
export async function updateTicket(command: UpdateTicketCommand) {
  return withTenant(command.tenantId, async (tx) => {
    const current = await ticketRepository.findForUpdate(tx, command.ticketId);
    if (!current) throw new AppError('ticket.not_found');
    if (command.expectedVersion && command.expectedVersion !== current.version) {
      throw new AppError('ticket.version_conflict', { current });
    }

    // Pure: validates the status transition and returns the field-level diff.
    const result = applyTicketChanges(current, command.changes, command.actor);
    if (!result.ok) throw new AppError('ticket.invalid_transition', { reason: result.reason });

    const triggers = await triggerRepository.listActive(tx);
    const final = runTriggers(result.ticket, result.diff, triggers); // pure, ordered by position

    const saved = await ticketRepository.save(tx, final.ticket);
    await recordTicketEvent(tx, { ticket: saved, actor: command.actor, source: command.source, diff: result.diff });
    for (const fired of final.fired) {
      await recordTicketEvent(tx, { ticket: saved, actor: null, source: `rule:trigger:${fired.id}`, diff: fired.diff });
    }
    // Notifications, webhooks and realtime fan-out happen in the worker after commit.
    await enqueueOutbox(tx, { type: 'ticket.updated', ticketId: saved.id, changes: result.diff });
    return saved;
  });
}
```
