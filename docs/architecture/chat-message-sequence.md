# Chat message sequence: send, number, store, fan out, acknowledge, reconnect (ARCH-02b, ADR 0010)

One message from a visitor to an agent, then a dropped connection. The same steps run the other
way when the agent writes: the socket is on `/staff`, the credential is the session cookie and
the history step's source is `agent`. Rooms, the two handshakes and the recovery gate are
ADR 0009; the transaction, the acknowledgement and the two delivery paths are ADR 0010; the
outbox and its relay are ADR 0006 (`event-flow.md`).

```mermaid
sequenceDiagram
  autonumber
  participant V as Visitor widget (socket on /visitor)
  participant G as API: socket gateway and REST (apps/api)
  participant U as sendChatMessage (packages/services/src/chat)
  participant P as Postgres 18
  participant S as Valkey: the Socket.IO adapter stream
  participant W as Worker: outbox relay and realtime job
  participant A as Agent app (socket on /staff)

  Note over V,A: SEND
  V->>G: chat:send (chat_session_id, client_msg_id, body), acknowledgement timeout 5 s
  G->>G: validate the payload. chat_session_id must be the chat of the JWT (ADR 0009 section 5)
  G->>G: wait behind earlier sends of this socket (one at a time)
  G->>U: sendChatMessage(context, input)

  Note over U,P: NUMBER AND STORE, one transaction
  U->>P: BEGIN, set_config('app.tenant_id', tenant, true)
  U->>P: read chat_session by ID, no lock, to find the ticket
  U->>P: lockTicket: SELECT the ticket row FOR NO KEY UPDATE
  Note right of P: The ticket row is locked before the chat row (ADR 0006).<br/>Two chat flows can then never wait on each other.
  U->>P: look for a comment with this ticket and client_msg_id

  alt a new message
    U->>P: UPDATE chat_session SET last_seq = last_seq + 1 WHERE state is queued or active, RETURNING last_seq
    Note right of P: Locks the chat row, checks the chat is open<br/>and gives the number. A rollback undoes it: no gap.
    U->>P: INSERT comment (public, chat_seq, client_msg_id)
    U->>P: INSERT ticket_event (source end_user, the requester as actor, comment_id)
    U->>P: INSERT outbox_event chat.message_created (chat_session_id, ticket_id, comment_id, chat_seq)
    U->>P: COMMIT
    P-->>U: commit confirmed
    U-->>G: the stored message in both shapes, duplicate false

    Note over V,A: ACKNOWLEDGE, only now
    G-->>V: acknowledgement ok, with the message (its number and time)

    Note over V,A: FAN OUT, fast path
    G->>S: emitToRoom, staff shape, room t:TENANT:chat:CHAT in /staff
    G->>S: emitToRoom, visitor shape, room t:TENANT:chat:CHAT in /visitor
    S-->>A: chat:message with the Comment record
    S-->>V: chat:message with the ChatMessage record. Dropped: that number is already shown
  else the same client_msg_id was stored before (a retry)
    U->>P: COMMIT, nothing written
    U-->>G: the stored message, duplicate true
    G-->>V: acknowledgement ok, duplicate true, the same number. Nothing is emitted again
  else a refusal, an error or a failed COMMIT
    U->>P: ROLLBACK
    U-->>G: error
    G-->>V: acknowledgement not ok, with a code. Nothing is emitted and no number is used
  end

  Note over V,A: FAN OUT, guaranteed path (ADR 0006 relay)
  P-->>W: NOTIFY outbox_event after COMMIT, or the 30-second sweep
  W->>P: claim the row, hand it to the realtime queue, mark it sent
  W->>S: publisher (Redis Streams emitter): chat:sync with last_seq, to both chat rooms
  S-->>A: chat:sync
  S-->>V: chat:sync
  Note over V,A: A client that already holds that number does nothing.<br/>A client that is behind waits 250 ms, then reads the messages after its last number over REST.

  Note over V,A: ORDER ON THE CLIENT
  A->>A: next number: show it. A higher number: hold it and start a 250 ms timer. A lower one: drop it
  opt the hole is still there after 250 ms
    A->>G: GET /tickets/TICKET/comments with after_chat_seq = last number shown
    G->>P: SELECT comments of the ticket WHERE chat_seq is higher, in the tenant transaction
    G-->>A: the missing messages, shown in number order
  end

  Note over V,A: RECONNECT (the agent's connection dropped for 20 seconds)
  A->>G: reconnect with the session cookie, plus the pid and offset Socket.IO remembers
  G->>S: restoreSession: read and delete the stored session of that pid, read the events since the offset
  G->>P: recovery gate, before anything is sent: revalidate(stored identity, stored rooms) in the tenant transaction (ADR 0009 section 8, step 1)

  alt a session was stored, the gate passes and the offset is still in the stream
    G-->>A: missed events replayed
    G->>P: the staff handshake in full on the cookie presented now (ADR 0009 section 8, step 3)
    G-->>A: connected, recovered is true
  else the gate refuses, no session is stored, the offset was trimmed, or Valkey fails
    Note right of S: Not an error: Socket.IO builds a plain connection.
    G->>P: the staff handshake in full. The server joins the rooms afresh
    G-->>A: connected, recovered is false. The client asks for its watched rooms again
  end

  Note over A,G: Always, recovered or not
  A->>G: for each open chat: read the chat session, and the comments after the last number shown
  G->>P: SELECT in the tenant transaction. RLS and the IAM-06 scope apply
  G-->>A: missed messages. Any the replay already delivered are dropped by number
  A->>G: chat:send for each unsent message, one at a time, each with its first client_msg_id
  Note over A,G: A message that was stored before the drop comes back as duplicate true.<br/>Nothing is stored twice.
```

## What the picture promises

- **The acknowledgement means stored.** Step 16 comes after steps 13 and 14 on every path. A
  failed `COMMIT` ends in a "not ok" answer and no emit (steps 24 to 26).
- **One order for everyone.** The number is given under the chat row's lock inside the same
  transaction as the comment (steps 9 and 10), so it has no gaps and both sides sort by it.
- **A retry never stores twice.** The lookup of step 8 runs under the ticket lock, and
  `UNIQUE (tenant_id, ticket_id, client_msg_id)` backs it.
- **A lost emit is noticed.** Steps 17 to 20 are best effort. Steps 27 to 31 are sent if and
  only if the message committed, and a client that is behind reads the difference.
- **A reconnect proves its rights before anything is replayed** (step 38 comes before step 39),
  and reads by number afterwards whatever recovery did (steps 44 to 46).
- **The lock order is the ticket row, then the chat row** (steps 7 and 9), as ADR 0006 requires.

## What is not in this picture

- **The kick.** A use case that ends a right writes an `access.revoked` outbox event; a worker
  job disconnects the room through the same publisher as step 29 (ADR 0010 section 8).
- **Lifecycle events** (`chat:agent_joined`, `chat:ended`): outbox, the same publisher, then one
  read of the chat session by the client (ADR 0010 section 6).
- **Typing and "seen":** sent directly, never stored as events (ADR 0010 section 7).
- **Valkey down:** steps 17 to 20 and 29 to 31 stop; steps 1 to 16 still run. Each API process
  tells its own sockets `realtime:degraded` and clients read every 5 seconds (ADR 0010
  section 5).
- **The visitor's reconnect** is the same with the `visitor_jwt` in place of the cookie, the
  visitor handshake (ADR 0009 section 4) and `GET /chat/sessions/{id}/messages?after_seq=`.
- **Presence and routing:** ADR 0011 (presence) and ADR 0012 (chat routing), with their own
  diagrams in `chat-routing-states.md`.
- **Recovery off.** The RECONNECT part is drawn with connection state recovery on. Off is the
  recommendation for the MVP (ADR 0009 section 8, ADR 0010 question 7). Then no session is
  stored, the gate and the first branch of the `alt` never run, and every reconnect takes the
  second branch: a plain connection, then the read by number.
