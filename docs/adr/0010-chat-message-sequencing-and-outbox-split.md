# ADR 0010: A chat message is numbered and stored in one transaction, acknowledged only after the commit, and healed by its number; every socket event with a commit behind it rides the outbox

- Status: **Superseded in part by ADR 0014** (ARCH-05, #212, 10 Dec 2026: a conversation is its
  own record, not a ticket). Sections 1, 2, 3, 10, 11 and 12, "Differences", the fitness table and
  the G0 questions are replaced and must not be built. Sections 4 to 9 stand, read with the
  substitutions in ADR 0014 section 12. Each section below says which it is. Nothing is deleted.
- Deciders: Mohsin, on the architect's recommendation. Needs security review (CLAUDE.md rule 5).
- Story: ARCH-02b (#114). Builds on ADR 0001 (Socket.IO 4.8, Redis Streams adapter),
  ADR 0006 (event log, outbox, lock order), ADR 0008 sections 10, 11 and 14 (event payloads,
  visitor credentials) and ADR 0009 (namespaces, rooms, the recovery gate). ADR 0011
  (presence), ADR 0012 (routing) and ADR 0013 (the unverified requester) follow it.
- **Superseded in part by ADR 0012 section 10:** chat offers and the queue are Postgres rows
  whose events ride the outbox, the re-queue event is `chat.requeued`, and `chat.ended` gains
  `reason`. Sections 7 and 10 and the follow-ups mark each place.
  **ADR 0012 is itself superseded by ADR 0015 (ARCH-05):** read ADR 0015 section 12 for these
  events. Queue counts no longer exist (ADR 0011 D4).
- **Amended by ARCH-06 (13 Dec 2026):** two cells of the kick table in section 8 ("Who
  enqueues") are marked where they stand: sign-out and `revokeSessions` are use cases in
  `packages/services` (ADR 0005 K8), not code in `apps/api/src/auth/`. Nothing else changes.
- Longer than one page on purpose: it is realtime-dev's brief for CHT-05a and CHT-10.
- Changed in fix round 1 (10 Dec 2026) after the reviews of PR #186: question 7 carries the
  conditions for keeping recovery on, and nothing that is not public goes to the `/staff` chat
  room (security finding M1); a per-chat send limit, a cap on sockets per chat, a small
  `maxHttpBufferSize` and a realtime Valkey with nothing on disk (sections 8 and 9, question 6,
  finding M3); a cross-workspace section (12) and its fitness row (QA); the parts ADR 0012
  supersedes are marked (code review).

## Context

PRD section 16 gives the message flow in six lines. It does not say what happens when the
database fails after the client was told "sent", how a retry is recognised, how a client notices
a message it never received, or how code that has no socket (a REST handler, a worker job) tells
the sockets anything. Five failures to prevent:

1. A message is acknowledged and then lost. An earlier attempt elsewhere acknowledged before the
   commit; the sender saw a tick for a message that was rolled back.
2. A retry stores the message twice.
3. Two people see the messages in different orders, or one of them never gets a message and
   nothing notices.
4. A socket event announces a change that was rolled back, or a committed change (a revoked
   session, an ended chat) is never announced.
5. An internal note reaches a visitor, or a visitor can tell that one was written.

**Findings that shape the decision.** Read in the published packages, not run (10 Dec 2026):
`socket.io` 4.8.4, `socket.io-adapter` 2.5.9, `@socket.io/redis-streams-adapter` 0.3.1,
`@socket.io/redis-streams-emitter` 0.1.1.

- **F1. A Redis Streams emitter exists:** `@socket.io/redis-streams-emitter` 0.1.1 (same
  maintainers, published Nov 2025, about 250 lines, tested by them against Valkey and `ioredis`).
  A process with no Socket.IO server can emit to a room and disconnect a room in any namespace.
  Two limits: it writes to one stream name only (so the adapter's `streamCount` must stay 1), and
  it has **its own `maxLen`, default 10,000, applied on every write**. An emitter left on the
  default cuts the shared stream back to 10,000 entries each time it emits.
- **F2. One stream holds everything.** Every emit to a room from any workspace and either
  namespace is one stream entry, including `volatile` emits; so are `socketsJoin`,
  `socketsLeave` and `disconnectSockets`. Emits flagged `local` are not written.
- **F3. What a restore reads.** `restoreSession` fails unless the entry at the client's offset is
  still in the stream; Socket.IO catches that and creates a plain connection. When it succeeds
  it reads, in one `XRANGE` with no count, **every entry since that offset, from all workspaces**,
  and keeps those whose rooms match. It also replays `volatile` emits, and emits made before the
  socket joined the room.
- **F4. An emit waits for Valkey.** The adapter writes the stream entry first and delivers to the
  sockets of its own process after the write returns or fails.
- **F5. The client takes a trailing string for the offset.** A server event whose last argument
  is a string, sent without an offset, corrupts the client's recovery position.

**Forecast.** Prevents the five failures above. Cost to change later: "the number counts public
messages only" and "the acknowledgement means committed" are one-way doors once clients ship;
the event names and the two payload shapes are expensive (every client changes); the numbers
(250 ms, 5 seconds, 100,000 entries, 3 minutes) are cheap. Revisit on the signals under
"Revisit when".

## Options

**Where the number comes from**

| Option | For | Against |
| --- | --- | --- |
| A. A counter on the chat's own row, `chat_session.last_seq`, raised inside the message's transaction (chosen) | No gaps: a rollback undoes the increment. The row lock makes writers to one chat queue. The column exists and REST already returns it. | One row lock per message, per chat. |
| B. `max(chat_seq) + 1`, as `ticket_event.seq` does | No counter column. | A second lookup per message for what the counter already holds. |
| C. A Postgres sequence | Fastest. | Not per chat, and a rolled-back insert leaves a gap, which the client reads as a lost message. |
| D. A counter in Valkey | No row lock. | Not in the transaction: gaps on rollback, numbers lost with Valkey, and it invites acknowledging before the commit. |

**Recognising a retry**

| Option | For | Against |
| --- | --- | --- |
| A. The sender's `client_msg_id`, unique per ticket in `comment`, looked up under the ticket lock (chosen) | Stored with the message, for ever, in the same transaction. Works the same over the socket and REST. | The value must be checked against the author (section 3). |
| B. The REST `Idempotency-Key` store (24 hours) | Exists for REST. | Not used by sockets, expires, and ADR 0008 never stores answers of visitor operations. |
| C. A "seen" set in Valkey | Fast. | Not in the transaction: a crash between the two stores the message twice or not at all. |

**When the sender is told "sent"**

| Option | For | Against |
| --- | --- | --- |
| A. After `COMMIT` has returned (chosen) | The tick means stored. PRD section 16. | The sender waits for the database (about 10 to 30 ms). |
| B. On receipt, before the write | Feels instant. | Failure 1. |
| C. After the fan-out as well | The tick would mean "delivered". | The tick then depends on Valkey; PRD section 16 says a message is still acknowledged when Valkey is down. |

**How the message reaches the others**

| Option | For | Against |
| --- | --- | --- |
| A. Two paths: the gateway emits it straight after the commit, and the outbox sends a small `chat:sync` with the chat's latest number (chosen) | Fast in the normal case, certain in every case. A client that is behind reads the difference by number. | Two more small events and one worker job per message. |
| B. The direct emit only (PRD section 16 as written) | Least code. | If that emit is lost (a crash after the commit, Valkey down, a message sent over REST) and it was the last message, nothing ever notices: a gap is only seen when a later message arrives. |
| C. The outbox only | One path. | Every message waits for the relay and a queue; PERF-03 allows 500 ms end to end. |
| D. Postgres `NOTIFY` to each API process | No Valkey. | 8 KB limit, one direct connection per API process (blocks a pooler at G4), a third channel to run. |

**How a REST handler or a worker job reaches the sockets (including the kick ADR 0009 left open)**

| Option | For | Against |
| --- | --- | --- |
| A. An outbox event, then a worker job that emits through the Redis Streams emitter (chosen) | Sent if and only if the change committed; retried; the same path for the API and the worker; routes never import the socket code. | Usually under a second, 30 seconds if the relay's doorbell is missed. One new dependency. |
| B. The use case calls an injected "publisher" after the commit | Milliseconds. | Lost on a crash between the two; does nothing for worker jobs, so a second path is needed anyway. |
| C. The worker calls an internal HTTP endpoint of the API | No new dependency. | Needs service discovery and its own auth; one more thing to secure. |
| D. Nothing: rely on ADR 0009's 60-second re-check | No code. | A revoked session listens for up to a minute, and lifecycle events have no path at all. |

**Internal notes and the number**

| Option | For | Against |
| --- | --- | --- |
| A. Only messages both sides see get a number (chosen) | The visitor's numbers have no holes, so any hole is a missed message. | Staff place notes among messages by time, not by number. |
| B. Notes take numbers too | One order for staff. | The visitor sees holes: gap detection breaks, and each hole tells the visitor a note was written and when (failure 5). |

**The adapter stream**

| Option | For | Against |
| --- | --- | --- |
| A. `maxLen` 100,000 and a trim by age every minute (chosen) | Covers the 2-minute recovery window at more than twice the estimated peak; message text leaves Valkey's memory within about 4 minutes. | One scheduled job; two numbers to keep in step. |
| B. The default 10,000 | Nothing to set. | About 27 seconds of events at the estimated peak (section 9). |
| C. A large `maxLen` and no trim by age | No job. | On a quiet day message text stays in Valkey for days, and one restore can read the whole stream (F3). |

## Decision

### 1. The number

> **Superseded by ADR 0014 sections 4 and 5 (ARCH-05). Kept for the record; do not build from this section.**

- `comment.chat_seq` is a chat message's position in its chat: 1, 2, 3, **no gaps**, in commit
  order. `chat_session.last_seq` is the highest number given out.
- It is given by one statement inside the write transaction (section 2, step 5):
  `UPDATE chat_session SET last_seq = last_seq + 1 WHERE id = $1 AND state IN ('queued', 'active') RETURNING last_seq`.
  The row lock makes writers to one chat wait their turn; a rollback undoes the increment.
  `UNIQUE (tenant_id, ticket_id, chat_seq)` (migration `0004`) refuses a duplicate whatever the
  code does.
- **A chat message is a public comment written by the chat writer** (section 11,
  `insertChatMessage`). Nothing else gets a number. An internal note on a chat's ticket has
  `chat_seq` NULL, is never sent to `/visitor`, and takes no number, so a visitor cannot count
  notes. A comment added any other way (a reply through the ticket API, an email) has no number
  and is not part of the chat.
- **What clients may rely on:** when number n is committed, every number below n is committed.
  So a read "after number k" always fills a hole.
- Two CHECK constraints make this the database's rule, not the code's (follow-up, CHT-05a):
  `chat_seq IS NULL OR public` and `client_msg_id IS NULL OR chat_seq IS NOT NULL`.

### 2. The write, in one transaction

> **Superseded by ADR 0014 section 5 (ARCH-05). Kept for the record; do not build from this section.**

`sendChatMessage(context, { chatSessionId, clientMsgId, body, attachmentIds })` in
`packages/services/src/chat/`. Both gateways and the visitor's REST operation call it. Inside
one `withTenant`, in this order:

| Step | Statement | Why here |
| --- | --- | --- |
| 1 | Read the `chat_session` row by ID, **no lock**. No row: `not_found` | Finds the ticket. RLS hides another workspace's chat. |
| 2 | `lockTicket(tx, ticketId)` | **The ticket row is locked before the `chat_session` row** (ADR 0006 section 1). PRD section 16 step 2 says the opposite; see "Differences". |
| 3 | Check the caller: staff need `ticket.comment.public` and the ticket in their scope (IAM-06), with the same pure function REST uses; a visitor is the JWT's chat (checked by the gateway, ADR 0009 section 5) and writes as `ticket.requester_id` | Writes are checked by the use case, never only by the socket. |
| 4 | Look for a comment with this `(ticket_id, client_msg_id)`. Found and written by the same sender: **return it, write nothing** (`duplicate: true`). Found and written by someone else: `conflict` | Under the ticket lock two sends of the same ID cannot both miss. A retry succeeds even if the chat has ended since. |
| 4a | **Visitor sends only: the per-chat send limit** of section 9, read from the `chat_session` row. Over the limit: `rate_limited`, nothing written | After step 4, so a retry of a stored message is never refused. Under the ticket lock, so two sends cannot both pass. In Postgres, so it holds across sockets, API processes and REST, and with Valkey down. |
| 5 | The `UPDATE ... RETURNING last_seq` of section 1. No row returned: `chat_closed` | Takes the `chat_session` lock, checks the state and gives the number in one statement. |
| 6 | `insertChatMessage`: insert the `comment` with `public = true`, `channel = 'chat'`, `chat_seq`, `client_msg_id`; link the attachments | |
| 7 | `appendTicketEvent(tx, ...)` with `commentId`; `source` is `end_user` with the requester as actor for a visitor, `agent` with the user as actor for staff (ADR 0006). Ticket fields and `ticket_metrics` change as the domain decides for any comment (TKT-03) | History and the outbox stay ADR 0006's: no second log for chat. |
| 8 | `enqueueOutboxEvent(tx, { type: 'chat.message_created', payload: { chat_session_id, ticket_id, comment_id, chat_seq } })` | The guaranteed path of section 5. |
| 9 | `COMMIT` | |

- A chat message raises **one** outbox event, `chat.message_created`. It does not raise
  `ticket.comment_added`: webhooks would then get every chat message under another name, which
  PRD section 15 rules out ("too chatty").
- The use case returns only after `withTenant` has resolved, which is after `COMMIT` returned.
  It returns the stored message in both shapes of section 10 and the `duplicate` flag.
- It never touches a socket, Valkey or BullMQ.
- The first message of a chat (`POST /chat/sessions`, CHT-02) is written by the same
  `insertChatMessage` and is number 1.

### 3. The client message ID and retries

> **Superseded by ADR 0014 section 5 (R9) (ARCH-05). Kept for the record; do not build from this section.**

- The sender makes `client_msg_id` once per message, as a random UUID (`crypto.randomUUID()`),
  and sends the same value on every retry, over the socket or REST. A UUID, not free text: it is
  stored, logged and shown to the other side.
- It is unique per ticket for ever (`UNIQUE (tenant_id, ticket_id, client_msg_id)`), with no
  24-hour window. The REST `Idempotency-Key` store plays no part in chat.
- Same ID, same sender: the stored message comes back with the same number, whatever body the
  retry carried. The first write wins. Same ID, another sender: `conflict`, nothing stored (a
  visitor cannot make an agent's message vanish by reusing an ID it saw). "Same sender" is the
  same user for staff; for a visitor it is any message of this chat whose history step has the
  source `end_user`, so a retry still matches after an agent merged the requester (ADR 0013).
- REST keeps ADR 0008's statuses: 201 for a new message, 200 for a repeat.

### 4. The acknowledgement

> **Stands, as amended by ADR 0014 section 12 (ARCH-05):** the answer is `{ ok, duplicate, message }` in both namespaces, and `forbidden` may carry `reason: 'not_assigned'`.

- `chat:send` is sent with a Socket.IO acknowledgement. The gateway calls it **only with what
  the use case returned**: `{ ok: true, duplicate, message }` on `/visitor`,
  `{ ok: true, duplicate, comment }` on `/staff`.
- A failure before or at `COMMIT` is `{ ok: false, error }` and nothing is emitted to any room.
  Codes: `invalid` (the payload fails its validator, including a body over 10,000 characters),
  `not_found`, `forbidden`, `chat_closed`, `conflict`, `rate_limited`, `unavailable` (the
  database could not commit; the only code a client retries by itself).
- The gateway handles the `chat:send` events of one socket **one at a time, in arrival order**,
  so three messages typed in 100 ms are stored in the order they were typed (CHT-05a "Ordering").
- The handler never waits for Valkey: the acknowledgement is sent before the emits of section 5,
  and the per-socket send limit (SEC-08, numbers in CHT-05b) is kept in the socket's own process,
  like its timer. The per-chat limit of section 9 is inside the use case, in Postgres. A message
  is stored and acknowledged with Valkey down (PRD section 16).

### 5. Fan-out: a fast path and a guaranteed path

> **Stands, as amended by ADR 0014 section 12 (ARCH-05):** the rooms are `t:<tenant>:conversation:<id>:staff` and `...:visitor`; `chat:sync` carries `conversation_id`, and `last_staff_seq` on `/staff`.

- **Fast path.** After the acknowledgement, the gateway emits `chat:message` twice through
  `emitToRoom` (ADR 0009): the staff shape to the `/staff` chat room and the visitor shape to
  the `/visitor` chat room. The sender's own socket gets it too and drops it by number. A failed
  emit is logged and counted, never retried and never fails the send. A repeat (`duplicate:
  true`) is acknowledged and not emitted again; its first write already has an outbox row.
- **Guaranteed path.** The `chat.message_created` outbox event goes to the `realtime` queue
  (section 8). Its job emits `chat:sync { chat_session_id, last_seq }` to both chat rooms, where
  `last_seq` is the event's `chat_seq`. No message text travels this way.
- A message that did not come through a socket handler (the visitor's REST send, a worker job)
  has no fast path: `apps/api/src/routes/` cannot import the socket code. It reaches the other
  side through `chat:sync` and one read.
- **When Valkey is down** neither path crosses API processes. Each API process watches its
  adapter connection; when it is lost the process sends `realtime:degraded { degraded: true }`
  to its own sockets (the `local` flag, so nothing is written to the stream) and
  `{ degraded: false }` when it is back. A new connection is told the current state. This is
  the one emit without a room (ADR 0009 section 1): it carries no workspace data. The adapter
  uses its own `ioredis` connection with the library's default retry limits, never BullMQ's
  wait-for-ever settings, so an emit made during an outage fails instead of arriving minutes
  late (not run; the CHT-10 "Valkey paused" test proves it).

### 6. The client: order, gaps, replay and sending

> **Stands, as amended by ADR 0014 section 12 (ARCH-05):** the visitor reads `/widget/conversations/{id}/messages?after_seq=`; staff order and heal by `staff_seq` and read `/conversations/{id}/messages` and `/events`. No read goes through `/tickets`.

One implementation in `packages/realtime/src/client/` (pure, no framework), used by the widget
and the agent app. Per chat it holds `lastSeq` (the highest number applied with none missing
below it), a buffer of messages that arrived early, and a queue of its own unsent messages.

- **Every message goes through one function,** whether it came from an event, an
  acknowledgement or a REST read: number at or below `lastSeq`: drop it (a duplicate); number
  `lastSeq + 1`: show it and empty the buffer as far as it now runs; higher: buffer it and start
  the gap timer.
- **Gap timer: 250 ms.** Two senders' emits can cross, so most holes fill themselves. If the
  hole is still there, the client reads the messages after `lastSeq` over REST: the visitor with
  `GET /chat/sessions/{id}/messages?after_seq=`, staff with `GET /tickets/{id}/comments` and a new
  `after_chat_seq` parameter (follow-up). `chat:sync` with a `last_seq` above everything the
  client holds starts the same timer.
- **After every connect, recovered or not,** the client reads after `lastSeq` for each open
  chat and reads the chat session itself. This is CHT-10's "Replay": Socket.IO's recovery first,
  if it happens, then a database read, always. The client names its position; the server keeps
  no per-socket position. Recovery can miss an event emitted in the instant between the stream
  read and the socket rejoining its rooms (read in the source, not run), so it is never trusted
  alone.
- **With no socket, or while `realtime:degraded` is true,** the client makes the same read every
  5 seconds (PRD section 16).
- **Sending.** Messages leave one at a time: the next is sent when the previous one is
  acknowledged. Acknowledgement timeout 5 seconds. On a timeout, a disconnect or `unavailable`
  the message stays in the queue and is sent again with the same ID, after each reconnect and
  up to 5 times in a row; then it shows "Not sent" with a manual retry. Any other error marks
  it failed at once. The visitor's client falls back to `POST /chat/sessions/{id}/messages` with
  the same ID when it has no socket. The queue lives in memory: a page reload loses unsent
  messages.
- Socket.IO's own `retries` option is not used: it queues every event of the socket, so typing
  would wait behind a message, and it knows nothing of REST.
- **A lifecycle event never sets state on the client.** `chat:agent_joined`, `chat:ended` and the
  re-queue event say what happened so the UI can announce it; the client then reads the chat
  session and shows what it read. Jobs run in parallel, so these events can arrive twice or out
  of order; the read cannot be wrong.
- **Every server event has exactly one argument, an object** (F5).

### 7. The outbox split

> **Stands, as amended by ADR 0014 section 12 (ARCH-05):** the outbox events are `conversation.*` (ADR 0014 section 13, ADR 0015 section 12); no chat step writes a `ticket_event`.

**The rule: if a database commit is the reason for the event, the event rides the outbox. If
nothing was committed, or the event concerns one socket only, it is sent directly.** Two
exceptions: `chat:message` is sent directly for speed and has an outbox twin, `chat:sync`; and
`chat:seen` is sent directly because the next one, or the next read, corrects a lost one.

**Superseded in part by ADR 0012 section 10** (written after this section, in the same story),
which ADR 0015 section 12 has since replaced (ARCH-05): read the events there; queue counts no
longer exist (ADR 0011 D4).
The rule above stands. What changed is the last row of the table: chat offers and queue counts
are not Valkey state. They are Postgres rows, so a commit is behind each and they ride the
outbox. The re-queue event this section left open is `chat.requeued`.

| Socket event | Travels | Why |
| --- | --- | --- |
| The acknowledgement of `chat:send` | direct, to the sender, after `COMMIT` | It is the answer to a request. |
| `chat:message` | direct, from the gateway that handled the send, after `COMMIT` | PERF-03. A lost one is healed by the next row. |
| `chat:sync` | outbox: `chat.message_created` | The guarantee for every message, and the only path for messages not sent through a socket. |
| `chat:agent_joined`, `chat:ended`, a chat going back to the queue (`chat:requeued`) | outbox: `chat.agent_joined`, `chat.ended`, `chat.requeued` (named by ADR 0012 section 10) | Written by REST handlers and worker jobs, which have no socket. Must never be announced for a change that rolled back. |
| The kick: disconnecting every socket of a session, a user or a chat's visitor (ADR 0009 section 7) | outbox: a new internal event, `access.revoked` (section 8) | The same two reasons. Until the job runs, ADR 0009's 60-second re-check still holds. |
| Staff pokes for a changed ticket or view, and notifications | outbox: `ticket.*`, `sla.*` | A commit is behind each. Named by the WS story that first needs each; always thin (IDs only), the client refetches through REST, which applies the agent's scope. |
| `chat:typing` | direct, `volatile`, never stored | No commit. Worthless a few seconds later. |
| `chat:seen` | direct, after its own one-row update | A value, not an event: the next one corrects a lost one, and the chat session read carries it. |
| `auth:expired`, `room:left`, answers to `watch` (ADR 0009) | direct, to one socket | They come from that socket's own handler or timer. |
| `realtime:degraded` | direct, `local` | It reports Valkey being down, so it cannot travel through Valkey. |
| Presence, queue counts, chat offers | **Now ADR 0015 section 12 for offers and the inbox signal:** outbox (`conversation.offered`, `conversation.offer_closed`; `inbox:changed` from the conversation lifecycle events). Presence is ADR 0011 section 6: a status change rides the outbox (`user.presence_changed`); a connection is a lease in Valkey, and the tick publishes its changes | ~~State that lives in Valkey has no commit and no outbox~~. That is true only of connection leases (ADR 0011). Offers and the queue are Postgres rows (ADR 0012 sections 1 and 10). A worker that emits uses the publisher of section 8. |

- `chat:seen { chat_session_id, seq }`: the server runs
  `UPDATE chat_session SET <side>_seen_seq = greatest(<side>_seen_seq, least($1, last_seq))` in its
  own transaction, which locks only that row and writes no `ticket_event`, then relays the value.
  The client sends it at most once a second per chat. Two new columns (follow-up, CHT-09).
- `chat:typing`: budget for section 9 is one event per sender per chat every 3 seconds; CHT-05b
  sets the exact numbers inside it. A restore can replay one late (F3); the indicator clears
  itself after 5 seconds (CHT-05b), so the cost is a short false "typing".

### 8. From a use case or the worker to the sockets

> **Stands, as amended by ADR 0014 section 12 (ARCH-05):** `chat.*` event names become `conversation.*`; the `visitor_chat` kick disconnects `t:<tenant>:conversation:<id>:visitor`.

- **One publisher, two backings,** in `packages/realtime/src/server/rooms/`:
  `createServerPublisher(io)` for the API process and `createWorkerPublisher(valkey)` for the
  worker, which wraps `@socket.io/redis-streams-emitter`. Both give `emitToRoom(namespace, room,
  event, payload)` and `disconnectRoom(namespace, room)`, typed by the namespace's event list,
  and both take room names only from `roomName` (ADR 0009 section 5).
- **Both read `STREAM_NAME` and `STREAM_MAX_LEN` from one constants file** (F1). `streamCount`
  stays 1.
- The adapter and both publishers take their Valkey connection from one setting of their own
  (`REALTIME_VALKEY_URL`), separate from BullMQ's. **Recommended, and a condition of the
  security review (M3): the two settings name two Valkeys** (question 6). The realtime Valkey
  holds the adapter stream, and the presence keys of ADR 0011 (and stored sessions, if recovery
  stays on): all of it can be lost and rebuilt. It runs with the settings of section 9: no
  append-only file, no snapshots, a memory cap and a password, and it is never backed up. The
  jobs Valkey holds BullMQ and keeps its append-only file; its jobs hold IDs only (ADR 0006).
- **The `realtime` queue** (`apps/worker/src/queues/realtime.queue.ts`) receives
  `chat.agent_joined`, `chat.message_created`, `chat.ended` and `access.revoked` from the relay
  (ADR 0006 section 4), and the events ADR 0011 and ADR 0012 add (`user.presence_changed`,
  `chat.requeued`, `chat.offered`, `chat.offer_closed`). Its jobs are in
  `apps/worker/src/jobs/realtime/`.
  Each job follows ADR 0006: `withTenant(job.data.tenantId)`, load the outbox row by `eventId`,
  read any current row it needs (the agent's name), then publish after that transaction. Room
  names are built with the job's tenant.
- **Every job is safe to run twice** without a record of its own: a second `chat:sync` is
  compared and ignored, a second lifecycle event causes one more read, a second disconnect finds
  nobody. A failed publish throws and BullMQ retries it.
- **The kick.** The use case that ends a right calls
  `enqueueOutboxEvent(tx, { type: 'access.revoked', payload: { kind, subject_id } })` in the
  same transaction. The job calls `disconnectRoom`, which is `disconnectSockets(true)`: not
  recoverable (ADR 0009 section 7).

  | What ended | Who enqueues | `kind`, then the room |
  | --- | --- | --- |
  | One session: sign-out, a revoked session (IAM-04) | the code in `apps/api/src/auth/` that deletes the `auth_session` row, inside the request's tenant transaction (ADR 0005 item 4) (**superseded, ARCH-06:** the `signOut` use case in `packages/services/src/identity/`, which deletes the row in its own tenant transaction; there is no transaction per request, ADR 0005 K6 and K8) | `session`: `/staff`, `t:<tenant>:session:<auth_session_id>` |
  | Every session of a user: a deactivated agent (IAM-07), a reset second factor (IAM-02), a role change that ends sessions | that use case (**superseded, ARCH-06:** `revokeSessions`, which every such use case calls, so no caller can leave the kick out; ADR 0005 K8) | `user`: `/staff`, `t:<tenant>:agent:<user_id>` |
  | A chat's visitor credentials (ADR 0009 section 9) | the "end credentials" use case | `visitor_chat`: `/visitor`, `t:<tenant>:chat:<chat_session_id>` |

- `access.revoked` is internal: it is added to `WEBHOOK_EXCLUDED_EVENT_TYPES` and is never
  delivered to a webhook. Its payload is an enum and a UUID.
- **Timing.** The relay's doorbell makes this usually well under a second. If the doorbell is
  missed it is the 30-second sweep. If the worker is down it is ADR 0009's 60 seconds. A socket
  that reconnects in between is refused by the handshake, which reads the database.

### 9. The adapter stream: size, age, and what recovery does when it is too short

> **Stands, as amended by ADR 0014 section 12 (ARCH-05):** "the ticket lock" is the conversation row lock, `chat_session` is `conversation`, and a lease member is `<conversation_id>:<socket_id>`.

**Estimate at the PERF-03 load** (500 sockets, 50 messages a second). Entries a second:

| Source | Entries per second |
| --- | --- |
| `chat:message`, two namespaces | 100 |
| `chat:sync`, two namespaces | 100 |
| `chat:seen` relays (at most one per message, about 1.5 rooms) | 75 |
| `chat:typing` (250 live chats, one side typing half the time, one event per 3 seconds, about 1.5 rooms) | 60 |
| Everything else: presence, offers, lifecycle, pokes, joins, kicks | 30 |
| **Total** | **about 365** |

- The 2-minute recovery window is then about 44,000 entries. The default 10,000 covers 27
  seconds; chat messages alone pass it in 50 seconds. This is an estimate until the k6 run
  (QA-04).
- **`STREAM_MAX_LEN = 100_000`** for the adapter and the emitter: 2 minutes are covered up to
  about 830 entries a second, 2.3 times the estimate.
- **Trim by age.** A Job Scheduler in the worker runs every 60 seconds:
  `XTRIM socket.io MINID <now minus 180 seconds>` (exact, no `~`). An entry lives at most about
  4 minutes while the worker runs; `maxLen` is the cap when it does not.
- **Message text in Valkey.** The stream is the only place in Valkey that holds message text
  (BullMQ jobs hold IDs, ADR 0006; stored sessions hold identity, ADR 0009). It also holds agent
  names (`chat:agent_joined`). The trim keeps an entry about 4 minutes in memory. **Valkey's
  append-only file on disk keeps a written entry until the file is next rewritten**, which on a
  quiet day can be a long time, and a backup of the `valkey-data` volume keeps it longer still;
  erasure (PRV-02) reaches neither. Today `docker-compose.yml` runs one Valkey with
  `--appendonly yes` and a 256 MB limit, shared with BullMQ.
- **The realtime Valkey (security finding M3; question 6).** Its own container, with these
  settings and no others that write to disk:

  | Setting | Value | Why |
  | --- | --- | --- |
  | Append-only file (AOF) | off: `--appendonly no` | no message text on disk |
  | Snapshots (RDB) | off: `--save ""` | the same |
  | Volume | none | a restart starts empty; clients read by number and presence rebuilds itself (ADR 0011) |
  | Backups | never | there is no volume to name, and the backup job names the jobs Valkey only |
  | Memory | `--maxmemory` set below the container's limit (start at 192 MB in a 256 MB container), `--maxmemory-policy noeviction` | a flood fills this Valkey only. Full means writes are refused, which the API treats as Valkey down (`realtime:degraded`, section 5); BullMQ is untouched. `noeviction` because an evicted stream or lease key is a silent loss |
  | Password | `--requirepass` from the environment, carried in `REALTIME_VALKEY_URL`; reachable on the compose network and `127.0.0.1` only | the stream holds every workspace's messages |

  devops-engineer sets the two memory numbers against the budget in `docker-compose.yml`; QA-04
  confirms them.
- **Recovery fails safe.** Confirmed in the source (F3): a missing offset, a malformed offset, a
  missing stored session and any Valkey error inside `restoreSession` all reject; Socket.IO
  catches the rejection and builds a plain connection, the handshake of ADR 0009 runs, and the
  client reads by number (section 6). A stream that was too short costs one REST read per open
  chat and loses nothing. The stored session is deleted by the attempt, so it cannot be retried.
- **What a restore costs** (F3): one read of everything all workspaces emitted since that
  socket's last event, at most what the stream holds. An API restart at peak reconnects every
  socket at once. QA-04 must include that restart.
- **Memory, roughly.** About 160 KB a second at the estimate with 100-character messages, so
  about 40 MB for 4 minutes. Messages of 1,000 characters make that about 150 MB.
- **What bounds bytes (security finding M3).** Entries are capped by count and age, not by
  bytes, and nothing stopped one chat JWT from opening many sockets, each sending 10,000
  characters at the per-socket limit. Four limits:

  | Limit | Where it is enforced | Number |
  | --- | --- | --- |
  | Sends per socket | the gateway, in process memory (section 4) | CHT-05b |
  | **Visitor sends per chat:** every `/visitor` socket of the chat and the visitor's REST send (the fallback), counted together | `sendChatMessage` step 4a (section 2): Postgres, under the ticket lock | CHT-05b; start at 30 a minute |
  | **`/visitor` sockets per chat** | the visitor handshake, before the join (ADR 0009 section 4 step 7) | 5 |
  | **`maxHttpBufferSize`:** the largest packet a client may send | the server options, from the constants file of section 8 | 65,536 bytes |

- **The per-chat send limit** is a fixed window on the chat row: two new columns,
  `chat_session.visitor_send_window_started_at timestamptz` and
  `visitor_send_count integer NOT NULL DEFAULT 0`. Step 4a reads them. If the window started
  less than 60 seconds ago and the count has reached the limit: `rate_limited` (429 on REST),
  nothing written. Otherwise, after step 5, one `UPDATE` in the same transaction starts a new
  window with count 1, or adds 1. Why there:
  - in the use case, because both gateways and the REST operation call it, so no path skips it;
  - in Postgres, because the use case never touches Valkey and a send must work with Valkey
    down (section 4);
  - visitors only: staff are signed in and the per-socket limit covers them;
  - the first message (`POST /chat/sessions`) is not counted: starting a chat has its own
    limit per IP address (ADR 0008 section 14).
- **The socket cap** counts the chat's live socket leases (ADR 0011 section 2): the members of
  `t:<tenant>:presence:visitors` that start with `<chat_session_id>:` and whose score is in the
  future. The `rest` member is not a socket and is not counted. With five already live, the new
  connection is refused with `rate_limited`, and that tab reads over REST every 5 seconds, as
  on a network that blocks WebSocket (ADR 0009 section 1). If the leases cannot be read it is
  refused with `unavailable`. The count is a read before the join, so handshakes in flight at
  the same instant can pass together: the send limit is the exact bound, and the cap keeps one
  chat's typing and `chat:seen` traffic small.
- **`maxHttpBufferSize: 65_536`**, not the 1 MB default. It is close to the body limit: a
  10,000-character body is at most about 60,000 bytes as JSON, so every legal `chat:send` fits.
  A larger packet closes the connection (Socket.IO's documented behaviour) and nothing is
  stored. A body from 10,001 characters up to the packet limit is `invalid` (section 4).
- **What the limits do not do.** At 30 a minute, one chat can hold about 4 MB of the stream
  with plain Latin text and about three times that with three-byte characters (an estimate:
  three copies of each body, for about 4 minutes). Someone who opens many chats can still fill
  the realtime Valkey. The damage is then `realtime:degraded` for every workspace: chat falls
  back to 5-second reads, no message is lost, and the job queue is not touched. That is why
  the separate Valkey is a condition and not a nicety.

### 10. Two payload shapes per chat event

> **Superseded by ADR 0014 section 13 (ARCH-05). Kept for the record; do not build from this section.**

Types live in `packages/realtime/src/protocol/`, one event list per namespace (ADR 0009). Each
shape is built by one mapper in `packages/services/src/chat/`, the same one REST uses for that
record, so a socket and a REST read can never disagree.

| Event | `/staff` payload | `/visitor` payload |
| --- | --- | --- |
| `chat:send` (client to server) | `chat_session_id`, `client_msg_id`, `body`, `attachment_ids` | the same; `chat_session_id` must be the JWT's chat |
| `chat:message` | `chat_session_id`, `ticket_id`, `client_msg_id`, `comment` (the `Comment` record of `@helpdesk/api-spec`) | `chat_session_id`, `message` (the `ChatMessage` record: no `public`, no HTML, no `ticket_id`) |
| `chat:sync` | `chat_session_id`, `last_seq` | the same |
| `chat:agent_joined` | `chat_session_id`, `ticket_id`, `agent_id` | `chat_session_id`, `agent` (`id`, `name` as the widget shows it) |
| `chat:ended` | `chat_session_id`, `ticket_id`, `state`, and `reason` (added by ADR 0012 section 10) | `chat_session_id`, `state`, and `reason` (the same) |
| `chat:typing` | `chat_session_id`, `sender` (`visitor` or `agent`), `agent_id` or null, `typing` | `chat_session_id`, `agent_id`, `typing` |
| `chat:seen` | `chat_session_id`, `side` (`visitor` or `staff`), `seq` | the same |

- The visitor mapper (`toChatMessage`) throws on a comment that is not public. `sender` comes
  from the `source` of the history step that added the comment (`end_user`: `visitor`; `agent`:
  `agent`; anything else: `system`), never from comparing the author with today's requester,
  which a merge changes (ADR 0013).
- **Nothing that is not public is emitted to the `/staff` chat room** (security finding M1).
  The room `t:<tenant>:chat:<id>` has the same name in both namespaces, so it is treated as a
  room whose events a visitor could one day be replayed. Every `comment` in a `chat:message`
  sent to it has `public = true` and a `chat_seq`; the mapper that builds the `/staff`
  `chat:message` payload throws on any other comment, as `toChatMessage` does. No event sent to
  that room carries an internal note: not its body and not its ID. **The transfer's internal
  note (ADR 0012 section 7) is never emitted to it.** Staff learn that a note exists from the
  thin `ticket.*` poke of section 7 and read it over REST, which applies IAM-06; the chat panel
  draws a note from that read, never from a chat-room event. The rule holds with recovery on
  or off.
- A payload a client sends is checked by a Zod validator in
  `packages/realtime/src/server/validators/`, typed against the protocol type. `protocol/` holds
  types and constants only, so the widget never loads Zod (`repo-structure.md`).

**The `chat.*` outbox payloads in `@helpdesk/api-spec/events`** (ADR 0008 sections 10 and 11),
checked against `packages/api-spec/src/events/event-payloads.ts` on this branch:

| Outbox event | Keys today | Enough? | Change |
| --- | --- | --- | --- |
| `chat.started` | `chat_session_id`, `ticket_id` | Yes | None |
| `chat.agent_joined` | those two, `agent_id` | Yes: the visitor shape's name is read from the current user row | None |
| `chat.message_created` | those two, `comment_id`, `chat_seq` | Yes: `chat:sync` needs `chat_session_id` and `chat_seq` only | None |
| `chat.ended` | those two, `state` (`ended` or `visitor_left`) | Yes: **`chat.ended.state` confirmed** | None here. **ADR 0012 section 10 adds one key, `chat.ended.reason`** (`agent_ended`, `visitor_left`, `visitor_left_unanswered`, `no_agent`); ADR 0012 section 8 says when each is used |
| A chat going back to the queue (CHT-07 transfer, CHT-10 "Agent gone for 2 minutes") | no event exists | No | New event: **`chat.requeued`**; its name and keys are in ADR 0012 section 10 |
| `access.revoked` | no event exists | No | New internal event: `kind` (`session`, `user`, `visitor_chat`), `subject_id` |

**`chat.ended` changes in two ADRs; read them together.** `state` is confirmed here; `reason`
is added by ADR 0012 section 10, on the outbox event and on both socket payloads. The story that
owns the payload takes both.

No code is changed by this story. Every change is listed under "Follow-ups" with its story.

### 11. Where the code goes

> **Superseded by ADR 0014 section 16 (ARCH-05). Kept for the record; do not build from this section.**

| What | Where | Lane |
| --- | --- | --- |
| `sendChatMessage`; `insertChatMessage(tx, ...)`, **the only code that writes `comment.chat_seq`, `comment.client_msg_id` or `chat_session.last_seq`**; the mappers `toChatMessage` and the staff comment mapper | `packages/services/src/chat/` | realtime-dev |
| Event names, payload types, acknowledgement types and error codes of section 10; `GAP_WAIT_MS`, `ACK_TIMEOUT_MS`, `POLL_EVERY_MS`, `SEND_ATTEMPTS` | `packages/realtime/src/protocol/` | realtime-dev |
| The per-chat ordering function, the gap timer, the send queue | `packages/realtime/src/client/` | realtime-dev |
| The two publishers; `STREAM_NAME`, `STREAM_MAX_LEN`, `STREAM_MAX_AGE_MS`; the validators | `packages/realtime/src/server/` | realtime-dev |
| The `chat:send` handlers, the per-socket queue, the Valkey watch for `realtime:degraded` | `apps/api/src/realtime/` | realtime-dev |
| The `realtime` queue, its jobs, the stream trim scheduler | `apps/worker/src/queues/`, `apps/worker/src/jobs/realtime/`, `apps/worker/src/schedulers/` | realtime-dev (proposed; needs a lane line from Mohsin) |
| `access.revoked` in the event list | `packages/api-spec/src/events/` | backend-dev (`security` label) |

The number is given by SQL inside the use case, and `packages/realtime/src/server/` may not
import `packages/services` (`repo-structure.md`, the dependency table). So sequencing lives in
`packages/services/src/chat/`, not in `realtime/server` as the tree line said; the line is
changed in this PR.

### 12. Cross-workspace

> **Superseded by ADR 0014 section 15 and its fitness table (ARCH-05). Kept for the record; do not build from this section.**

- This ADR adds no room and no join. How a subscription to another workspace's room is refused,
  audited and tested is ADR 0009 section 6.
- A send or a read that names another workspace's chat is refused the same way: RLS shows no row
  to `sendChatMessage` step 1 or to the `after_seq` read, the `/visitor` gateway refuses any chat
  but the JWT's (ADR 0009 section 5), and the answer is `not_found` (404 on REST).
- `chat:sync` goes only to rooms named with the job's own workspace (section 8). Tested by the
  "Cross-workspace send" row under "How it is tested" (CHT-05a) and the `after_seq` row (CHT-10).

### Differences from PRD sections 15 and 16 and from earlier ADRs

> **Superseded by ADR 0014 "Differences from the PRD" (ARCH-05). Kept for the record; do not build from this section.**

- **Lock order.** PRD section 16 step 2 locks `chat_session` first. This ADR locks the ticket
  row first, then `chat_session` (ADR 0006).
- Names follow ADR 0008: `chat_session_id` and `attachment_ids`, not `chat_id` and
  `attachment_tokens`.
- The acknowledgement carries the whole stored message, not only `client_msg_id`, `seq` and
  `created_at`.
- On a gap the client waits 250 ms before the REST read (PRD step 4 reads at once).
- CHT-10's "last sequence number the client acknowledged" is the client's own `lastSeq`, sent
  as `after_seq`. `chat:seen` is a read receipt and plays no part in replay.
- `chat:sync`, `realtime:degraded` and the `realtime` queue are new.
- The PRD's event list gains `access.revoked` (internal) and the re-queue event `chat.requeued`
  (ADR 0012 section 10).
- ADR 0008 section 10 says `ticket.comment_added` is raised when "a step added a comment". A
  chat message is the exception: it raises `chat.message_created` only.
- ADR 0009 section 10 put "payload schemas" in `protocol/`: there they are types; the Zod
  validators are in `server/validators/`. ADR 0009's `emitToRoom(room, ...)` gains the namespace
  as its first argument and a second backing for the worker.
- ADR 0001's stack gains `@socket.io/redis-streams-emitter`.

## Consequences

- A tick in the widget or the agent app means the message is in Postgres.
- No story writes its own ordering, retry or replay: clients call one function, servers call
  one use case.
- A lost emit costs the receiver at most the outbox delay plus one read, usually under a second.
- Messages sent over REST arrive that way too: a little slower than over the socket.
- Each chat message is one `ticket_event` row. A 200-message chat adds 200 history rows; the
  history screen (TKT-02) should fold them.
- Each message locks its ticket row for a few milliseconds. An agent saving the ticket at that
  moment waits that long.
- One new dependency, pinned exactly and upgraded together with the adapter (they share the
  stream format): `@socket.io/redis-streams-emitter` 0.1.1. Renovate must not auto-merge it.
- The `/staff` message carries `body_md` and `body_html`; it is the larger half of the stream.
- **G4:** nothing here blocks the move. The stream and the emitter need one Valkey that both
  the API and the worker reach, with no key eviction. The realtime Valkey must keep the
  settings of section 9 on the managed service: persistence and backups off, a memory cap,
  authentication and TLS. A managed service that cannot switch its snapshots off cannot hold
  the stream (question 6).

## How it is tested (fitness checks)

> **Superseded by the fitness table of ADR 0014 (ARCH-05),** whose last row says which rows here
> stand with the new names. The orchestrator copies rows from ADR 0014, not from here.

Socket tests are `*.realtime.test.ts` (two API processes and the worker, Testcontainers) unless
marked. Each row is added to the named story's acceptance criteria by the orchestrator.

| Check | Story | Fails when |
| --- | --- | --- |
| **Acknowledgement after commit, first test to write.** A deferred constraint trigger in the test database makes `COMMIT` fail: the sender gets `{ ok: false, error: 'unavailable' }`, no `chat:message` reaches either room, no row exists, `last_seq` is unchanged | CHT-05a | anything is acknowledged or emitted before `COMMIT` |
| The test holds the ticket row lock from a second connection: no acknowledgement and no room event for 500 ms; after release, the acknowledgement arrives and the row exists | CHT-05a | the handler answers without waiting for the transaction |
| The same `client_msg_id` sent twice in a row, and twice at once from two sockets of one author: one comment, one `ticket_event`, one outbox row, `last_seq` up by 1, the same number in both answers, the second `duplicate: true`. Sent by another author: `conflict` | CHT-05a | a retry stores twice, or an ID can be taken over |
| 8 senders, 25 messages each, one chat, while another connection updates the ticket: numbers 1 to 200 with no gap and no repeat, no deadlock (`40P01`) | CHT-05a (send and ticket update); CHT-07 adds end and transfer | the lock order is broken or a gap appears |
| A failure injected after step 5 leaves `last_seq` unchanged | CHT-05a | a rollback leaves a gap |
| Three messages sent within 100 ms from one socket are stored in the order sent | CHT-05a | the per-socket queue is missing |
| Unit tests of the client ordering function with fake timers: 3, 1, 2 is shown as 1, 2, 3 with no read; a hole older than 250 ms causes one read; a repeat is dropped; `chat:sync` ahead causes one read | CHT-05a (unit) | the client shows out of order, twice, or never notices a hole |
| The direct emit is switched off in the test: the other side still shows the message within 2 seconds | CHT-05a | `chat:sync` or the read is missing |
| An internal note added during a chat: `chat_seq` NULL, `last_seq` unchanged, nothing on `/visitor`, the visitor's numbers stay 1, 2, 3. `toChatMessage` throws on a non-public comment (unit) | CHT-05a | a note takes a number or reaches a visitor |
| **Nothing that is not public reaches the `/staff` chat room.** A `/staff` socket in the chat room records every event it receives. An internal note is added during the chat, and the chat is transferred with a note (ADR 0012 section 7): no recorded event contains the note's body or its comment ID, and every recorded `chat:message` has `comment.public === true` and a `chat_seq`. The `/staff` `chat:message` mapper throws on a non-public comment (unit) | CHT-05a (the note during a chat, the mapper); CHT-07 (the transfer's note) | a note or other staff-only content is sent to a room whose name a visitor's socket also holds (M1) |
| The two CHECK constraints refuse a non-public comment with a number, and a `client_msg_id` without one | CHT-05a (`packages/db`) | the rule lives in code only |
| A chat message writes exactly one outbox row, `chat.message_created` | CHT-05a | webhooks would receive chat messages |
| **Cross-workspace send** (the two-tenant helper in `packages/testing`). B's agent and B's visitor each send `chat:send` naming A's `chat_session_id`: the answer is `{ ok: false, error: 'not_found' }`; no comment, `ticket_event` or outbox row is written; A's `last_seq` is unchanged; nothing is emitted to A's rooms in either namespace. A's agent, in A's chat room throughout, receives nothing from B's sends and then receives a message A's own visitor sends (the positive control: the socket was listening). When that message commits, no B socket receives `chat:sync` for A's chat | CHT-05a | a send or a `chat:sync` crosses workspaces |
| A source scan: `chat_seq`, `client_msg_id` and `last_seq` are written only in `insertChatMessage` | CHT-05a | a second writer appears |
| The adapter and the emitter take stream name and length from the same constants (unit); with 20,000 entries in the stream, one emit from the worker leaves more than 10,000 | the first story that attaches Socket.IO | the emitter trims the stream to its default (F1) |
| An event published by a worker job reaches a client of each namespace; a revoked session, a deactivated agent and ended chat credentials are disconnected within 2 seconds with the worker running (ADR 0009's test covers 60 seconds without it) | the first story that attaches Socket.IO; CHT-03 for the chat | the kick has no path |
| Lint rule `no-direct-room-access` (ADR 0009) also covers the emitter's `to`, `in`, `emit`, `socketsJoin`, `socketsLeave`, `disconnectSockets`; only `realtime/server` imports `@socket.io/redis-streams-emitter` (`boundaries.json`) | the first story that attaches Socket.IO | a job builds a room name or emits on its own |
| Every server event type takes exactly one object argument (a type test on the two event lists) | the first story that attaches Socket.IO | F5 |
| The trim job removes entries older than 3 minutes and keeps newer ones | the first story that attaches Socket.IO | text stays in Valkey's memory |
| **Per-chat send limit.** With the limit at N, N+1 visitor sends inside one window, spread over three `/visitor` sockets of one chat on two API processes and the visitor's REST send: N are stored, the others get `rate_limited` (429 on REST), `last_seq` is N. A retry of a stored `client_msg_id` still returns the original. An agent's sends in the same chat are not counted. The same result with Valkey stopped | CHT-05b | the limit is per socket or per process only, misses REST, or lives in Valkey (M3) |
| **Sockets per chat.** With five `/visitor` sockets connected on one chat, a sixth is refused with `rate_limited`; after one of the five closes, it connects. A socket on another chat is not affected | CHT-01 | one chat JWT can hold any number of sockets (M3) |
| **`maxHttpBufferSize`.** A `chat:send` packet of 70,000 bytes closes the connection and stores nothing. A body of 10,000 three-byte characters is stored. A body of 10,001 characters is `invalid` | the first story that attaches Socket.IO (the option); CHT-05a (the bodies) | the 1 MB default is in force, or the limit is below a legal message |
| **The realtime Valkey** (an infra test, like `tests/infra/`): `CONFIG GET` returns `appendonly no`, an empty `save`, a `maxmemory` above 0 and `maxmemory-policy noeviction`; a connection without the password is refused; the service has no volume and the backup job does not name it. With it filled to `maxmemory`: a chat send is still stored and acknowledged, clients get `realtime:degraded`, and a BullMQ job still runs | devops-engineer, with the first socket story | message text reaches disk or a backup, or chat traffic can stop the job queue (M3) |
| Plain reconnect (and recovered reconnect, only if recovery stays on: question 7): missed messages are shown once, in order; two messages sent while offline are stored once each, in order | CHT-10 | replay duplicates or loses |
| *Only if recovery stays on.* Recovery fails safe: with the client's offset trimmed out of the stream, with a malformed offset, and with Valkey stopped during the restore, the socket connects with `recovered === false`, the handshake has run and the client has read by number | CHT-10 | a failed restore is not a plain connect |
| A visitor JWT for chat 7 reading `after_seq` of chat 8, an agent reading a ticket outside their scope, and B's agent and B's visitor reading `after_seq` of A's chat (the two-tenant helper): 404 | CHT-10 | replay crosses chats or workspaces |
| Valkey paused for 30 seconds: sends are stored and acknowledged, clients get `realtime:degraded`, read every 5 seconds and show the message within 6; afterwards nothing is shown twice | CHT-10 | the send path depends on Valkey |
| k6 at the PERF-03 load for 10 minutes: p95 under 500 ms; the stream stays under `STREAM_MAX_LEN` and its oldest entry is at least 120 seconds old; one API restart at peak, after which every client holds every number; Valkey memory is reported | QA-04 (P6) | the estimate of section 9 is wrong |

**Not yet proven by code:** F1 to F5 are read from the packages. The first socket story proves
F1 and F5 with the tests above; CHT-10 proves F3.

## Follow-ups this decision causes

> **Superseded by the follow-ups of ADR 0014 and ADR 0015 (ARCH-05)** wherever a row names a
> ticket, a comment or `chat_session`. The Valkey, emitter and stream rows stand.

| What | Story |
| --- | --- |
| `StartChatRequest.client_msg_id` becomes a UUID; the first message goes through `insertChatMessage` | CHT-02 |
| "End credentials" enqueues `access.revoked` (`visitor_chat`) | CHT-03 |
| `access.revoked` in `OUTBOX_EVENT_TYPES` and `WEBHOOK_EXCLUDED_EVENT_TYPES`; the `realtime` queue, the disconnect job, both publishers, the emitter dependency, the stream constants and the trim job; the enqueue calls in the IAM use cases that end a session (IAM-02, IAM-04, IAM-07 are merged by then) | a new enabler story before the first socket story (recommended), or that story |
| A read of one chat session for the visitor that does not rotate the token (`GET /chat/sessions/{id}`), carrying the current agent (`id`, `name`); and a way for staff to read a chat session and list their live chats. Without them a client cannot learn over REST that a chat was answered or ended (section 6) | CHT-04a |
| Expand migration: the two CHECK constraints of section 1 (security review); `SendChatMessageRequest.client_msg_id` becomes a UUID; `listTicketComments` gains `after_chat_seq`; `Comment` gains `client_msg_id` (nullable); `sendChatMessage`, `insertChatMessage`, the `chat:send` handlers, the `chat:sync` job, the client library | CHT-05a |
| `chat:typing` numbers inside the section 9 budget; how plain text is stored in `body_md` and `body_html`; the per-socket send limit, kept out of Valkey; the per-chat visitor send limit: step 4a, its number, and the expand migration for `visitor_send_window_started_at` and `visitor_send_count` (security review) | CHT-05b |
| The cap of 5 `/visitor` sockets per chat in the visitor handshake | CHT-01 |
| `maxHttpBufferSize: 65_536` in the server options, from the constants file | the first socket story |
| A per-chat limit on every other visitor REST operation that names a chat (the reads, the leave), as the security review asks | CHT-04b |
| How both sides learn that a file's scan finished: no outbox event exists for it | CHT-06 |
| The re-queue outbox event `chat.requeued` and its socket event `chat:requeued`; the lock-order test with end and transfer | CHT-07, shape in ADR 0012 section 10 |
| `chat:seen`; columns `visitor_seen_seq` and `staff_seen_seq` and the same two fields on `ChatSession`; the ticket screen's public reply is disabled while the ticket's chat is live | CHT-09 |
| `realtime:degraded`, the 5-second read, the reconnect tests | CHT-10 |
| Which triggers run on `chat.message_created`, since a chat message raises no `ticket.comment_added` | RUL-03 |
| Fold a chat's message steps in the history view | TKT-02 |
| A second Valkey container for realtime with the settings of section 9: `REALTIME_VALKEY_URL`, a password placeholder in `.env.example`, no volume, not in the backup job, the memory budget in `docker-compose.yml` redone, and the infra test. On both Valkeys: `maxmemory` with `noeviction` and an alert on memory. Renovate pin for the emitter; the lint rule; the QA-04 restart | devops-engineer, the Valkey with the first socket story |
| Lane line for `apps/worker/src/jobs/realtime/**`; CLAUDE.md says `packages/realtime` holds "message sequencing"; PRD PR for section 16 step 2 and the section 15 event list | orchestrator (meta and PRD PRs) |
| ~~The re-queue event; whether the ended event needs a reason; how an agent learns of an open offer on a plain connect~~ **Closed by ADR 0015.** The re-queue event is `conversation.requeued` and `conversation.ended` carries `end_reason` (its section 12); an agent learns of an open offer by reading `GET /conversation_offers` after every connect (its section 13) | answered in this story; nothing left open here |

## Revisit when

- QA-04 shows the stream at `STREAM_MAX_LEN`, Valkey memory above 70% of its limit, or the
  restart at peak failing: switch recovery off (ADR 0009 option D) before raising any number.
- More than 1 in 100 messages is delivered by `chat:sync` and a read instead of the direct emit:
  the fast path is failing quietly.
- p95 of a chat send shows waits on the ticket row lock.
- A chat regularly passes a few thousand messages (the per-message history row).
- The emitter falls a release behind the adapter, or its format test fails twice.

## Questions Mohsin checks at G0

> **Superseded (ARCH-05).** Questions 1, 2, 4, 9 and 11 were written for "a chat is a
> ticket" and are not asked. Questions 3, 5, 8 and 10 are asked again, unchanged in substance,
> as question 8 of ADR 0014; question 6 is its question 9 and question 7 its question 10.
> Answer them there.

1. **Lock order.** The ticket row is locked before the chat row (ADR 0006), not the order in
   PRD section 16 step 2. Accept, and the one-line PRD change?
2. **The number counts only messages both sides see.** Internal notes have none, so a visitor
   can neither see nor count them; staff place notes by time. Accept?
3. **Two delivery paths per message:** the direct emit for speed and `chat:sync` through the
   outbox as the guarantee, at the cost of two small events and one worker job per message.
   Accept, over the PRD's direct emit alone?
4. **A chat message is not announced as `ticket.comment_added`,** so webhooks and Slack are not
   sent every chat line; integrators see `chat.started` and `chat.ended`. Accept?
5. **A new internal event, `access.revoked`,** carries "disconnect these sockets" through the
   outbox. It is never sent to webhooks. Accept the name and the addition to the PRD's list?
6. **A separate Valkey for realtime, with nothing on disk.** The stream Socket.IO keeps in
   Valkey holds message text and agent names from every workspace. In memory an entry stays
   about 4 minutes. Today's one Valkey also writes it to a file on disk, which reaches backups
   and which erasure cannot reach. And Socket.IO shares that Valkey's 256 MB with the job
   queue, so one anonymous visitor flooding a chat could stop email, SLA and webhook jobs for
   every workspace (security finding M3). **Recommendation, and a condition of the security
   review:** Socket.IO and presence get their own small Valkey with no append-only file (AOF),
   no snapshots (RDB), a memory cap (`maxmemory`), a password (`requirepass`) and no backups.
   It costs one more container (a devops story) and about 256 MB of memory on the Mac mini.
   The job queue keeps today's Valkey with its file. Losing the realtime Valkey loses no
   message: clients read by number from Postgres. Three more limits go with it (section 9): a
   send limit per chat that covers sockets and the visitor's REST send, at most 5 sockets per
   chat, and a packet size near the message size limit. The alternative is one Valkey with a
   daily file rewrite: text stays on disk and in backups for up to a day and the job queue
   stays exposed to a flood, so the security review does not accept it. The code reads its
   connection from its own setting either way. Accept the split?
7. **Connection state recovery: switch it off for the MVP (the same decision as ADR 0009
   question 2).** The facts: clients read by number after every connect anyway, so recovery
   protects no message; one restore reads what every workspace emitted since an offset the
   client chose; typing can be replayed late; the gate is our own code around a library seam;
   and the security review (M1) found that with recovery on a visitor could replay the staff
   side of their own chat, because a stored session is not tied to staff or visitor. With
   recovery off, sections 1 to 8 here are unchanged and ADR 0009's gate is not built.
   **Recommendation, mine and the security review's: off for the MVP** (one line in
   ADR 0001; CHT-10's "Replay" becomes "a database read by number"). If you keep it on, three
   conditions from the security review apply (ADR 0009 section 8): the restore check requires
   the stored `data.kind` to match the namespace that is restoring; restores are rate limited
   per IP address; and CHT-10 gets the test that a visitor `pid` presented on `/staff` gets no
   replay. The stream is sized for either answer and QA-04 decides the numbers.
8. **Agents send chat messages over the socket only;** with no socket their messages wait. The
   visitor can also send over REST. A public reply added from the ticket screen during a live
   chat is a ticket reply, not a chat message, so CHT-09 disables that box while the chat is
   live. Accept for the MVP?
9. **`client_msg_id` must be a UUID** (the published contract says any string up to 255
   characters; nothing is released). Accept?
10. **The stream size rests on an estimate** (365 entries a second) until the k6 run in P6.
    Accept that the proof comes then, with an API restart at peak in the script?
11. Is every difference from the PRD and from ADR 0008 and 0009 listed above acceptable?
