# Chat message sequence: send, number, store, fan out, acknowledge, reconnect (ARCH-05, ADR 0014, ADR 0010)

One message from a visitor to the agent who has the chat, a colleague who is only reading, then
a dropped connection. The message belongs to a **conversation**; no ticket, comment or
`ticket_event` takes part. The same steps run the other way when the agent writes: the socket
is on `/staff`, the credential is the session cookie, and the use case first checks that the
sender is the agent who has the chat. The record, the two numbers and the transaction are
ADR 0014; the acknowledgement, the two delivery paths, the client and the publishers are
ADR 0010 sections 4 to 9; rooms and handshakes are ADR 0009 with its amendment; the outbox and
its relay are ADR 0006 (`event-flow.md`). This file replaces the ARCH-02b version, which stored
a message as a comment on a ticket.

```mermaid
sequenceDiagram
  autonumber
  participant V as Visitor widget (socket on /visitor)
  participant G as API: socket gateway and REST (apps/api)
  participant U as sendConversationMessage (packages/services/src/chat)
  participant P as Postgres 18
  participant S as Valkey: the Socket.IO adapter stream
  participant W as Worker: outbox relay and realtime job
  participant A as Agent who has the chat (socket on /staff)
  participant C as Colleague, reading only (socket on /staff, chat:watch)

  Note over V,C: SEND
  V->>G: chat:send (conversation_id, client_msg_id, body), acknowledgement timeout 5 s
  G->>G: validate the payload. conversation_id must be the conversation of the JWT
  G->>G: wait behind earlier sends of this socket (one at a time)
  G->>U: sendConversationMessage(context, input)

  Note over U,P: NUMBER AND STORE, one transaction
  U->>P: BEGIN, set_config('app.tenant_id', tenant, true)
  U->>P: SELECT the conversation row FOR NO KEY UPDATE (the only lock, RLS hides other workspaces)
  U->>P: check the caller: the visitor of this conversation, or the agent who has it
  U->>P: look for a message with this conversation and client_msg_id

  alt a new message
    U->>P: per-conversation send limit (visitor only), then ended_at IS NULL
    U->>P: UPDATE conversation SET last_staff_seq + 1, last_seq + 1, last_visitor_message_at, oldest_unanswered_at RETURNING both numbers
    Note right of P: One statement gives both numbers under the row lock.<br/>A rollback undoes both: no gap in either.
    U->>P: INSERT conversation_message (public, seq, staff_seq, sender visitor, client_msg_id, body)
    U->>P: INSERT outbox_event conversation.message_created (conversation_id, message_id, staff_seq, seq, public)
    U->>P: COMMIT
    P-->>U: commit confirmed
    U-->>G: the stored message in both shapes, duplicate false

    Note over V,C: ACKNOWLEDGE, only now
    G-->>V: acknowledgement ok, with the message (seq and time)

    Note over V,C: FAN OUT, fast path
    G->>S: emitToRoom, staff shape, room t:TENANT:conversation:ID:staff in /staff
    G->>S: emitToRoom, visitor shape, room t:TENANT:conversation:ID:visitor in /visitor
    S-->>A: chat:message (staff ConversationMessage, with staff_seq and seq)
    S-->>C: chat:message, the same event: a colleague reads the chat as it happens
    S-->>V: chat:message (visitor ChatMessage). Dropped: that seq is already shown
  else the same client_msg_id was stored before by the same sender (a retry)
    U->>P: COMMIT, nothing written
    U-->>G: the stored message, duplicate true
    G-->>V: acknowledgement ok, duplicate true, the same seq. Nothing is emitted again
  else a refusal, an error or a failed COMMIT
    U->>P: ROLLBACK
    U-->>G: error (not_found, forbidden, chat_closed, rate_limited, conflict, unavailable)
    G-->>V: acknowledgement not ok, with the code. Nothing is emitted and no number is used
  end

  Note over V,C: FAN OUT, guaranteed path (ADR 0006 relay)
  P-->>W: NOTIFY outbox_event after COMMIT, or the 30-second sweep
  W->>P: claim the row, hand it to the realtime queue, mark it sent
  W->>S: publisher: chat:sync (last_seq, last_staff_seq) to the staff room, chat:sync (last_seq) to the visitor room
  S-->>A: chat:sync
  S-->>C: chat:sync
  S-->>V: chat:sync
  Note over V,C: A client that already holds that number does nothing.<br/>A client that is behind waits 250 ms, then reads what it lacks over REST.

  Note over V,C: A NOTE BY THE COLLEAGUE (never in a socket payload)
  C->>G: POST /conversations/ID/notes (REST, client_msg_id)
  G->>U: sendConversationMessage(public false)
  U->>P: same transaction: staff_seq + 1 only, seq stays, INSERT the note, outbox conversation.message_created. COMMIT
  W->>S: chat:sync with a higher last_staff_seq, to the staff room only
  S-->>A: chat:sync
  A->>G: GET /conversations/ID/messages?after_staff_seq=N (scope applied)
  G-->>A: the note. The visitor's room received nothing and its numbers have no hole

  Note over V,C: ORDER ON THE CLIENT
  A->>A: staff order by staff_seq, the visitor by seq. Next number: show. Higher: hold, 250 ms timer. Lower: drop

  Note over V,C: RECONNECT (the agent's connection dropped for 20 seconds)
  A->>G: reconnect with the session cookie
  G->>P: the staff handshake in full. The server joins the agent's own conversation rooms and inbox rooms afresh
  G-->>A: connected. The client sends chat:watch again for chats it was only reading
  A->>G: for each open chat: GET /conversations/ID, then messages and events after the last staff_seq shown
  G->>P: SELECT in the tenant transaction. RLS and conversationInScope apply
  G-->>A: what was missed, by number
  A->>G: chat:send for each unsent message, one at a time, each with its first client_msg_id
  Note over A,G: A message stored before the drop comes back as duplicate true. Nothing is stored twice.
```

## What the picture promises

- **The acknowledgement means stored.** The acknowledgement comes after `COMMIT` on every path.
  A failed `COMMIT` ends in a "not ok" answer and no emit.
- **Two orders, both without gaps.** The visitor's `seq` counts public messages only; staff's
  `staff_seq` counts everything staff see. Both are given by one statement under the
  conversation's row lock, in the same transaction as the message.
- **A retry never stores twice.** The lookup runs under the row lock, and
  `UNIQUE (tenant_id, conversation_id, client_msg_id)` backs it.
- **A lost emit is noticed.** The fast path is best effort. `chat:sync` is sent if and only if
  the message committed, and a client that is behind reads the difference.
- **A note never travels in a socket event,** and the visitor cannot count notes: a note takes
  a `staff_seq` and no `seq`, and nothing sent to `/visitor` carries `staff_seq`.
- **A colleague reads and cannot reply.** They receive the same staff events; a `chat:send`
  from them is refused by the use case (`forbidden`, `not_assigned`), under the row lock, so a
  send and a transfer cannot cross.
- **One lock.** The conversation row. No ticket row is locked by a message.
- **No ticket is written.** A message writes one `conversation_message` row and one outbox
  row: no `comment`, no `ticket_event`, no SLA timer, no trigger.

## What is not in this picture

- **The kick.** A use case that ends a right writes an `access.revoked` outbox event; a worker
  job disconnects the room (ADR 0010 section 8).
- **Lifecycle events** (`chat:agent_joined`, `chat:requeued`, `chat:ended`) and the inbox poke
  (`inbox:changed`): outbox, the same publisher, then a read by the client (ADR 0015
  sections 12 and 13; `chat-routing-states.md`).
- **Typing and "seen":** sent directly, never stored as events (ADR 0010 section 7). A
  visitor's typing reaches a colleague who is watching; a colleague's typing reaches nobody.
- **Valkey down:** both fan-out paths stop; the send, the store and the acknowledgement still
  run. Each API process tells its own sockets `realtime:degraded` and clients read every 5
  seconds (ADR 0010 section 5).
- **The visitor's reconnect** is the same with the `visitor_jwt`, the visitor handshake
  (ADR 0009 section 4 and its amendment) and
  `GET /widget/conversations/{id}/messages?after_seq=`.
- **Turning the chat into a ticket** (CHT-11): one transaction that locks the conversation and
  creates a ticket with a transcript note (ADR 0014 section 9). It is the only place a chat
  writes to a ticket.
- **Connection state recovery.** Drawn with recovery off, the recommendation for the MVP
  (ADR 0014 question 10). With it on, Socket.IO first replays what the adapter stream still
  holds, after the gate of ADR 0009 section 8; the reads above run either way.
