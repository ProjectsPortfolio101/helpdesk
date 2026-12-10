# Event flow: from a ticket change to its side effects (ARCH-01b, ADR 0006)

One change, one transaction, then a hand-over that can be repeated safely. The tables are designed
in ADR 0006; the helpers are built later in `packages/services/src/events/` and
`packages/services/src/outbox/`, and the relay in `apps/worker/src/outbox/`.

```mermaid
sequenceDiagram
  autonumber
  participant C as Agent app, API client or widget
  participant U as Use case in apps/api (role helpdesk_api)
  participant P as Postgres 18
  participant R as Outbox relay in apps/worker (role helpdesk_worker)
  participant Q as BullMQ on Valkey
  participant J as Consumer job in apps/worker
  participant X as Outside system (webhook endpoint, email, Slack)

  C->>U: PATCH ticket 42 with If-Match
  U->>P: BEGIN, set_config('app.tenant_id', tenant A, true)
  U->>P: lock the ticket row, UPDATE ticket and ticket_metrics
  U->>P: INSERT ticket_event (source, actor, payload)
  Note right of P: A trigger locks the ticket and sets seq<br/>to the next number for that ticket.
  U->>P: INSERT outbox_event (type, thin payload), status pending
  Note right of P: A trigger queues NOTIFY outbox_event<br/>with the tenant ID. Not sent yet.
  U->>P: COMMIT
  Note over U,P: One COMMIT covers the ticket, its metrics, the history row and the outbox row.<br/>On ROLLBACK none of them exist and the doorbell never rings.
  U-->>C: 200 with the updated ticket
  P-->>R: NOTIFY outbox_event, payload tenant A
  Note over P,R: If the doorbell is missed, the 30-second sweep<br/>visits every tenant and finds the row.
  R->>P: BEGIN, set_config('app.tenant_id', tenant A, true)
  R->>P: SELECT pending rows due now, FOR UPDATE SKIP LOCKED, LIMIT 100
  Note right of P: RLS shows tenant A's rows only.<br/>A second relay skips rows this one holds.

  alt the row can be handed over
    R->>Q: add one job per interested queue, jobId = outbox_event.id, data tenantId and eventId
    R->>P: UPDATE status = sent, published_at = now(), attempts + 1
    R->>P: COMMIT
  else the row is poison (unknown type, payload fails its schema)
    R->>P: UPDATE attempts + 1, last_error, available_at = later (10 s up to 1 h)
    R->>P: COMMIT
    Note over P,R: The sweep claims it again when it is due.<br/>After the 8th failure the row becomes status = dead.
  else Valkey or Postgres is down
    R->>P: ROLLBACK
    Note over P,R: Nothing changes and no attempt is counted.<br/>The rows stay pending for the next doorbell or sweep.
  end

  Q->>J: deliver the job
  J->>P: BEGIN, set_config('app.tenant_id', job tenantId, true)
  J->>P: load the outbox row by eventId and the current ticket
  Note right of P: A tenantId and eventId that do not match<br/>find no row under RLS, and the job fails closed.

  alt the side effect works
    J->>X: send, carrying the event ID (X-Helpdesk-Event-Id)
    J->>P: record the result under the event ID and consumer name
    J->>P: COMMIT
  else it fails or times out
    J->>P: record the failed attempt, COMMIT
    J-->>Q: throw
    Q->>J: retry later with that queue's backoff
    Note over Q,J: After the last attempt the job stays in the queue's failed set.<br/>Failed jobs and dead outbox rows are the dead-letter queue admins see (OPS-03).
  end
```

## What the picture promises

- **Nothing is sent for a change that did not commit**, and nothing that committed is forgotten:
  the outbox row is part of the same transaction as the change (steps 2 to 6).
- **At least once, never zero times.** If the relay dies between steps 11 and 13, the rows are
  still `pending` and are handed over again. So a consumer may see the same event twice and must
  produce one effect: its key is the event ID plus its own name (ADR 0006, section 4).
- **A worker always knows whose data it holds.** The relay sets the tenant before it claims
  (step 9 comes before step 10, because RLS hides the table otherwise), and every job sets it
  again from its own payload (step 18).
- **Two meanings of "done".** `status = 'sent'` on the outbox row means handed to BullMQ. Whether
  the webhook or email itself succeeded is recorded by the consumer (for webhooks, in
  `webhook_delivery`).
- **Order is best effort.** History is ordered by `ticket_event.seq`. A consumer that needs order
  compares the `ticket_event_seq` in the payload and ignores an older event.

## What is not in this flow

- **The audit log.** `audit_event` is written inside the same transaction as the action it
  records, and does not use the outbox (ADR 0007).
- **Chat messages on the socket.** The API emits to the chat rooms straight after COMMIT and
  clients heal gaps from REST by `seq` (PRD section 16). ADR 0010 says which socket events ride
  the outbox: every one with a commit behind it, through the `realtime` queue and a worker job
  that publishes to the socket servers. The picture is `chat-message-sequence.md`.
