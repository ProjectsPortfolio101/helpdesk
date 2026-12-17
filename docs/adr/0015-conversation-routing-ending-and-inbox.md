# ADR 0015: A conversation waits in a queue, reaches an agent through an offer and ends for one of five reasons; every deadline is a column the tick checks, and the inbox is told by pokes that follow each agent's scope

- Status: Proposed. Accepted when Mohsin signs gate G0.
- Deciders: Mohsin, on the architect's recommendation. Needs security review (CLAUDE.md rule 5:
  schema, RLS, real-time).
- Story: ARCH-05 (#212). Builds on ADR 0006 (outbox), ADR 0009 (rooms), ADR 0010 sections 4 to 9
  (publishers, "a lifecycle event never sets state on the client"), ADR 0011 (available, the
  tick, the two graces) and ADR 0014 (the conversation record, the lock order).
- **Supersedes ADR 0012 in full.** Its routing rules are restated here for conversations, so
  nothing needs to be read there. What changed: no ticket takes part, the end reasons are five,
  two timers are new (silence, reminder), and the queue poke follows scope.
- Longer than one page on purpose: it is the brief for CHT-04a, CHT-04b, CHT-07, CHT-10 and the
  real-time side of WS-09.

## Context

ADR 0012 kept "who has the chat" on the chat's ticket (`ticket.assignee_id`, `ticket.group_id`)
and told every agent of a workspace when any queue changed. A conversation has no ticket, and
WS-09 says an update about a chat outside my scope must never reach my browser. Ten failures to
prevent:

1. Two agents get the same chat, or an agent gets more chats than their capacity.
2. A chat waits for ever because one event or one timer was lost.
3. A chat is offered to, or shown to, an agent of another workspace or outside its group.
4. Two chat flows deadlock.
5. An agent has an open offer and cannot see it.
6. A chat ends because the *agent* was silent, or because *we* were down.
7. A chat ends and nobody can say why, so reports and the rating rule cannot tell "missed" from
   "ended by the agent".
8. A poke, a count or a row about a chat reaches an agent whose scope hides it (WS-09).
9. The inbox shows a list built from events and drifts from the database.
10. The design locks out a later decision: an agent taking a waiting chat by hand, or the inbox
    order (chats grouped above tickets, or mixed by latest activity).

**Forecast.** Prevents the ten failures above. Cost to change later: "the queue and the offers
are rows in Postgres" and "an open offer holds a slot" are expensive once reports read them;
the five end reasons are expensive once webhooks ship (`conversation.ended` carries them);
"transfer puts the chat back in the queue" is expensive to turn into a hand-over that waits;
the poke rooms and every number are cheap. Revisit on the signals under "Revisit when".

## Options

**Where the queue lives** (carried from ADR 0012, unchanged in substance)

| Option | For | Against |
| --- | --- | --- |
| A. Rows in Postgres: `conversation` and `conversation_offer` (chosen) | An assignment is already a transaction. One store, so nothing drifts. Reports read the offers. | A row lock per routing step. |
| B. A sorted set and a Lua script in Valkey (PRD section 16) | Fast. | Two stores to keep in step; a lost Valkey loses the queue. |

**How a deadline fires**

| Option | For | Against |
| --- | --- | --- |
| A. Every deadline is a column or a lease; one 10-second worker tick reads and acts; a delayed job is only a wake-up call (chosen) | Losing every job costs at most 10 seconds. Testable with a fake clock. | Up to 10 seconds late. |
| B. One delayed BullMQ job per timer | Exact. | A lost or doubled job is a chat that never ends or ends twice; the silence timer restarts on every message, so jobs must be cancelled all the time. |
| C. The client ends its own chat | No server work. | A closed tab ends nothing; a visitor could keep a chat open for ever. |

**The agent's reminder (2 minutes without a reply)**

| Option | For | Against |
| --- | --- | --- |
| A. The server gives the time of the oldest unanswered visitor message; the client shows the alert (chosen) | No event, no state, nothing to lose. The designer assumed it. | A tab whose timers are throttled shows it late. |
| B. A server event at 2 minutes | Exact. | One more timer and event per unanswered message for something that changes nothing on the server. |

**How the inbox learns that a chat changed**

| Option | For | Against |
| --- | --- | --- |
| A. An empty poke to rooms that follow scope (one per group, one for "all", the agent's own), then one scoped read (chosen) | WS-09's rule holds on the wire, not only in the read. The list is never built from events. | More rooms to join and re-check. |
| B. One poke to every agent of the workspace (ADR 0012) | One room. | An agent learns that something happened in a group they may not see. WS-09 "no update about it reaches my browser" fails. |
| C. The row in the event | No read. | The row depends on the reader's scope; failure 9. |

**How open chats are read**

| Option | For | Against |
| --- | --- | --- |
| A. Every open chat in scope in one answer, capped at 500, with the counts (chosen) | One read per region. The client can sort either way (failure 10). A workspace of 25 agents at 10 chats each is 250 rows plus the queue. | A workspace above the cap sees `has_more` and counts only. |
| B. Cursor pages of 50 | Bounded. | The designer's three-part sort and the mixed order both need the whole set. |

## Decision

Rules are numbered R1, R2 and so on. Constants live in `packages/realtime/src/protocol/`. Every
`now` and `$now` below is the injected clock's value, bound as a parameter, never the database
clock (ADR 0014 section 18, T1).

### 1. The facts

| Fact | Column on `conversation` (ADR 0014 section 2) | Written by |
| --- | --- | --- |
| The queue it waits in, or last waited in | `group_id uuid` (NULL: no group) | start, transfer |
| Who has it now; after the end, who had it at the end | `agent_id uuid` | `assignConversation`, `requeueConversation` |
| Who had it before the current wait | `previous_agent_id uuid` | `requeueConversation` |
| When the current wait began | `waiting_since timestamptz` | start, `requeueConversation`; NULL once accepted or ended |
| When it was first accepted | `first_accepted_at timestamptz`, set once | `assignConversation` |
| When and why it ended, and by which agent | `ended_at`, `end_reason`, `ended_by_id` | `endConversation` |

**`conversation_offer`** (replaces `chat_offer`): `tenant_id`, `id`, `conversation_id`,
`agent_id`, `offered_at`, `expires_at`, `outcome` (`accepted`, `declined`, `timed_out`,
`withdrawn`; NULL while open), `resolved_at`. Primary key `(tenant_id, id)`; foreign keys
`(tenant_id, conversation_id)` (`ON DELETE CASCADE`) and `(tenant_id, agent_id)` to `user`;
`UNIQUE (tenant_id, conversation_id) WHERE outcome IS NULL`; index
`(tenant_id, agent_id) WHERE outcome IS NULL`. Forced RLS with the ADR 0002 policy, written as
in ADR 0014 section 2:

```sql
-- conversation_offer: one row each time a waiting chat is offered to one agent (CHT-04a).
-- Protects who was asked and what they answered. Isolation by tenant; fails closed.
CREATE POLICY conversation_offer_tenant_isolation ON conversation_offer
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
```

It holds no visitor data: IDs, times and an enum. It goes with its conversation.

- **R1.** A conversation has at most one open offer, and only while it is waiting.
- **R2.** `agent_id` is written only by `assignConversation` and `requeueConversation`, and by
  no statement once `ended_at` is set. Routing never reads or writes a ticket.

### 2. The lock order

Every use case here runs in one `withTenant` and locks, in this order (ADR 0014 R12):

1. the conversation row, `SELECT ... FOR NO KEY UPDATE`, then reads everything again;
2. `conversation_offer` rows of that conversation, only while 1 is held;
3. **last,** the agent's slot lock:
   `pg_advisory_xact_lock(hashtextextended('chat-slot:' || tenant_id || ':' || agent_id, 0))`.

- **R3.** A transaction waits for at most one slot lock, and only while it holds none: the
  first candidate's lock waits, the second and third use `pg_try_advisory_xact_lock` and are
  skipped if it returns false (ADR 0012's security finding L6, kept).
- **R4.** One conversation per transaction. `setAgentPresence` (ADR 0011) locks only its `user`
  row.

### 3. Which group a new conversation waits in

- **R5.** `startConversation` sets `group_id = tenant_settings.chat_default_group_id` (a new
  nullable column with a foreign key to `group`). NULL means no group.
- **R6.** A conversation with no group is offered to every candidate of the workspace and is in
  the "my groups" scope of every agent.

Whether the visitor may pick a department instead is question 8.

### 4. Who is offered a conversation

An agent is a **candidate** when all of these hold:

1. an active staff user with `chat.accept`;
2. **available** (ADR 0011): status `online` and connected;
3. a member of the conversation's group, or the conversation has no group;
4. a free slot: their open conversations (`agent_id` = them, `ended_at IS NULL`) plus their
   open offers is below `chat_capacity` (NULL counts as `DEFAULT_CHAT_CAPACITY = 3`; admins set
   1 to 10);
5. has not declined this conversation since `waiting_since`.

Candidates are ranked by: fewest offers for this conversation since `waiting_since`; then fewest
slots in use (least busy); then longest since they last accepted an offer, never before anyone
(longest idle); then user ID.

- **R7.** The queue's order, for who is served next and for the visitor's queue position, is
  `started_at`, then `id`. A conversation that goes back to the queue is therefore ahead of
  newer ones.

### 5. Making an offer: `offerNext`

`offerNext(tx, { conversationId, connectedStaff, now, only?, exclude? })` in
`packages/services/src/chat/`. The caller holds lock 1; the conversation is waiting and has no
open offer.

- `connectedStaff` is read from Valkey **before** the transaction opens, through the
  `PresencePort`. No use case calls Valkey inside a transaction. If presence cannot be read, no
  offer is made (fail closed) and the rest of the transaction goes ahead.
- One query ranks the candidates without locks. For the best: take the slot lock (R3), count
  their slots again, and if one is free insert the offer with
  `expires_at = now + OFFER_TIMEOUT_MS` (30,000) and enqueue `conversation.offered`. If not, the
  next; three at most. No candidate: no offer, and the next pass tries again.

### 6. Assigning: accept, decline, time-out, withdraw

`assignConversation(tx, { conversationId, agentId, offerId })` is the only code that gives a
conversation to an agent: `agent_id = agentId`, `waiting_since = NULL`,
`first_accepted_at = coalesce(first_accepted_at, $now)`, an `agent_joined` event, the outbox
row `conversation.agent_joined`.

| Step | Called by | Under lock 1 | Outbox |
| --- | --- | --- | --- |
| **Accept** | `POST /conversation_offers/{id}/accept` | the offer is open and mine: `assignConversation`; offer `accepted` | `conversation.agent_joined`, `conversation.offer_closed` |
| **Decline** | `POST /conversation_offers/{id}/decline` | offer `declined`; `offerNext` | `conversation.offer_closed`, and `conversation.offered` if someone is next |
| **Time-out** | the alarm job; the routing pass | open and `expires_at <= now`: `timed_out`; `offerNext` | the same |
| **Withdraw** | the routing pass; every end | `withdrawn`; `offerNext` if still waiting | the same |

- **R8.** In the MVP the only caller of `assignConversation` is the accept step. An offer that
  does not exist, is in another workspace or belongs to another agent: 404. A closed offer: 409
  with `reason` `taken`, `ended` or `expired`. Repeating my own accept: 200.
- **R9.** No capacity check at accept: the open offer held the slot. Open means
  `outcome IS NULL`; an accept after `expires_at` and before the time-out ran is accepted.
- **R10.** Two accepts at once queue on lock 1; the second reads a closed offer and gets 409
  `taken` ("This chat was taken", CHT-04a).
- **R11 (taking a chat by hand is not ruled out).** `offerId` is nullable in
  `assignConversation`, in the `agent_joined` event and in `conversation.agent_joined`. A later
  `POST /conversations/{id}/take` would call it with `offerId: null` after taking the caller's
  slot lock and counting their slots, and withdraw any open offer. Nothing else assumes an
  offer exists. Until Mohsin decides (question 9), `permissions.take` is always false.

### 7. The routing pass and what wakes it

`runRoutingPass(tenantId)`: read `connectedStaff`; list the workspace's waiting conversations
with their open offer in the order of R7, without locks; then for each, in its own transaction,
take lock 1, read again and apply **the first rule that matches**:

| | Condition | Step |
| --- | --- | --- |
| a | waiting for `QUEUE_WAIT_MAX_MS` (300,000) or more since `waiting_since` | end it, reason `missed` (section 9) |
| b | open offer, `expires_at <= now` | time-out |
| c | open offer whose agent no longer passes rules 1 and 2 of section 4 | withdraw |
| d | no open offer | `offerNext` |

It runs in the `chat-routing` queue (`apps/worker/src/jobs/chat-routing/`), woken by:
`conversation.started`, `conversation.ended`, `conversation.requeued` and
`user.presence_changed` (the relay hands the outbox event to the queue); `conversation.offered`
(the job adds one delayed job due at `expires_at`, `jobId = offer:<offer_id>`: the alarm); and
the tick of ADR 0011 every 10 seconds, for every workspace with a waiting conversation.

- **R12.** An alarm is only a wake-up call: every step reads the row before it acts, and the
  tick repeats what a lost alarm would have done within 10 seconds.

### 8. Back to the queue: transfer, and an agent who is gone

Both are `requeueConversation`: `previous_agent_id = agent_id`, `agent_id = NULL`,
`last_agent_message_at = NULL` (R19: the silence clock belongs to the agent who had the chat and
leaves with them), `waiting_since = $now`, a `requeued` event, the outbox row `conversation.requeued`, then
`offerNext`, in one transaction.

| | Transfer (CHT-07) | Agent gone (CHT-10) |
| --- | --- | --- |
| Called by | `POST /conversations/{id}/transfer { group_id or agent_id, note? }`, by the agent who has it, with `chat.transfer` | the tick, when the agent has not been connected for `AGENT_GONE_GRACE_MS` (120,000; ADR 0011 section 5) |
| `reason` | `transfer` | `agent_gone` |
| First | the target is read under RLS: a group or agent of another workspace is 404 ("Group not found", "Agent not found"). Presence unreadable: 503 before the transaction. `offerNext` runs with `only` (a named agent; rule 3 of section 4 is waived) or, for a group, `exclude` the sender. **No offer made: the transaction rolls back, 422, nothing changed** ("Nobody in Billing is available") | still open and still that agent's; otherwise skip |
| Also | `group_id` = the target group; the note, if any, is an internal note written by `insertConversationMessage` (ADR 0014 R17, R31): it reaches the next agent by a read, never in a socket payload | event source `system` |

- **R13.** Going Away or Offline never re-queues (WS-05, CHT-09); rule c withdraws that agent's
  open offers.
- **R14.** While a conversation waits after a transfer, nobody can send the visitor a message:
  the sender no longer has it (ADR 0014 R16).

### 9. Ending, and why

`endConversation(tx, { conversationId, reason, endedById? })`: under lock 1, withdraw an open
offer, set `ended_at = $now`, `end_reason`, `ended_by_id`, `waiting_since = NULL`, write the
`ended` event and enqueue `conversation.ended`. `agent_id` is left as it is.

| `end_reason` | The PRD's words | Caller | Condition |
| --- | --- | --- | --- |
| `agent_ended` | ended by agent | `POST /conversations/{id}/end`, by the agent who has it | open and `agent_id` = caller |
| `visitor_ended` | ended by visitor | `POST /widget/conversations/{id}/leave`, with that conversation's visitor JWT | open |
| `silence` | ended after silence | the tick | section 10 |
| `visitor_left` | visitor left | the tick | an agent has accepted it at least once (`first_accepted_at IS NOT NULL`) and the visitor has not been connected for `VISITOR_GONE_GRACE_MS` (600,000; ADR 0011) |
| `missed` | missed: nobody accepted | the routing pass, rule a | waiting for 5 minutes |

- **R15.** `end_reason` is one of those five and nothing else (a CHECK constraint).
  **Answered** is `first_accepted_at IS NOT NULL`. The API, the socket events and the webhook
  facts carry both, so a reader can tell every case apart. Seven pairs can happen:

  | `end_reason` | `answered: true` | `answered: false` |
  | --- | --- | --- |
  | `agent_ended` | yes | never: only the agent who has it can end it |
  | `visitor_ended` | yes | yes: the visitor leaves during the first wait |
  | `silence` | yes | never: it needs an agent's message |
  | `visitor_left` | yes: with an agent, or waiting again after a re-queue | **never** (below) |
  | `missed` | yes: re-queued, then 5 minutes waiting | yes |

  A conversation in its first wait ends only as `missed` or `visitor_ended`. In practice
  `missed` (5 minutes) always came before 10 minutes without a connection; the tick's
  visitor-gone rule now also requires `first_accepted_at IS NOT NULL`, so it holds even when
  the worker was down. **A tab closed during the first wait is therefore recorded as `missed`,
  not as `visitor_left`** (conflict 1 below).
- **R16.** Ending is idempotent: on a conversation that has already ended the use case changes
  nothing and returns the row (the first reason wins).
- **R17.** After `missed`, the widget shows the leave-a-message form. If the visitor submits it,
  the CHT-08 use case creates the `chat_offline` ticket and the `conversation_ticket` row with
  `origin = 'offline_message'` (ADR 0014 R23), taking the conversation from the visitor JWT,
  never from the body.
- **R18.** An end never ends the visitor's credentials: the JWT still reads the ended
  conversation, rates it and asks for a copy for `POST_END_WINDOW_MS` (900,000). It opens no
  socket (ADR 0009 section 4: the handshake needs an open conversation).

### 10. Timers

| Timer | Length | Clock | Checked by | Effect |
| --- | --- | --- | --- | --- |
| Offer time-out | `OFFER_TIMEOUT_MS` 30,000 | `conversation_offer.expires_at` | the alarm, the pass | section 6 |
| Missed | `QUEUE_WAIT_MAX_MS` 300,000 | `waiting_since` | the pass | `missed` |
| Agent reminder | `AGENT_REMINDER_MS` 120,000 | `oldest_unanswered_at` | **the agent app** | an on-screen alert; no state |
| Silence | `tenant_settings.chat_silence_limit_minutes`: `integer NOT NULL DEFAULT 5 CHECK (... BETWEEN 1 AND 60)`, changed by admins | `last_agent_message_at`: the last public message of the agent who has it now; NULL from a re-queue until the next agent writes (R19) | the tick | `silence` |
| Visitor gone | `VISITOR_GONE_GRACE_MS` 600,000 | the visitor's lease; only once an agent has accepted (R15) | the tick (ADR 0011) | `visitor_left` |
| Agent gone | `AGENT_GONE_GRACE_MS` 120,000 | the agent's lease | the tick (ADR 0011) | re-queue |
| After the end | `POST_END_WINDOW_MS` 900,000 | `ended_at` | the rating and copy use cases | refusal |
| Queue position | 15 s | | the widget reads `GET /widget/conversations/{id}` | `queue_position` |

- **R19 (silence).** The silence clock is the column `last_agent_message_at`: the time of the
  last public message written by **the agent who has the conversation now**. Exactly two
  statements write it:

  | Statement | Value |
  | --- | --- |
  | a public message from an agent (ADR 0014 section 5 step 6; only the agent who has the chat can send one, ADR 0014 R16) | the time of that write |
  | `requeueConversation` (a transfer, or an agent gone: section 8) | NULL |

  An accept does not write it, so it is NULL when the next agent takes the chat. A visitor's
  message does not write it either: it stops the clock because the rule compares the two times.
  A note, a typing signal, a read, a link and a conversion never start, stop or restart it.

  The tick ends a conversation with `silence` when **all** of these hold: it is open;
  `agent_id IS NOT NULL`; `last_agent_message_at IS NOT NULL`;
  `last_agent_message_at > coalesce(last_visitor_message_at, '-infinity')` (equal times count
  as the visitor's, so nothing ends); and
  `now >= greatest(last_agent_message_at, serving_since) + the limit`.

  So: only the visitor's silence counts (PRD CHT-07), the clock restarts with each message of
  the agent who has the chat, a visitor message stops it, and a waiting conversation never ends
  this way. **After a transfer or a re-queue the clock does not run until the new agent has
  written to the visitor,** however long ago the previous agent wrote and however long the wait
  was: the new agent's silence never ends a chat, like any agent's. An outage of ours gives a
  full new limit (`serving_since` is ADR 0011's guard 2). ADR 0011's guards 1 and 2 apply: with
  Valkey unreadable or no API process serving, the tick ends nothing.
- **R20 (reminder).** Every staff read of a conversation carries `oldest_unanswered_at` and the
  server's `now`. The agent app shows "<name> is waiting for your reply" for a conversation it
  has when `now - oldest_unanswered_at >= AGENT_REMINDER_MS`, using the server's clock offset,
  until a read shows `oldest_unanswered_at` NULL. Nothing is stored and nothing ends.
- **R21.** A changed silence limit applies to running conversations at the next tick.

### 11. Scope, and the reads the inbox needs

`conversationInScope(agent, conversation)` is one pure function in
`packages/domain/src/permissions/`, used by every REST read, every `chat:watch` and every poke
decision. Role and scope come from the database at each check (ADR 0009 section 2).

| The agent's scope (IAM-06, `user.ticket_scope`) | In scope |
| --- | --- |
| Admins, owners, and agents with "all" | every conversation of the workspace |
| "My groups" | `group_id` is one of my groups or NULL; or `agent_id` is me |
| "Assigned to me" | `agent_id` is me (question 10) |

- **R22.** A conversation outside scope answers exactly like one that does not exist: 404 on
  REST, `not_found` on a watch (as IAM-06 for tickets).
- **R23 (an offer shows the offer card and nothing else).** An open offer does not put the
  conversation in the offered agent's scope. What they need to decide comes from
  `GET /conversation_offers` alone: the visitor's name or number, the group, the wait and the
  first 120 characters of the first message. Messages, notes, events and the customer panel
  open at the accept, through `agent_id`. An agent who declines, or who is named in a transfer
  from outside the group, has read one preview and no more.

**`GET /inbox/chats`** returns, in one answer: `now`; `conversations`, every open conversation
in the caller's scope, at most `INBOX_OPEN_CHATS_MAX = 500`; `counts` (`open`, `waiting`,
`longest_waiting_since`), exact whatever the cap; and `has_more`. Each row: `id`, `number`,
`visitor_name`, `group` (`id`, `name`) or null, `waiting_since`, `agent` (`id`, `first_name`) or
null, `started_at`, `last_message` (`preview`: the first 120 characters of the last public
message; `at`), `oldest_unanswered_at`, `last_activity_at`, `unread_count` (ADR 0014 R29) and
`visitor_connected` (from the leases; null when Valkey cannot be read).

**`last_activity_at`** is the `created_at` of the conversation's newest public message: the
same value as `last_message.at`, under its own key because it is the sort key and may later
count more. A conversation always has one, because starting it writes message 1. A note, an
event (accept, transfer, link, ticket made), a read, typing and a page change do not move it.

- **R24 (both inbox orders).** The server does not order the open chats against tickets.
  *Grouped:* the client sorts the rows as the design specification's section 13 says. *Mixed by
  latest activity:* the client merges them with the ticket list by `last_activity_at` (defined above), newest first, then
  `id`, against the ticket's `updated_at`; that needs the ticket list read in `updated_at` order, so a view
  with another sort shows the grouped order. Either answer to Mohsin's question changes no
  contract.
- **`GET /conversation_offers`**: my open offers: `id`, `conversation_id`, `number`,
  `visitor_name`, `group` (`id`, `name`), `waiting_since`, `expires_at`, `first_message_preview`
  (120 characters). An agent may hold several at once, up to their free slots.
- **`GET /conversations?state=ended`**: ADR 0014 section 14; each row also has `end_reason`,
  `answered` and `agent` (who had it at the end, else `previous_agent_id`, else null).
- The tab counts are `counts.open` plus the ticket list's own count, exact up to 999 (shown as
  "999+" above). Counts come with each read; a poke carries none.
- `GET /inbox/chats` also returns `chat_installed`: true when chat is switched on and the
  workspace's allowed-domain list is not empty. It says chat is set up, not that the snippet is
  on a page: knowing that would need a database write on a page view, which ADR 0008
  section 14's cost rule forbids.

### 12. Events

**Outbox events** (closed schemas; ADR 0014 section 13 has the others):

| Event | Keys | Webhook |
| --- | --- | --- |
| `conversation.requeued` | `conversation_id`, `reason` (`transfer`, `agent_gone`), `previous_agent_id`, `group_id` | never |
| `conversation.offered` | `conversation_id`, `offer_id`, `agent_id`, `expires_at` | never |
| `conversation.offer_closed` | `conversation_id`, `offer_id`, `agent_id`, `outcome` | never |
| `conversation.ended` | the conversation facts (ADR 0014), which hold `end_reason`; plus `answered` | yes |

**Socket events.** All ride the outbox through the `realtime` queue (ADR 0010 section 8).

| Socket event | From | `/staff`: room, payload | `/visitor`: payload |
| --- | --- | --- | --- |
| `chat:offer` | `conversation.offered` | `t:<tenant>:agent:<agent_id>`: `offer_id`, `conversation_id`, `expires_at` | never |
| `chat:offer_closed` | `conversation.offer_closed` | the same room: `offer_id`, `conversation_id`, `outcome` | never |
| `chat:agent_joined` | `conversation.agent_joined` | the staff room: `conversation_id`, `agent_id`; then the agent's sockets **join** it | `conversation_id`, `agent` (`id`, `name`) |
| `chat:requeued` | `conversation.requeued` | the staff room: `conversation_id`, `reason`, `previous_agent_id`, `group_id`; then the previous agent's sockets **leave** | `conversation_id`, `reason` |
| `chat:ended` | `conversation.ended` | the staff room: `conversation_id`, `reason`, `answered`; then the room is emptied | `conversation_id`, `reason`; then the room is emptied |
| `inbox:changed` | `conversation.started`, `.agent_joined`, `.requeued`, `.ended`, `.ticket_created`, and `.changed` with `what` `details` or `link` | **the inbox rooms below**: `{}` | never |

**Inbox rooms** (`/staff`; added to ADR 0009 section 5 by its amendment):

| Room | Joined by the server for | Poked when a conversation changes |
| --- | --- | --- |
| `t:<tenant>:inbox:all` | staff whose scope is every conversation | always |
| `t:<tenant>:inbox:group:<group_id>` | agents with "my groups", one room per group they are in | its `group_id` is that group; on a transfer, the old and the new group |
| `t:<tenant>:inbox:group:none` | agents with "my groups" | its `group_id` is NULL |
| `t:<tenant>:agent:<user_id>` | that user (exists already) | they are `agent_id` or `previous_agent_id`, or an offer of theirs opened or closed |

- **R25.** `inbox:changed` carries no ID and no data. The client then reads `GET /inbox/chats`
  (and `GET /conversation_offers`) and draws only what the read returned. It reads at once on
  the first poke after a quiet second and, if more pokes arrive inside that second, once more
  when the second ends (`INBOX_READ_MIN_INTERVAL_MS = 1000`): at most two reads for any burst,
  and no poke waits longer than one second for its read.
- **R26.** Inbox rooms are joined at connect from the agent's scope and groups as read then,
  and corrected at every re-validation (60 seconds, ADR 0009 section 7). `t:<tenant>:agents`
  carries presence only; ADR 0012's `queue:changed` no longer exists.
- **R27.** A message does not poke the inbox. An agent's own chats update from `chat:message`
  in their staff rooms; a colleague's row shows its last message as of the last read.
- **Notices are not messages** (no row, no number): "Aisha joined the chat"
  (`chat:agent_joined`); "You're being connected to another agent" (`chat:requeued`,
  `transfer`); "Finding another agent" (`chat:requeued`, `agent_gone`); "You are number 3 in the
  queue" (`queue_position`); "This chat has ended. Write again to start a new one"
  (`chat:ended`); the leave-a-message form (`chat:ended`, `missed`).

**Joining and leaving the staff room.** The publishers' `joinRooms` and `leaveRooms` stand
(ADR 0012 section 10, restated): the job reads the row and joins `t:<tenant>:agent:<agent_id>`
to the staff room only if the conversation is open and that agent's now, and makes
`previous_agent_id` leave only if it is not theirs now. `joinAssignedConversationRooms(tx,
context)` runs on every staff connection and every re-validation, so a missed join is repaired
within 60 seconds. A colleague joins with `chat:watch` (ADR 0009 amendment).

### 13. What the clients do

- **An agent learns of an offer by reading.** After every connect, and on `chat:offer`,
  `chat:offer_closed` and `inbox:changed`, the agent app reads `GET /conversation_offers` and
  `GET /inbox/chats`. A card or a row is drawn only from a read; the alert sounds when a read
  returns an offer the tab has not shown.
- After every connect the agent app sends its `chat:watch` and `ticket:watch` again.
- The widget follows ADR 0010 section 6: a lifecycle event is announced, then
  `GET /widget/conversations/{id}` is read. While waiting it reads every 15 seconds for
  `queue_position` (1 plus the waiting conversations of the same group ahead of it by R7).
- Connection state recovery on or off changes nothing here (ADR 0012 section 11, restated: the
  reads above run after every connect either way).

### 14. Failure modes

| Failure | Handling |
| --- | --- |
| The alarm job, or every job in Valkey, is lost | R12: the tick does it within 10 seconds |
| Presence cannot be read | no offer is made; an open offer can still be accepted; nothing is re-queued or ended by the tick |
| Two passes rank agents in opposite orders | R3: no transaction waits for a slot lock while holding one |
| The agent's tab had no socket when the offer was made | section 13: the read at connect shows it |
| An offer event arrives late, twice or after the offer closed | nothing is drawn from it |
| The visitor leaves while an offer is open | the end withdraws it; the agent's read no longer returns it |
| The API was down for 20 minutes | R19: every silence clock starts again from `serving_since`; ADR 0011 gives visitors and agents a new grace |
| A chat is transferred, or its agent is gone, while the visitor is silent | R19: the re-queue clears the silence clock; the chat cannot end as `silence` until the next agent has written and the visitor has then been silent for the whole limit |
| An agent loses scope while an inbox room is joined | corrected within 60 seconds (R26); every read applies scope at once |
| A transfer finds nobody | rolled back, 422, the chat stays with the sender |
| More than 500 open chats in scope | `has_more: true`, counts exact; the list shows the first 500 by R7 |

### 15. Where the code goes

| What | Where | Lane |
| --- | --- | --- |
| `offerNext`, `assignConversation`, the accept, decline, time-out and withdraw steps, `requeueConversation`, `endConversation`, the transfer and leave use cases, `runRoutingPass`, the ranking function, the silence rule, the `PresencePort`. **The only code that writes `conversation_offer`, `agent_id`, `previous_agent_id`, `waiting_since`, `first_accepted_at`, `ended_at` or `end_reason`** | `packages/services/src/chat/` | realtime-dev |
| `conversationInScope` | `packages/domain/src/permissions/` | backend-dev |
| Event types and the constants of section 10 | `packages/realtime/src/protocol/` | realtime-dev |
| Inbox room names, the joins, `joinAssignedConversationRooms` | `packages/realtime/src/server/rooms/`, `server/auth/` | realtime-dev |
| The routing pass job, the alarm job, the tick's new rule | `apps/worker/src/jobs/chat-routing/` | realtime-dev |
| The offer, inbox, end, transfer and leave operations | `packages/api-spec/`, `apps/api/src/routes/conversations/`, `routes/inbox/`, `routes/widget/` | backend-dev |

### Differences from the PRD, and conflicts not settled here

- PRD section 16 "Routing": no Redis sorted set, no load hash, no Lua script (as ADR 0012).
  Proposed replacement text is in the PR description.
- **Conflict 1.** The brief and WS-09 give five end reasons. CHT-04b "Visitor leaves while
  queued" says the conversation records "visitor left before answer", which is not one of
  them. Here it can only be `visitor_ended` with `answered: false`: the visitor pressed leave while
  waiting. A tab closed while waiting is `missed` after 5 minutes (R15), because nothing ends a
  first wait on a lost connection. If "visitor left before answer" must also cover a closed
  tab, that needs a new, shorter timer for a waiting visitor's lost connection; it is not
  designed here. The PRD needs one line either way.
- **Conflict 2.** PRD section 19 counts "missed" as ended with reason "missed". A visitor who
  gives up while waiting is then not "missed". R15 lets RPT-01 count either way; the PRD must
  say which.
- **Conflict 3.** CHT-04b reads as if the conversation ends as missed only "if he leaves" a
  message. Here it ends at 5 minutes whether or not a message follows (R17).
- CHT-12 asks for a rating after "ended by visitor". Here that needs an agent to have accepted
  (ADR 0014 R24): an unanswered chat has nobody to credit.
- A re-queued conversation that then waits 5 minutes ends as `missed` with `answered: true`.
- "Assigned to me" scope is not defined for chats in the PRD (question 10).
- The design specification's "Offered" label is not a stored state: a row is "Waiting" until an
  agent accepts.

## Consequences

- An agent's slot count is one query over `conversation` and `conversation_offer`; no ticket
  query, no drift repair.
- A chat can end up to 10 seconds after its deadline. The visitor's 5 minutes is at most 5
  minutes 10 seconds.
- Each staff socket joins one to a few more rooms. Stream budget: about 16 entries per chat over
  its life (ADR 0012 planned 12), so about 7 a second at 0.4 chats a second: inside the 12 that
  ADR 0011 section 8 plans for presence and routing together.
- Cost: no new container, no new dependency, one more table than ADR 0012 had (none: it renames
  `chat_offer`), one new tick rule.
- **G4:** nothing blocks the move. Hosts must run NTP (ADR 0011): a deadline compares a time
  written with one host's clock with another host's clock. No rule reads the database clock
  (ADR 0014 T1).

## How it is tested (fitness checks)

Time is controlled as ADR 0014 section 18 says (T1, T2): a `FakeClock`, never a wait, never a
backdated column. Two API instances and the worker's jobs unless marked.

| Check | Story | Fails when |
| --- | --- | --- |
| **Cross-workspace, first to write** (`conversation-routing-leak.realtime.test.ts`, the two-tenant helper). A's agent is offered A's conversation (the positive control). B's agent, Online with free slots, is never offered it and receives no `chat:offer`, `inbox:changed` or `chat:*` event for it; accept, decline, end and transfer naming A's offer or conversation are 404 with nothing changed; `GET /inbox/chats` and `GET /conversation_offers` as B return none of A's rows; a transfer from A to B's group or agent is 404. `conversation_offer` has its row in `tenant-isolation.integration.test.ts` (SELECT, INSERT with A's `tenant_id`, UPDATE, DELETE as B) | CHT-04a | failure 3 |
| **Scope on the wire** (WS-09). Sam, "my groups", not in Escalations, connected: a chat starts, is accepted, transferred inside Escalations and ends there; Sam's socket records **no event other than `presence:state`** (ADR 0011 D4), and his `GET /inbox/chats` never lists it. Then he is added to Escalations: within one re-validation (fake clock, 60 s) a poke reaches him (R22, R25, R26) | WS-09 | failure 8 |
| `conversationInScope` unit table: every scope against group match, no group and mine. An agent with "assigned to me" who holds an open offer: `GET /conversation_offers` returns the card; `GET /conversations/{id}`, its messages, its panel and `chat:watch` are 404 or `not_found`, before the accept and after a decline; after the accept all four succeed (R22, R23) | WS-09 (unit), CHT-04a (the offer) | a scope case is wrong, or an offer opens the whole conversation |
| 20 conversations and 5 agents with capacity 3, accepts and declines in parallel: no agent ever exceeds capacity, no conversation has two agents or two open offers, no `40P01` (R1, R3) | CHT-04a | failures 1 and 4 |
| Two accepts in the same instant: one 200, one 409 `taken` (R10) | CHT-04a | failure 1 |
| Offer time-out with every BullMQ job deleted: at 30 s plus one tick the offer is `timed_out` and the next agent has one (R12) | CHT-04a | failure 2 |
| An agent with no socket at offer time connects: `GET /conversation_offers` returns the offer; a `chat:offer` replayed after it closed draws nothing (unit on the client reducer) | CHT-04a | failure 5 |
| **Silence** (fake clock, limit 5 min). Agent's message last: ends at 5 min, reason `silence`, slot freed. Visitor's message last for 30 min: no end. Agent writes twice: clock runs from the second. **After a transfer:** Aisha writes at 0:00 and the visitor stays silent; she transfers at 4:00 and Tom accepts at 4:30: `last_agent_message_at` is NULL, the tick at 5:00 ends nothing, and nothing ends at 30:00 while Tom has written nothing; Tom writes at 31:00: the chat ends at 36:00 and not at 35:59. The same after `agent_gone`, and when the same agent accepts it again. A note, a read and a typing signal by Tom do not start the clock. While it waits after the transfer: no `silence` end. API "down" 20 min (no live instance), then up: no end until 5 min after `serving_since`. Limit changed to 1: applies at the next tick. Setting 0 or 61 is refused (R19, R21) | CHT-07 | failure 6: a chat ends on an agent's silence, on the previous agent's clock, or on our outage |
| **Reminder** (unit, fake timers, client reducer): alert at 120 s from `oldest_unanswered_at` using the server offset; gone when a read returns NULL; never for a colleague's chat; the conversation is unchanged (R20) | CHT-07 | the reminder ends or changes a chat, or uses the browser's clock |
| Each of the seven pairs R15 allows, once: the row passes the CHECK, `conversation.ended` carries the pair, a second end changes nothing (R15, R16); the visitor's leave with another conversation's JWT is 404; an agent ending a colleague's chat is 403. The pair R15 rules out for the tick: a visitor who loses the connection at the start of a first wait ends as `missed` at 5 minutes, and still as `missed` when the tick first runs 20 minutes later (the worker was down) | CHT-07, CHT-04b for `missed` | failure 7 |
| Missed: 5 min waiting ends as `missed`; the offline message submitted with that JWT makes a `chat_offline` ticket linked with `origin = 'offline_message'`; submitted for workspace B's conversation: nothing linked (R17) | CHT-04b | the link crosses or is missing |
| Transfer: to a group with a candidate, the note is stored as a note and appears in no socket payload; with nobody, 422 and the row is byte-for-byte unchanged; the sender's next `chat:send` is `forbidden` (R14) | CHT-07 | a transfer loses or leaks |
| Agent gone 2 min (leases, fake clock): re-queued, reason `agent_gone`; reconnect at 90 s: nothing happens | CHT-10 | the grace is wrong |
| Deactivated agent (leases, fake clock; added 15 Dec 2026): Aisha has two open conversations and one open offer; `deactivateUser` runs and her socket is disconnected; at 120 s both conversations are re-queued with reason `agent_gone` and `previous_agent_id` Aisha, the offer is withdrawn, and she is no candidate; the agent with the same email at workspace B keeps their conversations | CHT-10 | a deactivated agent keeps a conversation or an offer, or B changes |
| `GET /inbox/chats` with 3 waiting, 2 mine, 4 colleagues': counts match, every field of section 11 is present, `unread_count` is mine; with 501 in scope: 500 rows, `has_more`, `counts.open = 501`. A contract test: no key of the answer depends on a ticket (R24) | WS-09 | the read is partial or order-bound |
| The `single-writer` lint rule (ADR 0014 E1): `conversation_offer` and the columns named in section 15 are written only under `packages/services/src/chat/`; `last_agent_message_at` only by the message write and `requeueConversation`; `assignConversation` is called only by the accept step (R2, R8, R19) | CHT-04a | a second writer appears |
| **Rooms after an accept and a transfer.** Aisha, with two tabs, accepts: both sockets are in the staff room and both receive the visitor's next `chat:message`. She transfers and Tom accepts: Tom's sockets receive the next message; Aisha's receive nothing more for that conversation, until she sends `chat:watch`, after which she reads and her `chat:send` is `forbidden`. With the join job dropped in the test, `joinAssignedConversationRooms` at the next re-validation (fake clock, 60 s) puts Tom in the room (section 12) | CHT-04a (accept), CHT-07 (transfer) | the new agent misses messages, or the previous agent keeps receiving them |
| **The read throttle** (unit, the agent client with the fake clock). 10 `inbox:changed` inside one second: 2 reads, one at once and one at the end of the second; one poke after a quiet second: 1 read at once; a poke during a read in flight causes one more read after it (R25) | WS-09 | a burst floods the API, or a poke is never read |

**Verified and inferred.** Read: ADR 0011 section 5 (the guards and `serving_since`), ADR 0012
(every rule restated). Inferred, not run: the stream estimate; that 500 rows with a lateral
read of the last message stay fast (QA-04 measures it). I could not verify the literal values
of `user.ticket_scope`: the migration has the column as free text; IAM-06 names them.

## Follow-ups this decision causes

| What | Story |
| --- | --- |
| `conversation_offer`, `chat_default_group_id`, `chat_silence_limit_minutes` in the enabler migration (ADR 0014 section 17) | the enabler story |
| Offers, accept and decline, the pass, the alarm, inbox rooms and pokes | CHT-04a |
| `missed`, the offline message link, queue position, the leave operation | CHT-04b |
| End, transfer, the silence rule, the reminder | CHT-07 |
| Agent gone | CHT-10 |
| A deactivated agent's conversations (added 15 Dec 2026): deactivation ends the sessions (ADR 0005 K9); the `/staff` socket is closed by the kick or, until the realtime enabler ships it, by re-validation within 60 seconds (ADR 0009 section 7); 2 minutes after the last connection the tick re-queues each conversation as `agent_gone`, and rule c withdraws open offers. IAM-07 writes nothing to a conversation. Re-queueing at once is not built; revisit if visitors complain about the wait after a removal | CHT-10 |
| `GET /inbox/chats`, `conversationInScope`, the tab counts | WS-09 |
| Re-validate at once when an agent's groups, role or `ticket_scope` change, so a watched room is left without waiting 60 seconds (security review of PR #219, low 7; ADR 0009 C6 stands until then) | WS-09 (a new scenario; orchestrator files it) |
| PRD lines: "visitor left before answer", what "missed" counts, "Assigned to me" for chats, CHT-04b's ending | orchestrator (PRD PR) |
| Whether reports show declines and missed offers per agent (ARCH-02b's B9, security finding L7) | RPT-01; Mohsin decides there |

## Revisit when

- A workspace regularly has more than 500 open chats in one agent's scope.
- Agents ask for skills, priorities or sticky agents: routing needs a rule table, not a rank.
- The 10 seconds of the tick shows up in a complaint: shorten the tick before adding timers.
- Mohsin allows taking a chat by hand: build R11's operation and its capacity test.

## Questions Mohsin checks at G0

**Accept together (a sensible default exists):**

1. **The queue and the offers are kept in the main database, not in the fast in-memory store.**
   It is the same decision as before the redesign. Accept?
2. **A chat is offered to one agent at a time for 30 seconds, and holds one of their slots
   while it is offered.** Accept?
3. **A transfer leaves the sender at once and waits for the next agent to accept;** if nobody
   can take it, the transfer is refused and the chat stays. Accept?
4. **A chat can end up to 10 seconds after its time limit,** because one job checks every 10
   seconds instead of one timer per chat. Accept?
5. **The 2-minute reminder is shown by the agent's screen, from a time the server gives.**
   Nothing is stored. Accept?
6. **After an outage of ours, every waiting-for-the-visitor clock starts again,** so no chat
   ends because we were down. Accept?
7. **Agents are told only about chats they may see.** An agent limited to their groups gets no
   signal at all from other groups. Accept?

**Real choices:**

8. **How a new chat gets its group.** (A) One default group the admin picks; with none picked,
   every available agent can be offered it. Costs nothing more. (B) The visitor picks a
   department on the pre-chat form: more precise, but it needs the form switched on and a
   screen to choose the departments (about one more story). **Recommended: A now, B as a later
   story.** What would change it: customers with separate sales and support teams at launch.
9. **May an agent take a waiting chat by hand?** (A) No: only by accepting an offer; the order
   stays fair and capacity is always respected. (B) Yes, when they have a free slot: faster on
   a quiet day, but agents can pick the easy chats. **Recommended: A for the MVP.** The design
   allows B later without a rewrite (one operation and its test).
10. **An agent limited to "assigned to me" sees only chats they have,** plus the offer card
    (name, queue, first line) of a chat being offered to them, not the waiting list. The other choice is to show them their groups' waiting chats too.
    **Recommended: as stated,** because it matches what that setting means for tickets.
11. **Inbox order: chats grouped above tickets, or mixed by latest activity?** Both work on
    this design. Mixed needs the ticket list in "last updated" order, so a list sorted another
    way (by priority, say) would fall back to grouped. **Recommended: grouped,** which works
    for every list.
