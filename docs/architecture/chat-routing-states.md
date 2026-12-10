# Chat routing: the states of a chat and of an offer (ARCH-02b, ADR 0011, ADR 0012)

What moves a chat between `queued`, `active` and its two ended states, and what closes an offer.
Every arrow is one transaction on one chat, with the locks in ADR 0012 section 2 (the ticket
row, then the `chat_session` row, then the agent slot lock, of which only the first one a
transaction takes may wait). "The tick" is the 10-second `chat-tick` job of ADR 0011 section 5;
"the pass" is the routing pass of ADR 0012 section 6.

## A chat (`chat_session.state`, with `end_reason`)

```mermaid
stateDiagram-v2
  [*] --> queued: POST /chat/sessions (chat.started)
  queued --> active: an agent accepts an offer (chat.agent_joined)
  active --> queued: transfer, or the agent not connected for 2 minutes (chat.requeued)
  active --> ended: the agent ends it (chat.ended, agent_ended)
  queued --> ended: 5 minutes in the queue (chat.ended, no_agent)
  active --> visitor_left: the visitor leaves or is gone 10 minutes (chat.ended, visitor_left)
  queued --> visitor_left: the same (visitor_left_unanswered if no agent ever accepted)
  ended --> [*]
  visitor_left --> [*]
```

- `queued` and `active` are the only states in which the visitor can connect (ADR 0009 section 4)
  and a message can be sent (ADR 0010 section 1).
- A chat that goes back to `queued` keeps its `queued_at`, so it is first in its queue;
  `requeued_at` restarts the 5 minutes.
- Changing status to Away or Offline moves nothing (WS-05, CHT-09).

## An offer (`chat_offer.outcome`)

```mermaid
stateDiagram-v2
  [*] --> open: offerNext picks the best candidate (chat.offered)
  open --> accepted: the agent accepts (REST)
  open --> declined: the agent declines (REST)
  open --> timed_out: 30 seconds (the alarm job, or the pass)
  open --> withdrawn: the agent stopped being available, the visitor left, or the 5-minute rule
  accepted --> [*]
  declined --> [*]
  timed_out --> [*]
  withdrawn --> [*]
```

- `open` is `outcome IS NULL`. A chat has at most one open offer (a partial unique index), and
  only while it is `queued`.
- An open offer holds one of the agent's slots. Every arrow out of `open` raises
  `chat.offer_closed`; every arrow except `accepted` then calls `offerNext` again if the chat is
  still `queued`.

## One offer, from a new chat to the agent's rooms

```mermaid
sequenceDiagram
  autonumber
  participant V as Visitor widget
  participant API as API (REST and sockets)
  participant P as Postgres 18
  participant W as Worker: relay, chat-routing and realtime jobs
  participant K as Valkey (leases, the adapter stream)
  participant A as Agent app (every tab)

  V->>API: POST /chat/sessions
  API->>P: ticket, chat_session (queued), message 1, outbox chat.started. COMMIT
  P-->>W: relay hands chat.started to chat-routing
  W->>K: read connectedStaff (ADR 0011)
  W->>P: lock ticket, chat_session. offerNext: rank, slot lock, insert chat_offer, outbox chat.offered. COMMIT
  P-->>W: relay hands chat.offered to realtime and to chat-routing
  W->>K: emit chat:offer to the agent's own room
  W->>W: add the alarm: expire-offer, due at expires_at
  K-->>A: chat:offer
  A->>API: GET /chat/offers (the card is drawn from this answer)
  A->>API: POST /chat/offers/(id)/accept
  API->>P: lock ticket, chat_session. assignee, state active, offer accepted, ticket_event, outbox chat.agent_joined and chat.offer_closed. COMMIT
  API-->>A: 200, the chat
  P-->>W: relay hands both events to realtime
  W->>P: read the row: still active and this agent's?
  W->>K: emit chat:agent_joined to both chat rooms, join the agent's sockets to the staff chat room, emit queue:changed
  K-->>V: chat:agent_joined ("Aisha joined the chat")
  Note over A,K: A tab that had no socket then joins the room at connect, or within 60 s (joinAssignedChatRooms)
```
