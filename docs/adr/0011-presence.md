# ADR 0011: An agent's status is a column, a connection is a lease in Valkey, and every time-based consequence is decided by one worker tick that needs evidence before it acts

- Status: Proposed. Accepted when Mohsin signs gate G0.
- **Amended by ARCH-05 (#212, 10 Dec 2026):** presence for conversations, the silence rule in the
  tick, and the optional pre-chat form. See "Amendment" below.
- Deciders: Mohsin, on the architect's recommendation. Needs security review (CLAUDE.md rule 5).
- Story: ARCH-02b (#114). Builds on ADR 0002 (tenancy), ADR 0006 (outbox), ADR 0009
  (namespaces, rooms, the 60-second re-validation timer) and ADR 0010 (the outbox split, the two
  publishers, the stream budget). ADR 0012 (chat routing) is its twin: it uses "available" as
  defined here. ADR 0013, the last of this story, covers the unverified requester.
- Longer than one page on purpose: it is realtime-dev's brief for CHT-04a, WS-05 and CHT-10.

## Amendment (ARCH-05, #212, 10 Dec 2026): presence for conversations

A chat is a conversation (ADR 0014). Status, the lease, activity, the tick's three guards, the
agent rules, the stream budget and the Valkey choice of this ADR stand. Changes:

**How to read every section below that carries no banner.** The old names are history, not a second
truth: read `chat_session` and `chat_session_id` as `conversation` and `conversation_id`,
`/chat/sessions/**` as `/widget/conversations/**` (visitor) or `/conversations/**` (staff),
`chat_offer` as `conversation_offer`, `queue:changed` as `inbox:changed`, outbox events `chat.*` as
`conversation.*`, "ADR 0012" as ADR 0015 and "ADR 0013" as ADR 0016. Where a sentence says a chat
is, has or creates a ticket, it is superseded by ADR 0014 section 1. If the two readings still
differ, ADR 0014 to 0016 and this amendment win.

- **D1. Keys (section 2).** A visitor's lease member is `<conversation_id>:<socket_id>` or
  `<conversation_id>:rest`; the published hash field is `visitor:<conversation_id>`.
- **D2. The tick (section 5)** reads staff whose status is not `offline` and **open
  conversations** (`ended_at IS NULL`). Its rules, in this order, then the routing pass of
  ADR 0015 section 7:

  | Who | Condition | Action | Constant |
  | --- | --- | --- | --- |
  | Agent, status `online` | last activity 15 minutes ago or more | `setAgentPresence(away, idle)` | `AGENT_IDLE_AFTER_MS = 900_000` |
  | Agent, status not `offline` | not connected for 10 minutes | `setAgentPresence(offline, gone)` | `AGENT_OFFLINE_AFTER_MS = 600_000` |
  | Agent with open conversations | not connected for 2 minutes | each goes back to the queue: `requeueConversation`, reason `agent_gone` (ADR 0015 section 8) | `AGENT_GONE_GRACE_MS = 120_000` |
  | Visitor of an open conversation that an agent has accepted at least once (`first_accepted_at IS NOT NULL`; ADR 0015 R15) | not connected for 10 minutes | `endConversation`, reason `visitor_left` (ADR 0015 section 9) | `VISITOR_GONE_GRACE_MS = 600_000` |
  | **New:** an open conversation an agent has | the agent who has it now has written, the visitor has not written since, and that silence passed the workspace's limit (ADR 0015 R19) | `endConversation`, reason `silence` | `tenant_settings.chat_silence_limit_minutes` |

  The silence rule reads Postgres only, but it runs behind the same guards: with Valkey
  unreadable or no API process serving, it ends nothing, and its clock is measured from
  `greatest(last_agent_message_at, serving_since)`. `last_agent_message_at` is the last public
  message of the agent who has the conversation **now**: `requeueConversation` sets it to NULL,
  so after a transfer or an `agent_gone` re-queue the rule cannot fire until the next agent has
  written to the visitor (ADR 0015 R19). The rule never fires on a NULL clock.
- **D3. What is sent (section 6).** `chat:visitor_presence` goes to the staff room
  `t:<tenant>:conversation:<id>:staff` with `conversation_id`, `connected`,
  `disconnected_since` and `ends_at`. While connected the two times are null. Otherwise
  `disconnected_since` is the visitor's `aliveUntil` and `ends_at` is
  `greatest(aliveUntil, serving_since) + VISITOR_GONE_GRACE_MS`: the moment the tick's rule will
  fire, give or take one tick. `GET /conversations/{id}` carries the same three values, and
  `GET /inbox/chats` carries `visitor_connected`; both are null when the leases cannot be read.
- **D4.** Queue counts are no longer a poke to `t:<tenant>:agents`. That room carries
  `presence:state` only; the inbox is told through the scoped rooms of ADR 0015 section 12.
- **D5. Visitors (section 7).** The REST hook renews `<conversation_id>:rest` on every
  `/widget/conversations/**` operation that names a conversation. **The pre-chat form is
  optional and off by default** (CHT-02a): the widget needs `chat_online` before it shows
  either the message box or, when the workspace switched it on, the pre-chat form; with nobody
  available it shows the offline form (CHT-08). `chat_online` stays one boolean in the
  bootstrap answer.
- **D6.** Nothing about presence is sent to `/visitor`, as before. A colleague who is watching
  a chat is not shown to anyone: there is no "viewers" list for conversations in the MVP.

Time in these rows is controlled as ADR 0014 section 18 says (T1, T2): the tick is called as a
function with a `FakeClock`, and leases are written by the test with scores from that clock.

| Check | Story | Fails when |
| --- | --- | --- |
| Fake clock, leases written by the test: a visitor not connected for 10 minutes ends the conversation as `visitor_left`; at 9 minutes 50 seconds nothing; with `realtime:instances` empty for 20 minutes and then live, nothing ends until 10 minutes after `serving_since`. `ends_at` in `chat:visitor_presence` and in the read is within one tick of the time the conversation ended (D2, D3) | CHT-07, CHT-10 | the grace, the guard or the announced time is wrong |
| The two-tenant helper: B's tick run never reads or ends A's conversation; a lease key of A is never built in B's run; B's staff sockets receive no `chat:visitor_presence` for A's conversation | CHT-04a (first row of this ADR's table, kept) | presence crosses workspaces |
| With the pre-chat form off, the bootstrap answer carries `chat_online` and the widget shows the message box; with it on, the form; with nobody available, the offline form (D5) | CHT-02a, CHT-08 | the widget asks for details the workspace did not ask for |
| An agent with "my groups" outside the chat's group receives `presence:state` and no other event when that chat starts (D4) | WS-09 | a queue signal still reaches every agent |
| The tick with a conversation whose `last_agent_message_at` is NULL (just accepted after a transfer, the previous agent wrote 20 minutes ago, fake clock): no `silence` end; the same row with the new agent's message 5 minutes old and no visitor message since: ended as `silence` (D2) | CHT-07 | a re-queued chat ends on the previous agent's clock |

## Context

PRD section 16 gives presence one line: set explicitly, kept alive by heartbeats, Away after 60
seconds without a socket, Offline after 10 minutes. WS-05 adds "Away after 15 minutes without
activity"; CHT-10 adds "an agent gone for 2 minutes loses their chats" and "a visitor gone for 10
minutes has left". None of them says where "connected" is stored when an agent has three tabs on
two API processes, or what happens to those clocks when a process dies. Five failures to prevent:

1. An agent with two tabs closes one and is shown as gone, or loses their chats.
2. An API process dies and its agents stay "connected" for ever, because the code that would
   have marked them gone died with it.
3. An outage of ours (the API, Valkey or the worker) is read as "everybody left": every chat is
   handed to another agent, or every visitor is recorded as having left.
4. One workspace sees who is online in another.
5. Presence floods the Socket.IO stream that recovery and chat messages depend on.

**Forecast.** Prevents the five failures above. Cost to change later: "status is stored, the
connection is derived" is expensive once WS-05 and the routing code read it; the system setting
an agent Away or Offline (section 3) is cheap to change to "derived only"; every number is a
named constant and cheap. The Valkey keys hold nothing that outlives 15 minutes, so their format
can change with a deploy. Revisit on the signals under "Revisit when".

## Options

**Where the agent's status lives**

| Option | For | Against |
| --- | --- | --- |
| A. The status the agent chose in Postgres (`user.presence`, exists); whether they are connected in Valkey; what others see is worked out from both (chosen) | The choice survives a restart of anything. Nothing is written to Postgres on a timer. A lost Valkey loses only what live sockets write again within a minute. | Two stores are read to answer "is Aisha available". |
| B. Everything in Valkey | One store. | The agent's choice is lost with Valkey; with ADR 0010 question 6 the realtime Valkey has no disk. |
| C. Everything in Postgres, a row per socket updated by the heartbeat | One store, in the transaction. | About 8 writes a second at 500 sockets for rows that are dead a minute later; ADR 0009's re-validation would start writing to the database. |

**How "connected" is known across tabs and API processes**

| Option | For | Against |
| --- | --- | --- |
| A. One lease per socket in a per-workspace sorted set, renewed by the socket's own timer; connected means "has at least one lease that has not run out" (chosen) | A dead process needs no clean-up: its leases run out. Tabs and processes need no coordination. | A crash is seen up to 90 seconds late. |
| B. A counter per agent, plus 1 on connect and minus 1 on disconnect | Smallest. | A process that dies never subtracts: failure 2. |
| C. Ask Socket.IO (`fetchSockets()` on the agent's room) | No state of ours. | A request to every API process through the stream on each question, and a dead process simply does not answer. |

**Who acts when a clock runs out (2 minutes, 10 minutes, 15 minutes)**

| Option | For | Against |
| --- | --- | --- |
| A. One worker tick every 10 seconds reads the state and decides; no timer is stored anywhere (chosen) | Nothing to cancel when the agent comes back: the next tick simply sees a live lease. Survives any crash. Safe to run twice. | Deadlines are up to 10 seconds late. One small query per workspace per tick. |
| B. A delayed job per disconnect, cancelled on reconnect | Exact to the second. | The API would add jobs itself (ADR 0006 gives that to the relay only), a crashed process schedules nothing, and a missed cancel hands a present agent's chats away. |
| C. A timer in the API process that saw the disconnect | No job. | Dies with the process; single-process state blocks G4. |

**What refreshes the lease**

| Option | For | Against |
| --- | --- | --- |
| A. The 60-second re-validation timer of ADR 0009 (chosen) | One timer per socket. A socket that fails re-validation is disconnected in the same tick, so a socket with no rights never holds a lease. | The lease must outlive 60 seconds (90). |
| B. Each Socket.IO ping (25 seconds), as PRD section 16 says | Shorter lease. | A second per-socket hook, 20 writes a second instead of 8, and it knows nothing about rights. The ping still does its real job: the server notices a dead connection within 45 seconds and fires `disconnect`. |

**After the system set an agent Away or Offline**

| Option | For | Against |
| --- | --- | --- |
| A. The stored status changes and stays until the agent chooses Online again (chosen) | Opening the app the next morning never makes someone available for chats by accident. Matches WS-05 ("my status becomes Away") and J3.1 ("sets status Online"). | One click after a long break or a 10-minute network loss. |
| B. Derived only: the status comes back by itself with the socket or the next keypress | No click. | A status the agent did not choose puts chats in front of them. |

## Decision

### 1. Three words, defined once

| Word | Meaning | Lives in |
| --- | --- | --- |
| **Status** | What the agent chose: `online`, `away` or `offline` (`user.presence`). `NULL` on a staff row reads as `offline` | Postgres |
| **Connected** | The agent has at least one `/staff` socket whose lease has not run out | Valkey |
| **Shown presence** | What colleagues see: status `offline`: `offline`; not connected: `away`; otherwise the status | worked out by `shownPresence(status, connected)`, a pure function |

**Available** (used by ADR 0012 to offer a chat) is: status `online` and connected. Capacity and
group are routing's business. An agent with no socket is never offered a chat, from the moment
the server knows, not 60 seconds later: an offer nobody can see costs the visitor 30 seconds.

### 2. The lease

> **Amended by ARCH-05 (see the amendment at the top of this file):** a visitor's member is keyed by `conversation_id` (D1).

- **Keys.** Built only by `presenceKey(tenantId, name)` in
  `packages/realtime/src/server/presence/presence-keys.ts`, which returns a branded
  `PresenceKey`. Every key starts with the workspace, like a room name (ADR 0009 section 5).

  | Key | Type | Member | Score |
  | --- | --- | --- | --- |
  | `t:<tenant>:presence:staff` | sorted set | `<user_id>:<socket_id>` | when this socket's lease runs out (milliseconds) |
  | `t:<tenant>:presence:visitors` | sorted set | `<chat_session_id>:<socket_id>`, or `<chat_session_id>:rest` | the same |
  | `t:<tenant>:presence:active` | sorted set | `<user_id>` | the agent's last activity (section 4) |
  | `t:<tenant>:presence:published` | hash | `staff`, `visitor:<chat_session_id>` | the last value the tick sent (section 6) |
  | `realtime:instances` | sorted set | an API process's random ID | when that process's own lease runs out |
  | `realtime:serving_since` | string | | section 5 |

  The two `realtime:` keys are the only ones without a workspace. They hold no workspace data.
- **Written by the gateway, three times in a socket's life:**
  1. on `connection` (recovered or not): `ZADD key <now + 90 s> member`;
  2. on every tick of the socket's re-validation timer (ADR 0009 section 7), after `revalidate`:
     the same `ZADD`. A re-validation that could not run (the database is down) still renews
     the lease; one that **failed** disconnects the socket, which is step 3;
  3. on `disconnect`, whatever the reason: `ZADD key XX <now> member`. The entry stays as a
     record of "alive until now".
- **`aliveUntil(agent)`** is the highest score among that agent's members; the same per chat for
  a visitor. Connected means `aliveUntil > now`. Several tabs, several processes and a recovered
  socket (same socket ID, same member) all reduce to "the highest score".
- **A dead API process** runs no step 3. Its leases run out 30 to 90 seconds later by
  themselves.
- **One timer, started with a random first delay of 30 to 60 seconds,** then every 60. After a
  restart 500 sockets reconnect in the same second; without the spread they would re-validate in
  the same second every minute for ever. (A detail ADR 0009 left open; the 60-second bound and
  the 90-second lease both hold.)
- **Each API process** also renews its own entry in `realtime:instances` every 10 seconds with a
  30-second lease (section 5).
- **Nothing is emitted** on a connect, a disconnect, a ping or a lease renewal. The lease is
  state; the tick publishes changes (section 6).
- `socket.data` is unchanged (ADR 0009 section 2): the member is built from `userId` or
  `chatSessionId` and the socket's ID.
- **Clocks.** Scores are written with the API host's clock and read with the worker's. Hosts
  must run NTP; a skew of seconds shortens or lengthens a grace by that much (G4 note).

### 3. Status changes

One use case, `setAgentPresence(tx, { userId, presence, cause })` in
`packages/services/src/chat/`, is the only writer of `user.presence`. If the value changes it
enqueues the internal outbox event `user.presence_changed { user_id, presence, cause }` in the
same transaction (a commit is behind it, so ADR 0010's rule sends it through the outbox). It
writes no `ticket_event` and locks no ticket.

| Who | When | `cause` |
| --- | --- | --- |
| The agent | `PUT /agents/me/presence` (exists; needs `chat.accept`). Works without a socket: the status is stored, and the agent is shown `away` until a socket exists | `self` |
| The tick | status `online` and no activity for 15 minutes (WS-05): `away` | `idle` |
| The tick | status `online` or `away` and not connected for 10 minutes (PRD section 16): `offline` | `gone` |

- **The agent goes back to Online by choosing it.** Activity or a new socket never changes the
  status. The agent's own tabs learn of an `idle` or `gone` change from `presence:state` and
  show "You were set to Away" with one button.
- **Changing status never moves a chat.** Going Away or Offline keeps the agent's active chats
  (WS-05, CHT-09) and stops new offers; ADR 0012 withdraws an open offer.
- Deactivation and sign-out need no rule here: the kick removes the sockets (ADR 0010 section 8),
  so the agent is not connected at once, and the 10-minute rule sets `offline`.

### 4. Activity (WS-05)

- The gateway records activity on **any event a `/staff` socket sends**, at most once per socket
  per 60 seconds: `ZADD t:<tenant>:presence:active GT <now> <user_id>`. Writing it on connect
  too means a fresh sign-in starts a fresh 15 minutes.
- The agent app sends `presence:active {}` (an empty object, strict) at most once a minute per
  tab, and only if there was a keypress or a click since the last one. It is never acknowledged
  and never relayed.
- Accuracy is about a minute, which is enough for a 15-minute rule.

### 5. The tick

> **Amended by ARCH-05 (see the amendment at the top of this file):** the tick reads open conversations, ends and re-queues through ADR 0015's use cases, and has one new rule, silence (D2).

A Job Scheduler in the worker, `chat-tick`, every 10 seconds. It loops over the workspace list
(ADR 0002: "a job that covers all tenants reads the `tenant` list and loops") and, per
workspace, opens one `withTenant` transaction to read what could need a decision: staff whose
status is not `offline`, and chats that are `queued` or `active`. A workspace with neither costs
one small query and is left. The presence rules below run first, then the routing pass of
ADR 0012.

**The tick needs evidence.** Three guards, in this order, before any rule acts:

1. **Valkey cannot be read: do nothing** for that tick. Log and count it.
2. **No API process is serving: do nothing.** If `realtime:instances` has no live entry, the tick
   deletes `realtime:serving_since`. When it next sees a live entry and the key is missing, it
   sets it to now. Every clock below is measured from `max(aliveUntil, serving_since)`, so after
   any outage of ours every agent and visitor gets a full new grace from the moment the API is
   back.
3. **No entry at all for someone who should have one** (an agent with an active chat or a status
   that is not `offline`, a visitor of a live chat): the tick writes one with score now and
   decides nothing this time. A flushed or restarted Valkey therefore starts the clocks again;
   live sockets renew their leases within 60 seconds.

**The rules,** decided by one pure function, `decidePresence(snapshot, now)`, in
`packages/realtime/src/server/presence/`, and carried out by use cases in
`packages/services/src/chat/`, one transaction per agent or chat:

| Who | Condition | Action | Constant |
| --- | --- | --- | --- |
| Agent, status `online` | last activity 15 minutes ago or more | `setAgentPresence(away, idle)` | `AGENT_IDLE_AFTER_MS = 900_000` |
| Agent, status not `offline` | not connected for 10 minutes | `setAgentPresence(offline, gone)` | `AGENT_OFFLINE_AFTER_MS = 600_000` |
| Agent with active chats | not connected for 2 minutes | each chat goes back to the queue (ADR 0012 section 7) | `AGENT_GONE_GRACE_MS = 120_000` |
| Visitor of a `queued` or `active` chat | not connected for 10 minutes | the chat ends as `visitor_left` (ADR 0012 section 8) | `VISITOR_GONE_GRACE_MS = 600_000` |

- **`AGENT_GONE_GRACE_MS` is not the recovery window.** ADR 0009's
  `maxDisconnectionDuration` is how long Socket.IO keeps a session to restore; this is how long
  a visitor waits for their agent. Both are 120,000 today. They are two constants in two files,
  neither is computed from the other, and no presence or routing code reads `socket.recovered`.
- The clock starts when the server sees the last socket go: at once for a closed tab, up to 45
  seconds after a silent network loss (the Socket.IO ping), and at the end of the lease after a
  process crash. So "2 minutes" is at least 120 and at most 130 seconds after the server
  noticed. An agent who reconnects at 90 seconds has a live lease and nothing happens.
- The tick removes entries older than 15 minutes and entries of chats that have ended.

### 6. What is sent, to whom

> **Amended by ARCH-05 (see the amendment at the top of this file):** `chat:visitor_presence` also carries `disconnected_since` and `ends_at` (D3); queue counts moved to scoped inbox rooms (D4).

| Socket event | Room | Payload | Sent by |
| --- | --- | --- | --- |
| `presence:state` | `/staff`, `t:<tenant>:agents` | `agents: [{ user_id, presence }]`: every active staff member with their shown presence | the `realtime` job for `user.presence_changed` (outbox); and the tick, when the value differs from the last one published |
| `chat:visitor_presence` | `/staff`, `t:<tenant>:chat:<chat_session_id>` | `chat_session_id`, `connected` | the tick, when the value differs from the last one published |
| `presence:active` | client to server only | `{}` | the agent app |

- **A value, not an event.** Each `presence:state` replaces the one before. Two publishers can
  cross; the tick compares with `t:<tenant>:presence:published` and corrects within 10 seconds.
- **After every connect, recovered or not,** the agent app reads `GET /agents/presence` (new;
  the same list, built by the same function) and the chat sessions it shows (which carry
  `visitor_connected`). With recovery on, a replayed `presence:state` can be old; the read comes
  after it and wins.
- **A colleague's connect or disconnect shows up to 10 seconds late.** A status the agent chose
  shows within about a second. Routing never reads the published value: it reads the leases.
- **Queue counts** are not in this event. They depend on the reader's ticket scope (IAM-06), so
  they are a poke and a REST read (ADR 0012 section 9).
- Nothing about presence is ever sent to `/visitor`.

### 7. Visitors

> **Amended by ARCH-05 (see the amendment at the top of this file):** the pre-chat form is optional and off by default; paths are `/widget/conversations/**` (D5).

- A `/visitor` socket holds a lease exactly as a staff socket does, keyed by its chat.
- **A visitor without a socket is still present while it polls.** A network that blocks
  WebSocket reads over REST every 5 seconds (ADR 0010 section 6). A hook on every
  `visitor_token` operation that names a chat renews the member `<chat_session_id>:rest` for 30
  seconds after the credential check passed. It never fails the request. Staff have no such
  path: an agent without a socket cannot chat (ADR 0014 question 8).
- Moving between pages of the customer's site drops and reopens the socket within seconds; the
  10-second tick never sees it, so the agent's "visitor disconnected" badge does not flicker.
- **Is anyone there?** The widget needs one fact before it shows the pre-chat form (CHT-08):
  `chat_online`, true when at least one agent is available. It is one boolean in the bootstrap
  answer, never a count and never a name.
- A chat whose credentials ended (ADR 0009 section 9) loses its sockets, so the agent sees the
  visitor disconnected, and the 10-minute rule ends the chat.

### 8. Stream budget

ADR 0010 section 9 allows 30 entries a second for everything that is not a message, a sync, a
read receipt or typing. Presence and routing together plan for **12**, leaving 18 for ticket and
view pokes, kicks and notifications. At the PERF-03 load (250 live chats, about 60 workspaces):

| Source | Entries per second |
| --- | --- |
| `presence:state` (a status change, or a connect or drop longer than 10 seconds) | 1 |
| `chat:visitor_presence` (one change per chat every 2 minutes) | 2 |
| Offers, lifecycle events, room joins and leaves, the queue poke (ADR 0012 section 10) | 7 |
| Headroom | 2 |
| **Presence and routing** | **12** |

- Bounded by design: at most one `presence:state` per workspace per tick and one
  `chat:visitor_presence` per chat per tick, and only on a change.
- An API restart publishes nothing: the old leases are still good while the sockets reconnect.
- Both publishers count what they emit: `realtime_stream_entries_total{event}`. QA-04 reports
  the split, so this table is checked, not believed.

### 9. Which Valkey

Every key of section 2 is read and written through `REALTIME_VALKEY_URL`, the adapter's own
setting (ADR 0010 section 8), never through BullMQ's connection.

| ADR 0010 question 6 | Presence keys | The tick (a BullMQ Job Scheduler) |
| --- | --- | --- |
| Split (recommended there): a small realtime Valkey with no disk | on the realtime Valkey. Losing it loses nothing that guard 3 and the next lease renewal do not rebuild | on the jobs Valkey |
| One Valkey | on it; the same setting, no code change | on it |

If the realtime Valkey is full and refuses writes, API processes cannot renew their own entry in
`realtime:instances` either, so guard 2 stops the tick from reading stale leases as "gone".

### 10. Recovery on or off

Presence is the same either way. With recovery on, a restored socket keeps its ID and renews
the same member; with it off, a reconnect is a new member and the old one runs out. Both are
"the highest score". The only difference is the replayed `presence:state` of section 6, which
the read after connect overrides.

### 11. A cross-workspace subscription

- **There is nothing to ask for.** No client event joins a presence room. `t:<tenant>:agents` is
  joined by the server at connect from `socket.data.tenantId` (ADR 0009 section 5), and
  `presence:active` carries no ID at all, so a client cannot name another workspace.
- `chat:visitor_presence` goes to a `/staff` chat room. An agent of workspace B who sends
  `chat:watch` with a chat of workspace A gets `not_found` (ADR 0009 section 6) and is never in
  that room.
- Valkey has no row-level security. The workspace prefix of `presenceKey` is the isolation: the
  gateway passes `socket.data.tenantId`, the tick passes the workspace of its `withTenant`, and
  the list in `presence:state` is built from `user` rows read under RLS.

### 12. Where the code goes

| What | Where | Lane |
| --- | --- | --- |
| `presence:state`, `presence:active`, `chat:visitor_presence` types; the constants of this ADR | `packages/realtime/src/protocol/` | realtime-dev |
| `presenceKey`, the lease writer and reader (`aliveUntil`, `connectedStaff`), `decidePresence`, `shownPresence`, the snapshot builder | `packages/realtime/src/server/presence/` | realtime-dev |
| Lease writes on connection, timer tick and disconnect; the activity write; the instance lease | `apps/api/src/realtime/` | realtime-dev |
| The REST lease hook for visitor operations | `apps/api/src/plugins/` | backend-dev (security lane) |
| `setAgentPresence`; the use cases the tick calls | `packages/services/src/chat/` | realtime-dev |
| `chat-tick` scheduler and job | `apps/worker/src/schedulers/`, `apps/worker/src/jobs/chat-routing/` | realtime-dev |

### Differences from the PRD and earlier ADRs

- PRD section 16: "kept alive by socket heartbeats (every 25 s)". The ping stays at 25 seconds
  and detects dead connections; the lease is renewed every 60 seconds by ADR 0009's timer.
- PRD section 16: "a socket gone for 60 s marks the agent Away for routing". Here no offer is
  made from the moment no socket is known.
- "Offline after 10 minutes" and WS-05's "Away after 15 minutes" change the stored status, and
  the agent returns to Online by choosing it.
- ADR 0009 section 7 said nothing else is kept in process memory beside the timer: the
  per-socket "activity written at" time joins it. The timer gains a random first delay.
- ADR 0009's room table says `t:<tenant>:agents` carries "presence, queue counts": it carries
  presence and a queue poke without numbers.
- A new internal outbox event, `user.presence_changed` (ADR 0008 section 10 left presence out of
  `user.updated` on purpose).

## Consequences

- Tabs, processes and crashes need no special case: connected is "one live lease".
- No clock is stored, so nothing has to be cancelled, and every rule can be tested by calling
  one pure function with a time.
- An outage of the API, Valkey or the worker never hands a chat away or ends one; clocks start
  again when service is back. The price: after an outage a truly absent agent keeps their chats
  for 2 more minutes.
- Deadlines are up to 10 seconds late, and a crashed process's agents are seen up to 90 seconds
  late.
- An agent set Away or Offline by the system clicks once to come back.
- The tick costs one query per workspace every 10 seconds, whether or not the workspace chats.
- **G4:** nothing here blocks the move. No state in a process except per-connection timers; NTP
  on every host; the tick loops over workspaces, which is the first thing to change at scale.

## How it is tested (fitness checks)

Socket tests are `*.realtime.test.ts` (two API processes and the worker, Testcontainers, a fake
clock from `packages/testing`) unless marked. Each row is added to the named story's acceptance
criteria by the orchestrator.

| Check | Story | Fails when |
| --- | --- | --- |
| **Cross-workspace:** with agents of A and B connected (the two-tenant helper), A's agent changes status and A's visitor connects and drops: B's socket receives no `presence:state` and no `chat:visitor_presence`; `GET /agents/presence` on B's host lists no user of A; B's `chat:watch` on A's chat is `not_found`; an event to A's room reaches A's agent (positive control) | CHT-04a | presence crosses workspaces |
| `presence:active` with any key in its payload is `invalid`; no key of another workspace changes | CHT-04a | a client can name a user or workspace |
| Unit tests of `presenceKey`: every key starts with `t:<tenant>:`; a source scan finds `:presence:` only in `presence-keys.ts` | CHT-04a (unit) | a key is built by hand |
| Two tabs on two API processes: closing one leaves the agent `online` and available; closing both shows `away` within one tick | CHT-04a | failure 1 |
| One API process is killed (`SIGKILL`): its agents are not connected within 90 seconds, with no disconnect handler having run | CHT-10 | failure 2 |
| Unit tests of `decidePresence` with a fake clock: 119 seconds gone: nothing; 120: re-queue; a reconnect at 90: nothing; 10 minutes: `offline`; 15 minutes idle: `away`; visitor 10 minutes: `visitor_left` | WS-05 (idle, offline), CHT-10 (the two graces) | a clock is wrong |
| **The three guards:** with Valkey stopped, with no API process for 5 minutes, and after `FLUSHALL`, the tick re-queues nothing and ends nothing; clocks start when service returns | CHT-10 | failure 3 |
| A type test: `AGENT_GONE_GRACE_MS` and the recovery window are separate exported constants; a source scan finds no `recovered` in `server/presence/` or `services/src/chat/` | CHT-10 | the grace is coupled to recovery |
| A socket that fails re-validation (a deactivated agent) has no live lease after that tick | CHT-04a | presence outlives rights |
| A visitor with no socket that reads over REST every 5 seconds for 11 minutes is not ended | CHT-10 | polling visitors are thrown out |
| System-set Away stays Away after activity and after a reconnect; `PUT /agents/me/presence` returns to Online | WS-05 | the status returns by itself |
| 500 sockets reconnect after an API restart: no `presence:state` is published, and re-validation is spread over 30 seconds | QA-04 | a restart floods the stream or the database |
| k6 at the PERF-03 load: presence and routing events stay at or under 12 entries a second (`realtime_stream_entries_total`) | QA-04 | the budget of section 8 is wrong |

## Follow-ups this decision causes

| What | Story |
| --- | --- |
| `user.presence_changed` in `OUTBOX_EVENT_TYPES` and `WEBHOOK_EXCLUDED_EVENT_TYPES`: `user_id`, `presence`, `cause` (`self`, `idle`, `gone`); `setAgentPresence`; `GET /agents/presence` (new operation, `chat.accept`); the description of `PUT /agents/me/presence` loses "heartbeats keep it alive"; the lease, `presence:state`, the tick with its guards and the instance lease | CHT-04a |
| `chat_online` in the widget bootstrap answer | CHT-08 |
| `presence:active`, the idle and offline rules, the "You were set to Away" notice | WS-05 |
| `updateAgentSettings.chat_capacity` accepts 0 to 100; WS-05 says 1 to 10 | WS-05 |
| A partial index for the tick, `user (tenant_id) WHERE presence IN ('online', 'away')` (expand migration, security review) | CHT-04a |
| `visitor_connected` on the staff read of a chat session (ADR 0010's follow-up); `chat:visitor_presence`; the REST lease hook | CHT-04a (the field), CHT-10 (the hook and the graces) |
| What the agent sees when a chat's credentials end (ADR 0009's follow-up): the visitor shown disconnected | CHT-03 |
| `realtime_stream_entries_total{event}` in both publishers; NTP on hosts | devops-engineer, with the first socket story |
| PRD PR: section 16 "Presence" (the three differences above) | orchestrator |

## Revisit when

- More than about 500 workspaces, or the tick takes over 2 seconds: read "which workspaces have
  live chats" in one query (a narrow function for the worker, as ADR 0006 discussed) instead of
  looping.
- A workspace has more than about 100 agents: send changes instead of the whole list.
- Agents complain about the click after a break: switch section 3 to derived only (option B).
- Support sees chats handed away while the agent was present: look at guard 2 and the clocks
  before changing any number.

## Questions Mohsin checks at G0

1. **The system changes an agent's status** (Away after 15 minutes idle, Offline after 10
   minutes without a connection), and the agent comes back to Online by choosing it, never by
   moving the mouse or reopening the app. Accept, over "it comes back by itself"?
2. **No offers the moment an agent has no connection,** instead of the PRD's 60 seconds. Accept?
3. **Deadlines are checked every 10 seconds,** so "2 minutes" is 120 to 130 seconds after the
   server noticed, and a crashed server process is noticed up to 90 seconds late. Accept?
4. **After an outage on our side, every clock starts again,** so nobody's chat is handed away or
   ended because we were down. A truly absent agent then keeps their chats 2 minutes longer.
   Accept?
5. **A visitor who can only poll (WebSocket blocked) counts as present;** an agent in the same
   position does not, because agents chat over the socket only (ADR 0014 question 8). Accept?
6. **The widget is told one thing about your team: whether anyone is available** (true or
   false), never how many or who. Accept?
7. **Colleagues see a connect or a drop up to 10 seconds late;** a status the agent chose shows
   within a second. Accept?
8. **Presence lives in the realtime Valkey** under either answer to ADR 0010 question 6; the
   status itself is in Postgres. Accept?
9. Is every difference from the PRD and from ADR 0009 listed above acceptable?
