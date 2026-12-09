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
import { ProblemError } from '@helpdesk/api-spec/problems';
import type { UpdateTicketRequest } from '@helpdesk/api-spec/schemas/tickets.schema';
import type { z } from 'zod';
import { appendTicketEvent } from '../events/append-ticket-event';
import { lockTicket } from '../events/lock-ticket';
import { enqueueOutboxEvent } from '../outbox/enqueue-outbox-event';
import { ticketRepository } from './ticket.repository';
import { triggerRepository } from '../rules/trigger.repository';

/** Input for {@link updateTicket}. */
export interface UpdateTicketCommand {
  tenantId: TenantId;
  actor: Actor;
  /** Who caused the change; written to ticket_event.source (CLAUDE.md conventions). */
  source: EventSource;
  ticketId: TicketId;
  /** The ETag from If-Match; a mismatch is a 412 (ADR 0008 section 3). Omit only for system sources. */
  expectedVersion?: string;
  /** The validated request body: the handler passes it through, it never re-validates. */
  changes: z.output<typeof UpdateTicketRequest>;
}

/**
 * Applies `changes` to one ticket, runs active triggers once, and records every change.
 * Runs in one tenant transaction: RLS sees only `tenantId`'s rows, and the event and outbox rows
 * commit or roll back with the update.
 * @throws ProblemError `not_found` | `precondition_failed` (with the current ticket) | `unprocessable`
 */
export async function updateTicket(command: UpdateTicketCommand) {
  return withTenant(command.tenantId, async (tx) => {
    await lockTicket(tx, command.ticketId); // always first: the lock order of ADR 0006
    const current = await ticketRepository.findById(tx, command.ticketId);
    if (!current) throw new ProblemError('not_found', 'No such ticket.');
    if (command.expectedVersion && command.expectedVersion !== current.version) {
      throw new ProblemError('precondition_failed', 'The ticket changed since you read it.', {
        extensions: { ticket: current },
      });
    }

    // Pure: validates the status transition and returns the new ticket and what changed, already
    // split for history: `payload` (IDs, enum values, timestamps) and `freeText` (typed text).
    const result = applyTicketChanges(current, command.changes, command.actor);
    if (!result.ok) throw new ProblemError('unprocessable', result.detail, { errors: result.errors });

    const triggers = await triggerRepository.listActive(tx);
    const final = runTriggers(result.ticket, result.history, triggers); // pure, ordered by position

    const saved = await ticketRepository.save(tx, final.ticket);
    // One history row per source (ADR 0006). The helper parses payload and freeText against
    // @helpdesk/api-spec/events and refuses anything else: never pass a raw diff or a body.
    const step = await appendTicketEvent(tx, {
      ticketId: saved.id,
      source: command.source,
      actorId: command.actor.id,
      payload: result.history.payload,
      freeText: result.history.freeText,
    });
    for (const fired of final.fired) {
      await appendTicketEvent(tx, {
        ticketId: saved.id,
        source: `rule:trigger:${fired.id}`,
        actorId: null,
        payload: fired.history.payload,
        freeText: fired.history.freeText,
      });
    }
    // Notifications, webhooks and realtime fan-out happen in the worker after commit. One call per
    // event name that applies (ADR 0008 section 10); payloads are thin: IDs, enum values and seq.
    await enqueueOutboxEvent(tx, {
      type: 'ticket.updated',
      payload: {
        ticket_id: saved.id,
        ticket_event_seq: step.seq,
        changes: result.history.payload.changes,
      },
    });
    return saved;
  });
}
```
