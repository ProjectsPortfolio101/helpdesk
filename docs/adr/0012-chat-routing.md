# ADR 0012: The chat queue and every offer are rows in Postgres, an agent gets a chat only by accepting an offer, and every routing step is one transaction on one chat

- Status: **Superseded by ADR 0015** (ARCH-05, #212, 10 Dec 2026: a conversation is its own
  record, not a ticket). Every rule that still holds is restated there for conversations. Do not
  build from this file; it is kept for the record and nothing is deleted.
- Deciders: Mohsin, on the architect's recommendation. Needs security review (CLAUDE.md rule 5).
- Story: ARCH-02b (#114), run 3 of 4. Builds on ADR 0006 (event log, outbox, lock order),
  ADR 0008 sections 10 and 11 (event payloads), ADR 0009 (rooms), ADR 0010 (the outbox split,
  the publishers, "a lifecycle event never sets state on the client") and ADR 0011 (presence:
  "available", the tick, the two graces). ADR 0013, the last of this story, covers the
  unverified requester.
- Longer than one page on purpose: it is realtime-dev's brief for CHT-04, CHT-07 and CHT-10.
- Changed in fix round 1 (10 Dec 2026) after the reviews of PR #186: only the first candidate's
  slot lock waits (sections 2 and 4, security finding L6); the transfer note never reaches the
  `/staff` chat room, and "Differences" says what ADR 0010 now marks (finding M1, code review).

## Context

PRD section 16 gives routing two lines: a Redis sorted set of queued chats per group, a Redis
hash of agent load "refreshed from Postgres every minute to correct drift", and a Lua script
that assigns. But an assignment is already a Postgres transaction: it sets the ticket's
assignee, writes history and raises events (ADR 0006). Six failures to prevent:

1. Two agents get the same chat, or an agent gets more chats than their capacity.
2. A chat is assigned in one store and not in the other.
3. A chat waits for ever because one event or one timer was lost.
4. A chat is offered to an agent of another workspace or another group, or an offer shows an
   agent a ticket their scope hides (IAM-06).
5. Two chat flows deadlock.
6. An agent has an open offer and cannot see it, because the event came while they had no
   socket.

**Forecast.** Prevents the six failures above. Cost to change later: "the queue is in Postgres"
and "an open offer holds a slot" are expensive once reporting and three stories read the offer
table; the event names and keys are expensive once clients ship; "transfer puts the chat back in
the queue" is expensive to turn into a hand-over that waits; "`chat.requeued` is not sent to
webhooks" is cheap to open up and expensive to take back; every number is a named constant and
cheap. Revisit on the signals under "Revisit when".

## Options

**Where the queue, the offers and the load live**

| Option | For | Against |
| --- | --- | --- |
| A. Postgres: a queued chat is a `chat_session` row, an offer is a `chat_offer` row, load is a count (chosen) | One store, so nothing drifts and nothing is reconciled. An offer and the assignment it leads to are in the same transaction as the ticket change. Declines are counted because they are rows. Works with Valkey down or emptied. | A few small queries per routing step, and row locks. |
| B. Valkey: sorted set, load hash, Lua script (PRD section 16) | Fast; no row locks. | Failure 2: the Lua script and the Postgres commit are two steps, and the PRD's own answer is a repair job every minute. Lost with a Valkey that has no disk (ADR 0010 question 6). |
| C. Postgres as the truth, Valkey as a cache of it | Fast reads. | A second copy to keep right, for 25 agents per workspace. |

**Keeping an agent within capacity when two chats are routed at once**

| Option | For | Against |
| --- | --- | --- |
| A. An open offer holds one of the agent's slots; a slot is taken under a lock on that agent, taken last (chosen) | Accepting never needs a capacity check, so it cannot fail for "full". One kind of lock, always last, and a transaction never waits for one while it holds another: it cannot be part of a deadlock. | A Postgres advisory lock: one more idea to learn. |
| B. Lock the agent's `user` row | No new idea. | Other code locks that row first and tickets after (an admin editing or deactivating the agent), which is the reverse order. |
| C. Check capacity only when the agent accepts | No lock at offer time. | An agent with one free slot is offered five chats and four accepts fail. |

**What wakes routing**

| Option | For | Against |
| --- | --- | --- |
| A. One routing pass that reads the state and takes the next step, run on doorbells from the outbox and by the 10-second tick of ADR 0011 (chosen) | A lost doorbell costs 10 seconds, not the chat. The pass is safe to run twice and in parallel. | Two triggers for one function. |
| B. Events only | Fastest. | Failure 3. |
| C. The tick only | One trigger. | Every step waits up to 10 seconds. |

**How an agent accepts or declines**

| Option | For | Against |
| --- | --- | --- |
| A. REST operations; the socket only announces (chosen) | A request with an answer, validated by the published contract, with the errors and idempotency REST has. No new socket handler that writes. | One HTTP request per click. |
| B. Socket events with acknowledgements | One round trip less. | A second validator and error scheme for the same use case, and a second place that writes. |

**Transfer (CHT-07)**

| Option | For | Against |
| --- | --- | --- |
| A. The chat goes back to the queue and is offered to the target in the same transaction; "nobody available" is refused before anything changes (chosen) | One state machine: transfer and "agent gone" are the same step with a different reason. The check and the offer cannot disagree. | The sender is out at once. If the receiver does not accept, the visitor waits like any queued chat. |
| B. The chat stays with the sender until the receiver accepts | The visitor is never without an agent. | An active chat with an open offer: a second kind of offer, a second accept path, two agents in one room. |
| C. Assign to the target without asking | Simplest. | An agent gets a chat they did not accept, possibly over capacity. |

**"Aisha joined the chat" and the other notices**

| Option | For | Against |
| --- | --- | --- |
| A. Lifecycle events, not messages (chosen) | Keeps ADR 0010 section 1: only a message a person wrote gets a number. Text is translated by the client. | After a page reload the widget shows who is in the chat now, not the earlier notices. |
| B. Numbered system messages | Replayed and ordered for free. | Each is a public comment: it would count as a reply for SLA metrics, run triggers, store an English sentence and an agent's name in the transcript, and need a rule for erasure. |

**Saying why a chat ended**

| Option | For | Against |
| --- | --- | --- |
| A. Keep `state` and add `reason` (chosen) | Additive: `state` was confirmed in ADR 0010 and is in the published contract. | Two keys that must agree (a CHECK constraint). |
| B. More states | One key. | Changes a published enum and every `state IN (...)` already written. |
| C. Work it out from `assigned_at` | No change. | Wrong after a re-queue: a chat that had an agent and then timed out in the queue looks like one the agent ended. |

## Decision

> **Superseded by ADR 0015 sections 1 to 15 (ARCH-05).** Kept for the record.

### 1. What a chat's routing state is

| Fact | Where | Written by |
| --- | --- | --- |
| Waiting or being served | `chat_session.state`: `queued` or `active` | the use cases of this ADR |
| Who serves it | `ticket.assignee_id` (there is no agent column on `chat_session`) | the same |
| Which group it waits for | `ticket.group_id` | `startChat`, transfer, and ordinary ticket updates while `queued` |
| Who is being asked | a `chat_offer` row with `outcome IS NULL`; at most one per chat | the same use cases |
| When it first entered the queue, and last | `queued_at` (never changes), `requeued_at` (new) | the same |
| When it was first answered | `assigned_at`, set by the first accept only | the same |
| Why it ended | `end_reason` (new) | the same |

- **New table `chat_offer`** (follow-up, CHT-04a): `tenant_id`, `id`, `chat_session_id`,
  `agent_id`, `offered_at`, `expires_at`, `outcome` (`accepted`, `declined`, `timed_out`,
  `withdrawn`; NULL while open), `resolved_at`. Composite foreign keys to `chat_session` and
  `user` include `tenant_id`, so the database refuses an offer that names another workspace's
  agent. `UNIQUE (tenant_id, chat_session_id) WHERE outcome IS NULL` makes "one open offer per
  chat" the database's rule. The standard isolation policy of ADR 0002.
- **While a ticket's chat is `queued` or `active`, only these use cases change its
  `assignee_id`.** The ticket update use case refuses the change for a person (409, "Transfer
  the chat instead") and skips it for a trigger or automation. Otherwise a chat could move with
  no offer, no capacity check and no room change.
- **An agent gets a chat only by accepting an offer.** There is no direct assignment, including
  on transfer to a named agent.

### 2. The lock order

Every use case of this ADR runs in one `withTenant` and takes its locks in this order:

1. Read the `chat_session` row by ID, **no lock**, to find the ticket (as ADR 0010 step 1).
2. `lockTicket(tx, ticketId)`: **the ticket row first** (ADR 0006 section 1).
3. The `chat_session` row (`SELECT ... FOR NO KEY UPDATE`), then read everything again.
4. `chat_offer` rows of that chat. They are read for a decision or written only while 2 and 3
   are held, so they need no place of their own in the order.
5. **Last:** the agent's slot lock,
   `pg_advisory_xact_lock(hashtextextended('chat-slot:' || tenant_id || ':' || agent_id, 0))`.
   It ends with the transaction, so it is safe behind a connection pooler (G4). **A transaction
   waits for at most one slot lock, and only while it holds none.** When `offerNext` goes on to
   a second or third agent it takes their locks with `pg_try_advisory_xact_lock` on the same
   key, which never waits (section 4; security finding L6).

- **Locks 2 and 3 are taken even when no `ticket_event` is written** (a decline, a time-out).
  One rule with no cases.
- **One chat per transaction.** A job that handles several chats opens one transaction per chat.
  Two tickets are never locked together, so ticket locks cannot cross.
- `setAgentPresence` (ADR 0011) locks only its `user` row and never a ticket.

### 3. Who is offered a chat

An agent is a **candidate** for a chat when all of these hold:

1. an active staff user with `chat.accept`;
2. **available** (ADR 0011): status `online` and connected;
3. a member of the ticket's group. A chat whose ticket has no group: every agent who passes 1
   and 2 (question 6);
4. a free slot: active chats plus open offers is below `chat_capacity` (NULL counts as
   `DEFAULT_CHAT_CAPACITY = 3`);
5. has not declined this chat since it last entered the queue.

Candidates are ranked by: fewest offers for this chat since it last entered the queue; then
fewest slots in use (least busy); then longest since they last accepted an offer, never before
anyone (longest idle); then user ID. So everyone is asked once before anyone is asked twice, and
an agent who let an offer time out is asked again only after the others.

**Group decides who is offered; scope decides what they may read.** An offer carries IDs and
times only. For a preview the agent app reads the ticket through the ordinary REST read, which
applies IAM-06 with the one scope function: an agent whose scope is `assigned_to_me` gets 404
and a card without a preview, and can read the ticket the moment they accept. There is no
second copy of the scope rule and no "offer view" of a ticket.

### 4. Making an offer: `offerNext`

`offerNext(tx, { chatSessionId, connectedStaff, now, only?, exclude? })` in
`packages/services/src/chat/`. The caller holds locks 2 and 3, the chat is `queued` and has no
open offer.

- `connectedStaff` is read from Valkey **before** the transaction opens, through a
  `PresencePort` passed to the use case (interface in `packages/services/src/chat/`,
  implementation in `packages/realtime/src/server/presence/`). No use case calls Valkey inside a
  transaction. If presence cannot be read, no offer is made (fail closed) and the rest of the
  transaction goes ahead.
- One query ranks the candidates without locks. For the best one: take the slot lock, count
  their slots again, and if one is free insert the `chat_offer` row with
  `expires_at = now + OFFER_TIMEOUT_MS` (30,000) and enqueue `chat.offered`. If not, try the
  next, three candidates at most.
- **Only the first candidate's slot lock waits** (`pg_advisory_xact_lock`). For the second and
  the third the call is `pg_try_advisory_xact_lock` with the same key. If it returns false,
  another transaction is deciding about that agent: the agent is skipped, and no offer row is
  written, so the skip does not count as an offer in the ranking of section 3. A lock already
  taken stays held until the commit (a transaction-scoped advisory lock cannot be given back
  early), so one transaction may hold up to three.
- **Why (security finding L6).** Candidates are ranked per chat, so two passes can rank agents
  A and B in opposite orders. If every lock waited, one pass could hold A and wait for B while
  the other holds B and waits for A: a deadlock (`40P01`). With this rule a transaction that
  holds a slot lock never waits for another one, and the slot lock is last in the order of
  section 2, so no cycle can form.
- No candidate, or every candidate full or skipped: no offer. The chat stays `queued` and the
  next routing pass tries again.

### 5. Accept, decline, time-out, withdraw

| Step | Called by | After locks 2 and 3 | Outbox |
| --- | --- | --- | --- |
| **Accept** | `POST /chat/offers/{id}/accept` | the offer is open and mine: `ticket.assignee_id` = me, with its `ticket_event` (source `agent`); `state = 'active'`; `assigned_at = coalesce(assigned_at, now())`; offer `accepted` | `chat.agent_joined`, `chat.offer_closed`, and the ticket events ADR 0008 section 10 gives an assignee change |
| **Decline** | `POST /chat/offers/{id}/decline` | offer `declined`; `offerNext` | `chat.offer_closed`, and `chat.offered` if someone is next |
| **Time-out** | the alarm job; the routing pass | open and `expires_at <= now`: `timed_out`; `offerNext` | the same |
| **Withdraw** | the routing pass (the agent no longer passes rules 1 and 2 of section 3); a visitor leaving; the 5-minute rule | `withdrawn`; `offerNext` if the chat is still `queued` | the same |

- **Answers.** An offer that does not exist, is in another workspace or belongs to another
  agent: 404. An offer that is closed: 409 with `reason`: `taken` (the chat has another open
  offer or another agent), `ended`, or `expired`. Repeating my own accept: 200 with the chat.
- **No capacity check at accept:** the open offer held the slot.
- **Open means `outcome IS NULL`.** An accept that arrives after `expires_at` and before the
  time-out ran is accepted: the visitor gets an agent.
- **Two accepts at once** queue on the ticket lock. The second reads a closed offer and gets
  409 `taken` ("This chat was taken", CHT-04a).
- The decline and its next offer are one transaction and one trip through the outbox, which is
  what makes "offered to Lee within 1 second" hold.

### 6. The routing pass and what wakes it

`runRoutingPass(tenantId)`: read `connectedStaff`; list the workspace's `queued` chats with
their open offer, oldest `queued_at` first, without locks; then for each chat, in its own
transaction, take the locks, read again and apply **the first rule that matches**:

| | Condition | Step |
| --- | --- | --- |
| a | in the queue for `QUEUE_WAIT_MAX_MS` (300,000) or more since `coalesce(requeued_at, queued_at)` | end it with reason `no_agent` (section 8) |
| b | open offer, `expires_at <= now` | time-out |
| c | open offer whose agent no longer passes rules 1 and 2 of section 3 (deactivated, not `online`, not connected) | withdraw |
| d | no open offer | `offerNext` |

It runs in the `chat-routing` queue (`apps/worker/src/jobs/chat-routing/`):

| Woken by | How |
| --- | --- |
| `chat.started` (a new chat), `chat.ended` and `chat.requeued` (a slot is free), `user.presence_changed` (someone became available or stopped being) | the relay hands the outbox event to the queue (ADR 0006 section 4); the job runs the pass for that workspace |
| `chat.offered` | the job adds one delayed job, `expire-offer`, due at `expires_at` (`jobId = offer:<offer_id>`): **the alarm**. It calls the time-out step, which checks the row |
| The tick of ADR 0011, every 10 seconds, after its presence rules | the pass for every workspace that has a queued chat |

**An alarm is only a wake-up call.** Every deadline is a column, every step reads the row before
it acts, and the tick repeats what an alarm would have done. Losing every job in Valkey costs at
most 10 seconds.

### 7. Back to the queue: transfer, and an agent who is gone

Both are `requeueChat`: `ticket.assignee_id = NULL` with its `ticket_event`, `state = 'queued'`,
`requeued_at = now()`, the outbox event `chat.requeued`, then `offerNext`, in one transaction.
`queued_at` does not change, so the chat is first in its queue.

| | Transfer (CHT-07) | Agent gone (CHT-10) |
| --- | --- | --- |
| Called by | `POST /chat/sessions/{id}/transfer`, by an agent with `chat.transfer` and the ticket in scope | the tick, when an agent has not been connected for `AGENT_GONE_GRACE_MS` (ADR 0011 section 5) |
| `reason` | `transfer` | `agent_gone` |
| First | the target is read under RLS: a group or agent of another workspace is 404. Presence unreadable: 503 before the transaction opens. `offerNext` is called with `only` (a named agent; rule 3 is waived for them) or, for a group, with `exclude` the sender. **If it makes no offer the whole transaction rolls back and the answer is 422: nothing changed** | the chat is still `active` and still that agent's; otherwise skip |
| Also | the internal note, if any: a comment with `public = false` and no `chat_seq` (ADR 0010 section 1). It is never emitted to a chat room, on `/visitor` or on `/staff`: the receiving agent reads it over REST (ADR 0010 section 10; security finding M1); `ticket.group_id` = the target group for a group transfer | `ticket_event` source `system` |
| If the first offer is not accepted | the chat is offered in the ticket's group like any queued chat | the same |

- The 2 minutes are ADR 0011's `AGENT_GONE_GRACE_MS`, measured from leases. They are not the
  recovery window and no code here reads `socket.recovered`.
- Going Away or Offline never re-queues (WS-05, CHT-09). Rule c withdraws that agent's open
  offers.
- Group membership is checked when an offer is made, not afterwards: a group changed while an
  offer is open takes effect at the next offer, 30 seconds later at most.

### 8. Ending a chat, and why

Every end takes the locks, withdraws an open offer, sets `state`, `ended_at` and `end_reason`,
writes the `ticket_event` and enqueues `chat.ended { chat_session_id, ticket_id, state, reason }`.

| What happened | Caller | `state` | `reason` |
| --- | --- | --- | --- |
| The agent ended it (CHT-07) | `POST /chat/sessions/{id}/end` | `ended` | `agent_ended` |
| The visitor left a chat that had been answered: pressed leave, or gone 10 minutes (CHT-07, CHT-10) | the visitor's leave operation (new); the tick | `visitor_left` | `visitor_left` |
| The visitor left before any agent ever accepted (`assigned_at IS NULL`): "visitor left before answer" (CHT-04b) | the same two | `visitor_left` | `visitor_left_unanswered` |
| 5 minutes in the queue (CHT-04b "Nobody is available") | the routing pass | `ended` | `no_agent` |

- **So yes: `chat.ended` needs a reason.** `state` alone cannot tell "the agent ended it" from
  "nobody came", and `assigned_at` cannot after a re-queue.
- Two CHECK constraints keep the pair honest: `end_reason IS NULL` exactly while `state` is
  `queued` or `active`; `state = 'visitor_left'` exactly when `end_reason` starts with
  `visitor_left`.
- CHT-04b decides what the widget shows on `no_agent` (the leave-a-message form) and what
  happens to the ticket. This ADR gives it the event.
- **CHT-04b's "he ends the chat before any agent accepts" needs an operation the contract does
  not have:** `POST /chat/sessions/{id}/leave` with the visitor JWT. `endChatSession` stays
  staff-only (CHT-07 "Only agents can ... end-for-everyone").

### 9. What the clients do

- **An agent learns of an open offer by reading, not by the event.** After every connect,
  recovered or not, the agent app reads `GET /chat/offers` (my open offers: `id`,
  `chat_session_id`, `ticket_id`, `group_id`, `queued_at`, `expires_at`), its live chats and
  `GET /chat/queue`. `chat:offer` and `chat:offer_closed` cause the same read. **A card is drawn
  only from what the read returned,** and the alert sounds when the read returns an offer the
  tab has not shown. An offer event that was missed, replayed late or delivered twice therefore
  changes nothing.
- After every connect the agent app sends its `chat:watch` and `ticket:watch` again; it cannot
  know which the server kept.
- The widget follows ADR 0010 section 6: a lifecycle event is announced, then the chat session
  is read. **While `queued` it reads its chat session every 15 seconds** for `queue_position`
  (1 plus the queued chats of the same group with an earlier `queued_at`). No socket event
  carries the position.
- **Queue counts for staff** depend on scope, so they are a poke: `queue:changed {}` to
  `t:<tenant>:agents`, then `GET /chat/queue`, which counts only chats the caller may read.

### 10. Events

**Outbox events** (`@helpdesk/api-spec/events`; no code is changed by this story):

| Event | Keys | Webhooks | Status |
| --- | --- | --- | --- |
| `chat.requeued` | `chat_session_id`, `ticket_id`, `reason` (`transfer`, `agent_gone`), `previous_agent_id`, `group_id` (nullable: the group it now waits for) | not in the MVP (question 9) | **new** |
| `chat.ended` | `chat_session_id`, `ticket_id`, `state`, **`reason`** (`agent_ended`, `visitor_left`, `visitor_left_unanswered`, `no_agent`) | yes | one key added |
| `chat.offered` | `chat_session_id`, `ticket_id`, `offer_id`, `agent_id`, `expires_at` | never | new, internal |
| `chat.offer_closed` | `chat_session_id`, `ticket_id`, `offer_id`, `agent_id`, `outcome` (`accepted`, `declined`, `timed_out`, `withdrawn`) | never | new, internal |
| `user.presence_changed` | ADR 0011 section 3 | never | new, internal |
| `chat.started`, `chat.agent_joined`, `chat.message_created` | unchanged | unchanged | confirmed |

`chat.agent_joined` is raised by an accept and by nothing else. ADR 0008's "accepted or was
transferred the chat" still holds: a transferred chat is accepted by its new agent.

**Socket events.** All ride the outbox (a commit is behind each) through the `realtime` queue
of ADR 0010 section 8. One object argument each.

| Socket event | From | `/staff`: room, payload | `/visitor`: payload |
| --- | --- | --- | --- |
| `chat:offer` | `chat.offered` | `t:<tenant>:agent:<agent_id>`: `offer_id`, `chat_session_id`, `expires_at` | never sent |
| `chat:offer_closed` | `chat.offer_closed` | the same room: `offer_id`, `chat_session_id`, `outcome` | never sent |
| `chat:agent_joined` | `chat.agent_joined` | ADR 0010 section 10; then the agent's sockets **join** the chat room | ADR 0010 |
| `chat:requeued` | `chat.requeued` | the chat room: `chat_session_id`, `ticket_id`, `reason`, `previous_agent_id`, `group_id`; then the previous agent's sockets **leave** | `chat_session_id`, `reason` |
| `chat:ended` | `chat.ended` | ADR 0010's keys plus `reason`; then the room is emptied | ADR 0010's keys plus `reason` |
| `queue:changed` | `chat.started`, `chat.agent_joined`, `chat.requeued`, `chat.ended` | `t:<tenant>:agents`: `{}` | never sent |

**Notices are not messages.** They take no `chat_seq` and add no comment:

| The visitor sees | From |
| --- | --- |
| "Aisha joined the chat" | `chat:agent_joined` |
| "You're being connected to another agent" | `chat:requeued`, `reason: transfer` |
| "Finding another agent" | `chat:requeued`, `reason: agent_gone` |
| "You are number 3 in the queue" | `queue_position` on the chat session read |
| The leave-a-message form | `chat:ended`, `reason: no_agent` |

**Joining and leaving the staff chat room** (ADR 0009 section 5: "by the server for the assigned
agent"):

- The publishers of ADR 0010 section 8 gain `joinRooms(namespace, fromRoom, toRoom)` and
  `leaveRooms(namespace, fromRoom, toRoom)`: Socket.IO's `in(fromRoom).socketsJoin(toRoom)` and
  `socketsLeave`, which reach every API process. Both names come from `roomName` with the job's
  workspace.
- **The job reads the row, not the event.** It joins `t:<tenant>:agent:<agent_id>` to the chat
  room only if the chat is `active` and assigned to that agent now, and makes
  `previous_agent_id` leave only if the chat is not theirs now. Jobs run in parallel and out of
  order; reading the row makes the last one right.
- **The same rule runs on every staff connection and on every tick of the socket's
  re-validation timer:** `joinAssignedChatRooms(tx, context)` joins the chat rooms of the user's
  active chats. So a join that was missed, or sent while the agent had no socket, is repaired
  at connect or within 60 seconds. On a recovered connection it also leaves chat rooms of chats
  that are not the user's (the client sends its watches again, section 9).
- A join made this way skips `authoriseJoin` on purpose: the job has just read, under RLS, that
  the chat is that agent's, and an assignee can always read their ticket (IAM-06).

**Stream budget:** about 12 entries per chat over its life (offers, joined, ended, the pokes,
one join and one leave), so about 5 a second at 0.4 chats a second (250 live chats of 10
minutes). ADR 0011 section 8 plans 7.

### 11. Recovery on or off

ADR 0010 question 7 recommends switching connection state recovery off. Nothing in this ADR
depends on the answer.

| | Recovery on | Recovery off |
| --- | --- | --- |
| An offer made while the agent had no socket | the event may be replayed, possibly after the offer closed; the card comes from `GET /chat/offers` either way | nothing is replayed; the same read |
| The agent's chat rooms after a reconnect | restored by Socket.IO after ADR 0009's gate, then corrected by `joinAssignedChatRooms` (joins what is theirs, leaves chat rooms that are not) | joined fresh by `joinAssignedChatRooms` |
| A join or leave sent while the socket was down | missed, repaired at connect | the same |
| The 2-minute grace | its own constant and its own evidence (leases) | the same |
| A reconnect at 119 seconds while the tick re-queues | the database decides; a restored room of a chat that is no longer theirs is left | the room is never joined |

### 12. Which Valkey

- **No queue state is in Valkey** under either answer to ADR 0010 question 6. The queue, the
  offers and the load are rows.
- The `chat-routing` queue, the alarms and the tick are BullMQ jobs: on the **jobs** Valkey
  (BullMQ's connection). If it is lost, section 6 applies.
- Routing reads `connectedStaff` from the **realtime** Valkey (ADR 0011 section 9). If it
  cannot be read, no offer is made, an open offer can still be accepted (Postgres only), and
  nothing is re-queued (ADR 0011's guards).
- With one Valkey, both settings name it and nothing changes.

### 13. A cross-workspace subscription

- **No new client event names a room or a workspace.** Accept and decline are REST: an offer ID
  of another workspace finds no row under RLS, and another agent's offer in the same workspace
  gets the same 404.
- **An offer is announced in `t:<tenant>:agent:<agent_id>`,** built by `roomName` from the job's
  workspace and an `agent_id` read from the `chat_offer` row, whose foreign key includes
  `tenant_id`. An agent of workspace B is never a candidate for A's chat: candidates are `user`
  rows read under RLS, and `connectedStaff` comes from A's key.
- **A join by assignment** uses two room names built with the job's workspace. A job run with
  the wrong workspace for its event finds no row and fails closed (ADR 0006 section 4).
- `chat:watch` on another workspace's chat is `not_found` and audited (ADR 0009 section 6). A
  transfer to a group or agent of another workspace is 404 (CHT-07).

### 14. Where the code goes

| What | Where | Lane |
| --- | --- | --- |
| `offerNext`, the accept, decline, time-out and withdraw steps, `requeueChat`, the transfer, end and leave use cases, `runRoutingPass`, the pure ranking function, the `PresencePort` interface. **The only code that writes `chat_offer`, `chat_session.state`, `requeued_at`, `end_reason`, or the assignee of a ticket with a live chat** | `packages/services/src/chat/` | realtime-dev |
| `chat:offer`, `chat:offer_closed`, `chat:requeued`, `queue:changed` types; `reason` on `chat:ended`; `OFFER_TIMEOUT_MS`, `QUEUE_WAIT_MAX_MS`, `DEFAULT_CHAT_CAPACITY` | `packages/realtime/src/protocol/` | realtime-dev |
| `joinRooms`, `leaveRooms` in both publishers; `joinAssignedChatRooms` | `packages/realtime/src/server/rooms/`, `server/auth/` | realtime-dev |
| The routing pass job, the alarm job | `apps/worker/src/jobs/chat-routing/` | realtime-dev |
| The jobs for the new socket events | `apps/worker/src/jobs/realtime/` | as ADR 0010 section 11 |
| The offer, queue and leave operations | `packages/api-spec/`, `apps/api/src/routes/chat/` | backend-dev |

Routing is SQL under row locks, and `packages/realtime/src/server/` may not import
`packages/services` (`repo-structure.md`). So routing lives in `packages/services/src/chat/`,
as sequencing does (ADR 0010 section 11), and there is no Lua script. The tree line is changed
in this PR.

### Differences from the PRD and earlier ADRs

- PRD section 16 "Routing": no Redis sorted set, no load hash, no Lua script, no repair every
  minute. The routing worker still consumes `chat.started`.
- CHT-07 "Transfer to a group": the chat leaves the sender at once (question 3).
- CHT-04b needs a visitor operation to leave a chat, which the contract lacks.
- PRD section 15's event list gains `chat.requeued` (ADR 0010 announced it) and three internal
  events; `chat.ended` gains `reason`.
- ADR 0010 section 7 expected offers to be Valkey state sent without the outbox. They are rows,
  so that ADR's own rule sends them through the outbox. ADR 0010 now says so (fix round 1): its
  header and section 7 mark what section 10 here supersedes (chat offers and queue counts), and
  its section 10 points here for `chat.ended.reason` and `chat.requeued`.
- ADR 0010 section 8: the publishers gain `joinRooms` and `leaveRooms`. ADR 0009 section 5:
  the assigned agent's room join also runs on each re-validation tick.
- ADR 0008: `transferChatSession` gains a 503; the ticket update operation gains a 409 while a
  chat is live.

## Consequences

- An offer, an assignment and the ticket change behind it cannot disagree: one transaction.
- No routing step depends on a timer or an event arriving: the tick repeats every one of them.
- Routing works with Valkey emptied, and pauses (no new offers) while presence cannot be read.
- Every routing step locks the chat's ticket row for a few milliseconds, as a message does.
- An agent who ignores offers is asked again each round, with the alert, until they answer,
  decline, go Away, or WS-05's 15 minutes pass.
- After a transfer the visitor can wait in the queue, and after 5 minutes gets the
  leave-a-message form, if nobody accepts.
- A chat whose visitor has dropped is still offered for up to 10 minutes; the agent sees
  "visitor disconnected" (ADR 0011).
- Declines and missed offers are rows that reporting can count (RPT-01).
- **G4:** nothing here blocks the move. No state in a process; the advisory lock is
  transaction-scoped; the queue scales with Postgres.

## How it is tested (fitness checks)

> **Superseded by ADR 0015 fitness table (ARCH-05).** Kept for the record.

Socket tests are `*.realtime.test.ts` (two API processes and the worker, Testcontainers, a fake
clock) unless marked. Each row is added to the named story's acceptance criteria by the
orchestrator.

| Check | Story | Fails when |
| --- | --- | --- |
| **Cross-workspace and group, first test to write** (CHT-04a "Agents only get chats from their own workspace and groups", the two-tenant helper): Lee is online in B, Sam in A's Billing only, a chat arrives for A's Support. Neither socket gets `chat:offer` and no `chat_offer` row names them. Lee's `POST /chat/offers/{id}/accept` and `/decline` with A's offer ID are 404 and change nothing. Lee's `chat:watch` on that chat is `not_found`. After A's agent accepts and a message is sent, Lee's socket has received nothing and A's agent has (positive control) | CHT-04a | an offer, a room or a message crosses workspaces or groups |
| The `chat.agent_joined` job run with workspace B and an event of A fails and joins nothing | CHT-04a | a job can join across workspaces |
| `packages/db`: a second open offer for one chat is refused; an offer naming another workspace's user is refused; the leak test for `chat_offer` | CHT-04a | the rule lives in code only |
| Two accepts at once (two agents after a re-offer, and one offer accepted twice): one 200, one 409 `taken`; one assignee, one `chat.agent_joined` | CHT-04a | failure 1 |
| 20 chats start at once for 2 agents of capacity 3, and again for 3 agents whose rank differs from chat to chat (so passes go on to a second and third candidate in opposite orders): at no commit does an agent hold more than 3 active chats plus open offers; no deadlock (`40P01`). A source scan: `offerNext` calls the waiting `pg_advisory_xact_lock` for the first candidate only, and `pg_try_advisory_xact_lock` for the others | CHT-04a | the slot lock is missing or misplaced, or a second slot lock waits (security finding L6) |
| Time-out: at 30 seconds the offer is `timed_out` and the next is made; with the alarm job switched off, within 10 more seconds | CHT-04a | a deadline depends on one job |
| Decline: the next agent's offer exists within 1 second; the decliner is not offered this chat again; a `declined` row exists | CHT-04a | the next offer waits for a tick, a decliner is asked again, or a decline is not counted |
| **Plain connect:** an agent with an open offer connects a new socket with recovery off: the card appears. With the `chat:offer` emit switched off in the test: the card still appears after connect | CHT-04a | failure 6 |
| On accept, every tab of the agent is in the staff chat room within 2 seconds; with the join job switched off, within 60 (fake clock) | CHT-04a | room membership depends on one event |
| An offered agent with scope `assigned_to_me`: `GET /chat/offers` returns IDs and times only; `GET /tickets/{id}` is 404 before accept and 200 after | CHT-04a | failure 4 |
| The ticket update operation refuses an assignee change while the chat is live; a source scan finds writes to `chat_offer`, `chat_session.state` and `end_reason` only in `packages/services/src/chat/` | CHT-04a | a chat moves without routing |
| Valkey stopped: no offer is made, an open offer can still be accepted, nothing is re-queued | CHT-04a | routing trusts missing presence |
| 5 minutes queued: `chat.ended` with `no_agent`. A visitor leaves while offered: the offer is `withdrawn`, the reason `visitor_left_unanswered`. The CHECK constraints refuse a mismatched `state` and `end_reason`. Queue position counts only the same group | CHT-04b | an end has no reason, or `state` and `reason` disagree |
| **Lock order:** ADR 0010's 8-sender test with accept, decline, transfer, end, re-queue and the routing pass running on the same chat: no `40P01`. A source scan: every function in `services/src/chat/` that writes `chat_session` or `chat_offer` calls `lockTicket` first | CHT-07 | failure 5 |
| Transfer: nobody available is 422 and no row changed; a target of another workspace is 404; the note has `public = false` and no `chat_seq` and never reaches `/visitor`; it never reaches the `/staff` chat room either: no event a `/staff` socket in that room receives carries the note's body or its comment ID (ADR 0010's fitness check "Nothing that is not public reaches the `/staff` chat room"), and the receiving agent reads the note over REST; the visitor gets `chat:requeued` with `transfer`; the sender's sockets leave the room | CHT-07 | a refused transfer changed something, or the note or the target crosses a boundary |
| Notices are not messages: after a join, a transfer and a re-queue, `last_seq` is unchanged and no public comment was added | CHT-07 | a notice takes a number |
| Agent gone: at 90 seconds nothing; at 2 minutes `chat.requeued` with `agent_gone`, the visitor gets `chat:requeued`, the chat is first in its queue. The same result with recovery on and off | CHT-10 | the grace is wrong or coupled to recovery |

## Follow-ups this decision causes

> **Superseded by ADR 0015 follow-ups (ARCH-05).** Kept for the record.

| What | Story |
| --- | --- |
| How a chat gets its group (question 6) | CHT-02 |
| Expand migration: `chat_offer` with its policy, indexes and leak test (security review). `ChatOffer` and the operations `GET /chat/offers`, `POST /chat/offers/{id}/accept`, `POST /chat/offers/{id}/decline` (`chat.accept`). `chat.offered` and `chat.offer_closed` in `OUTBOX_EVENT_TYPES` and `WEBHOOK_EXCLUDED_EVENT_TYPES`. The `chat-routing` queue, the pass and the alarm. `joinRooms`, `leaveRooms`, `joinAssignedChatRooms`. `chat:offer`, `chat:offer_closed`, `queue:changed`. The 409 on the ticket update operation | CHT-04a |
| `chat.ended` gains `reason`; `chat_session.end_reason` with the two CHECK constraints; `ChatSession` gains `end_reason` and, on the visitor's read, `queue_position`; `POST /chat/sessions/{id}/leave` (`visitor_token`); `GET /chat/queue`; the 5-minute rule | CHT-04b |
| `chat.requeued` in `OUTBOX_EVENT_TYPES` and `WEBHOOK_EXCLUDED_EVENT_TYPES`; `chat:requeued`; `chat_session.requeued_at`; `requeueChat` and the transfer use case; the transfer note read over REST and never sent to a chat room (ADR 0010 section 10); 503 on `transferChatSession`; the lock-order test | CHT-07 |
| The chat panel lists my live chats from REST, never from room membership | CHT-09 |
| The agent-gone re-queue and the visitor-gone end, called by the tick | CHT-10 |
| A trigger or automation that sets the assignee of a ticket with a live chat is skipped and reported | RUL-03 |
| **Superseded (ADR 0015 section 8).** Deactivating an agent with active chats: re-queued by the 2-minute rule, or at once if the story wants | CHT-10 (`agent_gone`); IAM-07 builds nothing (corrected 15 Dec 2026) |
| Declines and missed offers per agent from `chat_offer`; chat wait stays `assigned_at - queued_at` (the first answer) | RPT-01 |
| PRD PR: section 16 "Routing", the section 15 event list, CHT-07 "Transfer to a group"; CLAUDE.md says `packages/realtime` holds "routing" | orchestrator |

## Revisit when

- Agents ask to hand a chat over without the visitor waiting: build option B of "Transfer".
- p95 of an accept or a chat send shows waits on the ticket row lock.
- Integrators ask for `chat.requeued`: remove it from the excluded list.
- A workspace queues more than a few hundred chats at once: the pass reads them all each time.
- Offers time out more than they are accepted: consider setting an agent Away after two missed
  offers in a row.

## Questions Mohsin checks at G0

> **Superseded by ADR 0015 questions; these are not asked (ARCH-05).** Kept for the record.

1. **The queue and the offers are in Postgres,** not in Redis with a Lua script as PRD section
   16 says, because the assignment is a Postgres change anyway and two stores would have to be
   repaired every minute. Accept, and the PRD change?
2. **Nobody gets a chat without accepting it,** including on transfer to a named agent. Accept?
3. **A transferred chat leaves the sender at once** and waits, first in line, for the receiver
   to accept. If nobody accepts it is offered to others in the group, and after 5 minutes the
   visitor gets the leave-a-message form. The alternative keeps the sender until the receiver
   accepts and costs a second accept path. Accept for the MVP?
4. **An open offer holds one of the agent's chat slots** for its 30 seconds. Accept?
5. **Everyone is asked once before anyone is asked twice;** an agent who declined is not asked
   again for that chat; an agent who did not answer is. Accept?
6. **How does a chat get its group?** The PRD does not say. Recommendation: a workspace setting
   ("chats go to this group") applied when the chat starts, and a chat with no group is offered
   to any available agent. Which do you want?
7. **An offer shows only what the agent's scope allows.** An agent limited to "assigned to me"
   is offered chats of their group but sees no preview until they accept. Accept?
8. **`chat.ended` gains `reason`:** `agent_ended`, `visitor_left`, `visitor_left_unanswered`,
   `no_agent`. Webhooks receive it. Accept the names?
9. **The new event is `chat.requeued`** with `reason` (`transfer`, `agent_gone`),
   `previous_agent_id` and `group_id`. Recommendation: not sent to webhooks in the MVP; opening
   it later is easy, withdrawing it is not. Accept?
10. **"Aisha joined the chat" and the transfer notices are not stored as messages.** After a
    page reload the widget shows who is in the chat now, not the earlier notices; the ticket's
    history shows each change of agent. Accept?
11. **A visitor needs a way to leave a chat** (CHT-04b), which the published contract lacks.
    Accept adding `POST /chat/sessions/{id}/leave`?
12. **Accept and decline are REST requests;** the socket only announces. Accept?
13. **While a chat is live, its ticket's assignee changes only by accept or transfer,** not from
    the ticket screen and not by a rule. Accept?
14. **The 5 minutes count from when the chat last entered the queue;** queue position goes by
    when the chat first started, so a transferred chat is first. Accept?
15. Is every difference from the PRD and from ADR 0008, 0009 and 0010 listed above acceptable?
