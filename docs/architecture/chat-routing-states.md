# Chat routing: how a conversation moves, with its timers (ARCH-05, ADR 0015, ADR 0011)

A conversation has **no status column** (ADR 0014 R3). The three boxes below are read from the
row: *waiting* is `ended_at IS NULL AND agent_id IS NULL`, *with an agent* is
`ended_at IS NULL AND agent_id IS NOT NULL`, *ended* is `ended_at IS NOT NULL` with one of five
`end_reason` values. The inbox shows "Waiting", the queue and the wait, or the agent's name
(WS-09). Every arrow is one transaction that locks the conversation row first (ADR 0014 R12),
then the agent's slot lock where an offer is made (ADR 0015 section 2). No arrow touches a
ticket. "The tick" is the 10-second `chat-tick` job (ADR 0011 section 5 and its amendment);
"the pass" is the routing pass (ADR 0015 section 7). This file replaces the ARCH-02b version,
which drew `chat_session.state` on a ticket.

## A conversation

```mermaid
stateDiagram-v2
  [*] --> Waiting: POST /widget/conversations, the visitor's first message (conversation.started)
  Waiting --> WithAgent: an agent accepts an offer (conversation.agent_joined)
  WithAgent --> Waiting: transfer, or the agent not connected for 2 min (conversation.requeued)
  WithAgent --> Ended: the agent ends it (agent_ended)
  WithAgent --> Ended: the visitor ends it (visitor_ended)
  WithAgent --> Ended: visitor silent for the limit after a message of the agent who has it now, default 5 min (silence)
  WithAgent --> Ended: visitor not connected for 10 min (visitor_left)
  Waiting --> Ended: waiting 5 min, nobody accepted (missed)
  Waiting --> Ended: the visitor ends it (visitor_ended)
  Waiting --> Ended: waiting again after a re-queue, visitor not connected for 10 min (visitor_left)
  Ended --> [*]

  note right of Waiting
    waiting_since is set, agent_id is NULL
    at most one open offer, 30 s each
    queue order: started_at (a re-queued chat is ahead)
    the widget reads its queue position every 15 s
  end note
  note right of WithAgent
    agent_id is set, first_accepted_at set once
    reminder: the agent app alerts when
    now - oldest_unanswered_at >= 2 min (no state change)
    silence clock: last_agent_message_at, only while
    the agent's message is the last one. A transfer or
    re-queue sets it to NULL, so it runs again only
    after the next agent has written
  end note
  note right of Ended
    ended_at, end_reason, agent_id kept as it was
    answered = first_accepted_at IS NOT NULL
    never opens again, a new message starts a new conversation
    for 15 min: "email me a copy", and a rating if an agent
    accepted it and it ended by agent, visitor or silence
  end note
```

## The timers

| Timer | Length | Clock (a column or a lease) | Checked by | What happens |
| --- | --- | --- | --- | --- |
| Offer time-out | 30 s (`OFFER_TIMEOUT_MS`) | `conversation_offer.expires_at` | the alarm job; the pass | the offer is `timed_out`; the next agent is offered |
| Missed | 5 min (`QUEUE_WAIT_MAX_MS`) | `waiting_since` | the pass | ends, `missed`; the widget shows the leave-a-message form |
| Agent reminder | 2 min (`AGENT_REMINDER_MS`) | `oldest_unanswered_at` | the agent app, with the server's clock offset | "<name> is waiting for your reply"; nothing is stored |
| Silence | 1 to 60 min, default 5 (`tenant_settings.chat_silence_limit_minutes`) | `greatest(last_agent_message_at, serving_since)`, only while the agent's message is the last. `last_agent_message_at` is the last public message of the agent who has the chat now: a transfer or re-queue sets it to NULL and an accept leaves it NULL (ADR 0015 R19) | the tick | ends, `silence` |
| Visitor gone | 10 min (`VISITOR_GONE_GRACE_MS`) | the visitor's lease in Valkey; only once an agent has accepted the chat, so a first wait ends as `missed` or `visitor_ended` and never this way (ADR 0015 R15) | the tick | ends, `visitor_left` |
| Agent gone | 2 min (`AGENT_GONE_GRACE_MS`) | the agent's lease | the tick | back to the queue, `agent_gone` |
| After the end | 15 min (`POST_END_WINDOW_MS`) | `ended_at` | the rating and copy use cases | later requests are refused |

- An agent's silence never ends a chat. A visitor message stops the silence clock; the next
  message of the agent who has the chat starts it again. After a transfer or a re-queue the
  clock is empty: the chat cannot end as `silence` until the new agent has written and the
  visitor has then been silent for the whole limit.
- Every tick rule waits behind ADR 0011's guards: with Valkey unreadable or no API process
  serving it does nothing, and after an outage every clock starts again from `serving_since`.
- A deadline can fire up to 10 seconds late (one tick). Tests set a fake clock and never wait or backdate a
  column (ADR 0014 section 18).
- Away or Offline moves nothing: the agent keeps their chats and gets no new offers.

## An offer (`conversation_offer.outcome`)

```mermaid
stateDiagram-v2
  [*] --> open: offerNext picks the best candidate (conversation.offered)
  open --> accepted: the agent accepts (REST)
  open --> declined: the agent declines (REST)
  open --> timed_out: 30 seconds (the alarm job, or the pass)
  open --> withdrawn: the agent stopped being available, or the conversation ended
  accepted --> [*]
  declined --> [*]
  timed_out --> [*]
  withdrawn --> [*]
```

- `open` is `outcome IS NULL`. A conversation has at most one open offer (a partial unique
  index), and only while it is waiting. An open offer holds one of the agent's slots. It shows
  that agent the offer card only; the conversation enters their scope at the accept (ADR 0015
  R23).
- Every arrow out of `open` raises `conversation.offer_closed`; every arrow except `accepted`
  then calls `offerNext` again if the conversation is still waiting.
- An agent may hold several open offers at once, up to their free slots.

## One offer, from the first message to the agent's rooms

```mermaid
sequenceDiagram
  autonumber
  participant V as Visitor widget
  participant API as API (REST and sockets)
  participant P as Postgres 18
  participant W as Worker: relay, chat-routing and realtime jobs
  participant K as Valkey (leases, the adapter stream)
  participant A as Agent app (every tab)

  V->>API: POST /widget/conversations (first message, plus name and email only if the form is on)
  API->>P: conversation (waiting), started event, message 1, outbox conversation.started. No ticket, no user row. COMMIT
  P-->>W: relay hands conversation.started to chat-routing and realtime
  W->>K: emit inbox:changed {} to the inbox rooms of the conversation's group and to inbox:all
  K-->>A: inbox:changed (only agents whose scope includes the conversation)
  A->>API: GET /inbox/chats (the row is drawn from this answer: "Waiting · Support · 0 min")
  W->>K: read connectedStaff (ADR 0011)
  W->>P: lock the conversation. offerNext: rank, slot lock, insert conversation_offer, outbox conversation.offered. COMMIT
  P-->>W: relay hands conversation.offered to realtime and to chat-routing
  W->>K: emit chat:offer to the agent's own room
  W->>W: add the alarm, due at expires_at
  K-->>A: chat:offer
  A->>API: GET /conversation_offers (the offer bar is drawn from this answer)
  A->>API: POST /conversation_offers/(id)/accept
  API->>P: lock the conversation. agent_id, first_accepted_at, offer accepted, agent_joined event, outbox conversation.agent_joined and conversation.offer_closed. COMMIT
  API-->>A: 200, the conversation
  P-->>W: relay hands both events to realtime
  W->>P: read the row: still open and this agent's?
  W->>K: emit chat:agent_joined to both conversation rooms, join the agent's sockets to the staff room, emit inbox:changed
  K-->>V: chat:agent_joined ("Aisha joined the chat")
  Note over A,K: A tab that had no socket joins the room at connect, or within 60 s (joinAssignedConversationRooms)
```
