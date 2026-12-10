# ADR 0009: Sockets have one credential per namespace, join only rooms the server names, and prove their rights again before anything is replayed

- Status: Proposed. Accepted when Mohsin signs gate G0.
- Deciders: Mohsin, on the architect's recommendation. Needs security review (CLAUDE.md rule 5).
- Story: ARCH-02b (#114), run 1 of 4. Builds on ADR 0001 (Socket.IO 4.8, Redis Streams adapter,
  connection state recovery), ADR 0002 (tenancy), ADR 0005 (sessions), ADR 0007 (audit) and
  ADR 0008 sections 5 and 14 (one credential per operation, visitor credentials). The next ADRs of
  this story cover sequencing and the outbox split, presence and routing, and the unverified
  requester.
- Longer than one page on purpose: it is realtime-dev's brief for every socket story.
- Changed in fix round 1 (10 Dec 2026) after the security review of PR #186: connection state
  recovery off is the recommendation for the MVP, and section 8 says what the gate must also do
  if it stays on (finding M1).

## Context

A request is checked once and ends. A socket is checked once and then stays open for hours, so a
right that was true at connect can be gone while the socket still receives events. PRD section 16
names the rooms and says "clients cannot name rooms themselves"; it does not say how a socket is
authenticated, how a room name is built, or what happens on reconnect. Three failures to prevent:

1. A socket of one workspace receives another workspace's events.
2. A person who lost a right (signed out, deactivated, a ticket moved out of their scope, a
   visitor whose token was copied) keeps receiving events on a socket opened earlier.
3. A visitor reads or writes a chat that is not theirs, or receives what only staff may see
   (an internal note).

**A finding that shapes the decision.** With connection state recovery on, Socket.IO rejoins the
old rooms and writes the missed events to the client **before** the namespace middleware runs,
even with `skipMiddlewares: false`. The middleware can then refuse the connection, but the events
have already left. Read in the source, not run: `socket.io` 4.8.4 `lib/namespace.ts` (`_add`,
`_createSocket`) and `lib/socket.ts` (the constructor), and `@socket.io/redis-streams-adapter`
0.3.1 `lib/adapter.ts` (`restoreSession`), 10 Dec 2026. So "the auth middleware runs again on
reconnect" is not enough; section 8 adds a check before the replay.

**Forecast.** Prevents the three failures above. Cost to change later: the two namespaces and the
room name format are expensive once the agent app and the widget ship against them (every client
and every emit changes); the numbers (60 seconds, 2 minutes, 30 seconds) are cheap; recovery can
be switched off with one option, because clients must be able to replay by sequence anyway (the
next ADR). Revisit on the signals under "Revisit when".

## Options

**Keeping staff and visitors apart**

| Option | For | Against |
| --- | --- | --- |
| A. Two namespaces, `/staff` and `/visitor`, one credential each (chosen) | The ADR 0008 rule "one credential per operation", applied to sockets. Rooms belong to a namespace, so an event for staff cannot reach a visitor socket: there is no shared room to get wrong. Each namespace has its own typed event list. | An event for both sides of a chat is emitted twice (once per namespace). |
| B. One namespace; the middleware accepts a cookie or a JWT | One emit reaches both sides. | A socket that carries both (an agent testing the widget in the same browser) passes with whichever is checked first. Staff and visitors share `chat` rooms, so an internal note reaches a visitor the day one filter is forgotten. |
| C. Two Socket.IO servers on two paths | Separate at the HTTP level. | Two adapters, two sets of options and two attach points for the same result as A. |

**Where the visitor JWT travels**

| Option | For | Against |
| --- | --- | --- |
| A. In the Socket.IO `auth` payload of the connect packet (chosen) | Never in a URL or a log line. The client supplies it through a function, so every attempt sends the newest one. | The server sees it only after the WebSocket is open (cheap to refuse). |
| B. In the query string | Visible at the HTTP upgrade. | Proxies and access logs record URLs; ADR 0008 section 15 rule 12 keeps secrets and personal data out of them. |
| C. A cookie | Sent by the browser on its own. | CHT-01: the widget sets no cookie. Browsers block or partition cookies in a third-party iframe. |

**Room names and who chooses them**

| Option | For | Against |
| --- | --- | --- |
| A. The server builds every name, and every name starts with the workspace: `t:<tenant_id>:...`. Clients send a resource ID and the server decides (chosen) | A join check that is wrong can at worst join a room of the caller's own workspace: the prefix comes from the socket's context, never from the client. A cross-workspace delivery needs two separate bugs. | Names differ from PRD section 16. |
| B. The PRD names as written (`ticket:<id>`, `chat:<id>`) | Shorter. | Isolation rests only on IDs being unique and on every check being right. |
| C. Clients send room names | Least server code. | Refused by the PRD; any client can ask for any room. |

**Connection state recovery**

| Option | For | Against |
| --- | --- | --- |
| A. On, with a gate before the replay and the middleware after it (only if Mohsin keeps recovery on; section 8 is then built in full) | Keeps ADR 0001: a short drop needs no REST call. The gate uses the adapter's public `restoreSession` method, about 30 lines. | Our own code around a library seam; must be re-tested on every Socket.IO or adapter upgrade. A stored session is not tied to its namespace, and the gate can only run after the adapter has read the stream (security finding M1), so it also needs a namespace check and a restore limit. |
| B. On, with `skipMiddlewares: false` and nothing else | No code of ours. | The finding above: missed events are sent before the check. An agent deactivated during a drop still receives up to 2 minutes of events. |
| C. On, with `skipMiddlewares: true` (the library default) | Fastest reconnect. | No check at all on reconnect. Socket.IO's own documentation warns that blocked users can reconnect. |
| D. Off; clients replay by sequence only (**recommended for the MVP**: ADR 0010 question 7 and the security review, finding M1) | Nothing to gate and nothing to replay to the wrong socket. One reconnect path instead of two. Clients read by number after every connect anyway (ADR 0010 section 6), so no message depends on recovery. | Changes the stack line of ADR 0001 and the CHT-10 definition of "Replay"; every blip costs one read by number. |

**Keeping an open socket honest**

| Option | For | Against |
| --- | --- | --- |
| A. Three layers: the server disconnects the socket when a right ends (the kick), every socket is re-checked every 60 seconds, and a timer cuts it when its credential expires (chosen) | A lost kick costs at most 60 seconds. No layer depends on the client. | About 8 small queries a second at 500 sockets. |
| B. Check at connect only | Simplest. | Failure 2: a revoked session listens until its tab closes. |
| C. Check on every event the client sends | Exact for writes. | A socket that only listens is never checked. |

**A visitor JWT that expires while the socket is open**

| Option | For | Against |
| --- | --- | --- |
| A. The widget sends the next JWT over the open socket (`auth:renew`); with none in time, the server disconnects at expiry (chosen) | No reconnect every 15 minutes in the middle of a chat. | A second place that accepts a JWT; it must call the same function as the handshake. |
| B. The server disconnects at expiry and the widget reconnects | One place accepts a JWT. | Every open chat drops and replays every 15 minutes. |
| C. Check expiry only at connect | Nothing to build. | A copied JWT keeps its socket for as long as it stays connected. |

**Telling a reused visitor token from a lost answer**

| Option | For | Against |
| --- | --- | --- |
| A. The token carries a generation number; an old generation ends the chat's credentials, except the one just before the current one for 30 seconds (chosen) | Reuse of any old token is detected with one column, no table of old tokens. The 30 seconds save the chat when an answer is lost: a visitor who clicks a link while bootstrap is in flight loads the next page with the old token. | A copied token still works for 30 seconds after the real visitor's rotation. Softens security finding L1; the security review must agree. |
| B. The same with no grace period | L1 exactly as written. | Every bootstrap answer lost to a page change or a weak signal ends the chat for the real visitor. Bootstrap runs on every page view, so this is common. |
| C. A table of every old token hash | Tokens can stay random values. | A row per rotation per chat for the same result as a counter. |

**Two tabs, one localStorage**

| Option | For | Against |
| --- | --- | --- |
| A. The Web Locks API around read, call, write; tabs share the stored credentials (chosen) | In every current browser; the lock is released when a tab closes or crashes. One bootstrap serves all tabs. | Missing in browsers older than 2022; there the grace period and the "newer wins" rule below carry it. |
| B. A hand-made lock in localStorage | Works everywhere. | No atomic test-and-set in localStorage: two tabs can both believe they hold it, and a crashed tab leaves it held. |
| C. No lock | Nothing to build. | ADR 0008 section 14: one tab rotates the other out of its chat. |

## Decision

### 1. One server, two namespaces

- One Socket.IO server, attached to the Fastify HTTP server in `apps/api/src/realtime/`, path
  `/socket.io/`, on the workspace's own host, next to `/api/v1` (ADR 0008 section 2).
- `transports: ['websocket']` on the server and in both clients. No HTTP long-polling: it needs
  sticky sessions behind more than one instance (blocks G4). A network that blocks WebSocket falls
  back to REST polling every 5 seconds (PRD section 16), not to long-polling.
- Namespaces: `/staff` (agents, admins, owners; the session cookie only) and `/visitor` (the
  widget; `visitor_jwt` only). The default namespace `/` refuses every connection. No dynamic
  namespaces. Customers signed in to the portal get no socket in the MVP.
- **Connection state recovery is off for the MVP (recommended; section 8, question 2):** the
  `connectionStateRecovery` option is left out of the server options. Only if Mohsin keeps it
  on: `connectionStateRecovery: { maxDisconnectionDuration: 120_000, skipMiddlewares: false }`,
  together with everything in section 8.
- **Never emit without a room.** `io.emit(...)` and `namespace.emit(...)` reach every workspace,
  and the adapter also replays a room-less event to every recovered socket. Every emit goes
  through `emitToRoom(room, event, payload)` (section 10).
- A refused connection carries one of three codes in `connect_error` (`err.data.code`):
  `unauthorized` (missing, invalid, expired or wrong-workspace credential, a customer on `/staff`,
  a chat that is closed: always the same code, so nothing can be probed), `rate_limited`,
  `unavailable` (Postgres or Valkey is down; the client retries with backoff).

### 2. What a socket carries

`socket.data` is the socket's context. The handshake sets it and every reconnect replaces it.
Only renewal and re-validation (section 7) change `expiresAt`; no gateway handler writes to it.
It holds identity only:

| Key | Staff | Visitor |
| --- | --- | --- |
| `kind` | `'staff'` | `'visitor'` |
| `tenantId` | the workspace found from the request host | the same |
| `userId` | the signed-in user | absent |
| `authSessionId` | the `auth_session` row's ID | absent |
| `chatSessionId` | absent | the chat the JWT is bound to |
| `expiresAt` | when the session expires | the JWT's `exp` |

- **No permissions in the context.** Role, `ticket_scope` and group membership are read from the
  database inside each check, so a changed role or scope applies at the next check, not at the
  next sign-in.
- **No secrets and no personal data.** Socket.IO stores `socket.data` in Valkey for 2 minutes
  after a drop. Never the cookie, a token, a name, an email address or an IP address.
- **The visitor's user ID is not in the context.** A use case reads `ticket.requester_id` from
  the chat's ticket, so a merge by an agent (ADR 0013) applies at once.
- A handler takes the workspace, the user and the chat from `socket.data`, never from a payload.

### 3. Staff handshake (`/staff`)

In this order; any failure is `unauthorized`:

1. Find the workspace from the upgrade request's `Host` header, with the resolver the REST
   `tenant-context` plugin uses.
2. The `Origin` header must equal the workspace's own origin (scheme and host; `https`
   everywhere except local development). A missing `Origin` is refused. The cookie is sent by
   the browser on its own, so this is the cross-site check that the CSRF header is for REST.
3. Inside the tenant transaction for that workspace, read the session from the request's cookie
   with the same function the REST `session` hook calls in `apps/api/src/auth/` (ADR 0005 item
   4). A cookie from another workspace finds no row under RLS.
4. The user must have a `membership` row (owner, admin or agent). A customer's session is refused.
5. Set the context and join the rooms of section 5.

Never read from `auth`, the query string or any header: a workspace, a user ID or a role.

### 4. Visitor handshake (`/visitor`)

In this order; any failure is `unauthorized`:

1. Find the workspace from the `Host` header, as above. The cookie header is never read.
2. Read `visitor_jwt` from the `auth` payload. The widget passes `auth` as a function that reads
   the stored credentials at each attempt.
3. Verify it with the one function REST uses for `visitor_token` operations
   (`apps/api/src/auth/`): signature, a fixed algorithm, `exp`. Never a second verifier.
4. The JWT's `tenant_id` must equal the workspace from step 1 (CHT-03 "Token from another
   workspace is refused": on the socket this is the refused connection).
5. The JWT must carry `chat_session_id`. A JWT from before a chat exists is refused: the widget
   opens a socket only once it holds a chat that is `queued` or `active`, so a page view on a
   customer's website never costs a socket.
6. Inside the tenant transaction, load that `chat_session`: it exists, its state is `queued` or
   `active`, and its credentials have not ended (section 9).
7. Set the context and join the one room of section 5.

There is no `Origin` rule here: the JWT is sent by the widget's own code, not by the browser, so
another website cannot ride it.

**Claims the socket reads:** `tenant_id`, `chat_session_id`, `exp`. CHT-01 chooses the signing
key and library under these rules: one algorithm, named in the verifier, never taken from the
token; the key comes from the environment with a key ID so it can be replaced (KMS at G4).

**Lifetimes** are those of ADR 0008 question 16 (recommended, awaiting Mohsin): the visitor token
lasts 24 hours and is replaced at every bootstrap; the JWT lasts 15 minutes. If Mohsin chooses
one 24-hour JWT instead, nothing here changes shape: `expiresAt` is 24 hours away, `auth:renew`
is rarely used, and a copied JWT is good for a day instead of 15 minutes unless reuse is
detected. Sections 7 and 9 already check the chat's credentials without relying on the short life.

### 5. Rooms

Names are built only by `roomName` in `packages/realtime/src/server/rooms/room-names.ts`, from
`socket.data.tenantId` (for a join) or the transaction's workspace (for an emit). A name is a
`RoomName` (a branded string type); `parseRoomName` turns one back into its parts.

| Room | Namespace | Carries | Who may be in it | Joined |
| --- | --- | --- | --- | --- |
| `t:<tenant>:agents` | `/staff` | presence, queue counts | every staff socket of the workspace | by the server at connect |
| `t:<tenant>:agent:<user_id>` | `/staff` | personal notifications, chat offers | that user's sockets | by the server at connect |
| `t:<tenant>:session:<auth_session_id>` | `/staff` | nothing; used to disconnect one session | that session's sockets | by the server at connect |
| `t:<tenant>:ticket:<ticket_id>` | `/staff` | viewers, typing, collision | staff who may read the ticket under IAM-06 | on `ticket:watch { ticket_id }` |
| `t:<tenant>:chat:<chat_session_id>` | `/staff` | the chat as staff see it | staff who may read the chat's ticket under IAM-06 | by the server for the assigned agent (at connect and on assignment); others on `chat:watch { chat_session_id }` |
| `t:<tenant>:chat:<chat_session_id>` | `/visitor` | the chat as the visitor sees it: public messages only | sockets whose JWT is bound to that chat | by the server at connect |
| `t:<tenant>:view:<view_id>` | `/staff` | "this view changed", the view ID only | staff who may use the view (shared, or their own) | on `view:watch { view_id }` |

- **A visitor cannot ask to join anything.** `/visitor` has no watch event. Its one room comes
  from the JWT.
- **The two `chat` rooms are different rooms** (a room belongs to its namespace). Staff events
  are emitted to `/staff`, visitor events to `/visitor`, each built from its own schema; the
  `/visitor` event list has no key that can hold an internal note.
- **Join on request.** The handler validates the ID as a UUID, opens the tenant transaction for
  `socket.data.tenantId`, calls `authoriseJoin(tx, context, target)`, and only then
  `joinRoom(socket, roomName...)`. For a ticket or a chat, `authoriseJoin` loads the row and
  calls the same pure scope function REST uses (`packages/domain/src/permissions/`, IAM-06):
  never a second copy of the scope rule. `ticket:unwatch`, `chat:unwatch` and `view:unwatch`
  leave. A socket may watch at most 50 rooms.
- **A view room carries no ticket data,** because which tickets are in a view depends on each
  agent's scope. The client refetches the view through REST, which applies the scope.
- **In `/visitor`, a payload that names a chat must name the JWT's chat.** The message events of
  the next ADR carry `chat_session_id` in both namespaces. The `/visitor` gateway compares it
  with `socket.data.chatSessionId` before any use case runs; a different value is `not_found`
  and nothing about that chat is returned (CHT-05a "A visitor cannot join another chat", CHT-10
  "Replay never crosses chats or workspaces"). It is the socket form of the G0 question 17
  condition for the widget's upload and download: the chat in the path equals the chat in the JWT.

### 6. How a join is refused, across workspaces and inside one

- **Across workspaces.** An agent of workspace B sends `ticket:watch` with a ticket ID of
  workspace A. The lookup runs in B's tenant transaction, RLS shows no row, and the answer is
  `{ ok: false, error: 'not_found' }`. The server never learns the ID belongs to A, because it
  never reads across workspaces. Even if the check were wrong, the name would be
  `t:<B>:ticket:<id>`, a room nothing is ever emitted to.
- **One answer.** Another workspace's ID, an unknown ID, a deleted ticket and a ticket outside
  the agent's scope all get `not_found` (IAM-06: "Ticket not found"). A malformed ID is `invalid`.
- **Audit (CHT-05a).** A refused staff join writes one `audit_event` in the **caller's**
  workspace: action `room.join_refused`, the caller as actor, `target_type` `ticket`,
  `chat_session` or `view`, `target_id` the ID that was asked for, `details: { room_kind }`.
  At most one row per user, kind and ID in 10 minutes (a Valkey key), so a loop cannot fill an
  append-only log. Workspace A's log gets nothing: nothing of A's was touched.
- **Visitors are counted, not audited.** A refused visitor payload adds to the metric
  `realtime_refused_total{namespace, reason}` (no IDs in labels). An anonymous person must not be
  able to write rows into the audit log at will.
- More than 20 refusals on one socket in a minute disconnects it.

### 7. Staying authorised while connected

A right can end three ways; each has a bound.

| What ends | How the socket learns | Bound |
| --- | --- | --- |
| The credential's own lifetime (`expiresAt`) | a timer on the socket | at `expiresAt` |
| A right ended by someone: sign-out, a revoked session (IAM-04), a deactivated agent (IAM-07), a reset second factor, a chat's credentials ended (section 9) | **the kick**: the server disconnects every socket in one room | about a second |
| Anything the kick missed, and rights that change quietly: a ticket moved out of scope, an agent removed from a group, a view unshared | **re-validation** every 60 seconds | 60 seconds |

- **Re-validation.** Every socket has one timer. Every 60 seconds, and at `expiresAt` if that is
  sooner, it runs `revalidate(tx, context, rooms)` in one tenant transaction: (a) the principal is
  still good, with the same checks as the handshake steps that read the database (staff: the
  session row exists and has not expired, the user is active and has a membership; visitor:
  `expiresAt` has not passed, the chat is `queued` or `active` and its credentials have not
  ended); (b) each watched room still passes `authoriseJoin`. If (a) fails the socket is
  disconnected. For each room that fails (b) the socket leaves it and is told
  `room:left { kind, id }`. Re-validation never writes to the database, so it never extends a
  session. A timer is per connection and lives in the process that holds the connection;
  nothing else is kept in process memory.
- **Expiry.** A visitor socket whose `expiresAt` passes with no renewal gets `auth:expired` and
  is disconnected. For a staff socket, re-validation replaces `expiresAt` with the session row's
  expiry each time, so a session kept alive by REST activity keeps its socket and an expired one
  fails check (a).
- **Renewal (`/visitor` only).** The widget bootstraps 60 seconds before
  `visitor_jwt_expires_at` and sends `auth:renew { visitor_jwt }`. The handler runs handshake
  steps 3 to 6 on it through the same function as the handshake. The new JWT must name the same
  workspace and the same chat as `socket.data`; then `expiresAt` is replaced. Anything else
  disconnects the socket. Staff sockets have no renewal: the session cookie is not readable by
  the page, and a live session is seen by re-validation.
- **The kick** is `disconnectRoom(room)`: Socket.IO's `disconnectSockets(true)` on one room,
  which reaches every API instance through the adapter. Rooms: `t:<tenant>:session:<id>` for one
  session, `t:<tenant>:agent:<user_id>` for every socket of a user, the `/visitor` chat room for
  a chat's credentials. Routes and use cases cannot import the realtime code
  (`repo-structure.md`), so how the kick travels from the use case that ends the right to the
  socket server is part of the outbox split in the next ADR. Until that path exists, the
  60-second bound is the guarantee.
- **Always `disconnect(true)`.** A disconnect by the server is not recoverable: Socket.IO stores
  no session for it, so a kicked socket cannot come back through section 8.
- **Writes are checked by the use case as well.** A handler that changes data calls a use case
  in `packages/services/src/chat/`, which checks the capability and the record inside its own
  transaction, as for REST. The socket checks above decide who listens; they never replace it.

### 8. Connection state recovery

**Recommendation: off for the MVP.** It is ADR 0010 question 7's recommendation and the security
review's (PR #186, finding M1); Mohsin decides at G0 (question 2).

- **What "off" is.** The `connectionStateRecovery` option is not set. Socket.IO then stores no
  session when a socket drops and never calls `restoreSession` (read in `socket.io`
  `lib/socket.ts`, `_onclose`, and `lib/namespace.ts`, `_createSocket`; not run). A `pid` a
  client presents is ignored. Every reconnect is a plain connect: the full handshake of section
  3 or 4, the rooms of section 5 joined afresh, then the read by number of ADR 0010 section 6.
- **No message depends on recovery** under either answer, so nothing else in this ADR changes.
  With it off, the gate below is not built, and its CHT-10 tests are replaced by the one
  "recovery off" test under "How it is tested".
- **Why off (M1).** The adapter stores a dropped socket's session under `sio:session:<pid>`.
  Neither that key nor the stored value names the namespace, and the room name
  `t:<tenant>:chat:<id>` is the same string in `/staff` and in `/visitor`. So a visitor who
  drops their `/visitor` socket and presents its `pid` on `/staff` would be sent up to 2 minutes
  of the `/staff` events of their own chat before the `/staff` handshake refuses them. The gate
  as first written passed that session: its stored `data` is a valid visitor context and its
  room starts with the right workspace. Section 1's "no shared room to get wrong" would be
  undone through recovery. And each attempt makes the API read what every workspace emitted
  since an offset the client chose (ADR 0010 finding F3) before any check of ours can run.

**Everything below applies only if Mohsin keeps recovery on.** Then all of it is required. The
namespace check and the restore limit are the security review's conditions, not options.

What Socket.IO does on a reconnect that presents its private session ID (`pid`) and last offset,
and where we check:

| Step | Socket.IO | Our check |
| --- | --- | --- |
| 1 | The adapter's `restoreSession(pid, offset)` reads the stored session (ID, rooms, `data`) from Valkey and deletes it | **The gate.** Our wrapper around `restoreSession` opens a tenant transaction for the stored `data.tenantId` and runs `revalidate` (section 7) on the stored `data` and rooms. Every room name, apart from the socket's own ID (Socket.IO always stores it as a room), must parse and start with `t:<data.tenantId>:`. **The stored `data.kind` must be the kind of the namespace whose adapter is restoring:** `'staff'` on `/staff`, `'visitor'` on `/visitor`; a missing or other `kind` returns no session (M1). If anything fails, throws or cannot be decided, it returns no session |
| 2 | With a session: the socket gets its old ID, rooms and `data`, and the missed events are written to the client | none possible here, which is why the gate is at step 1 |
| 3 | The namespace middleware runs (`skipMiddlewares: false`) | **The handshake of section 3 or 4, in full,** on the credential presented now. Its result must name the same principal as the restored `data` (staff: workspace, user and session; visitor: workspace and chat). For `/visitor`, the restored rooms, apart from the socket's own ID, must be exactly the chat room of the JWT's chat. A mismatch refuses the connection. On success `socket.data` is replaced by the fresh context |
| 4 | `connection` fires with `socket.recovered === true` | the gateway starts the re-validation timer, as for any connection |

- **No session at step 1 is not an error.** The client connects as new, the handshake runs, the
  rooms of section 5 are joined afresh and the client replays by sequence (ADR 0010 section 6).
  The stored session is read with `GETDEL`, so a refused restore cannot be tried twice.
- **The namespace check (M1).** Each namespace has its own adapter instance, so the wrapper
  knows which namespace is restoring. A session stored by `/visitor` is never restored on
  `/staff`, and the reverse. Without this check a visitor's `pid` replays staff events.
- **Restores are rate limited per IP address (M1).** The gate cannot make a restore cheap: the
  wrapper sees the stored `data` only after the adapter's own method has deleted the session
  and read the stream. A session is stored only when a transport drops, so every restore
  attempt is a new WebSocket connection whose connect packet carries a `pid`. Those attempts
  are counted per IP address with the limiter of SEC-08; over the limit the connection is
  refused with `rate_limited` and the adapter is not called. The wrapper is not given the
  address, so CHT-10 names the hook that sees both the address and the `pid`. If the library
  offers none, the per-IP handshake limit (SEC-08) is the restore limit and its number is set
  for that. Numbers: CHT-10.
- **What the gate does and does not prove.** It proves the person the stored session belongs to
  still has every right the session holds, before one event is replayed: an agent deactivated
  during the drop, a visitor whose chat credentials ended, a ticket that left the agent's scope
  all get no replay. It cannot see the credential presented now (the adapter is not given it), so
  the events of step 2 go to whoever holds the `pid`. The `pid` is a random secret Socket.IO
  gives one connection, kept in memory only. Step 3 is what stops that socket being used with
  another chat's JWT.
- **The wrapper** replaces `restoreSession` on the adapter instance that `createAdapter` returns
  for each namespace. It is a public method of the adapter base class. No patch to the library.
- **Clients.** A client that changes identity (IAM-08: the page identifies another shopper; an
  agent signs out and another signs in) closes its socket and creates a new one. It never reuses
  a socket object, because the object remembers the `pid`.
- **If recovery fails or is off, nothing is lost.** Recovery is a shortcut; the sequence replay
  of ADR 0010 section 6 is the guarantee (PRD section 16).

### 9. Visitor credentials: rotation, reuse and tabs

"A chat's credentials" are its current visitor token and every `visitor_jwt` issued for it.

- **The token carries its generation.** The visitor token is a signed value holding `tenant_id`,
  `chat_session_id`, a generation number, a random ID and `exp` (opaque to the widget).
  `chat_session` stores the hash of the current token (`visitor_token_hash`, SEC-03) and three
  new columns: `visitor_token_generation`, `visitor_token_rotated_at` and `credentials_ended_at`.
- **Bootstrap with a token** (`POST /widget/sessions`), after the checks of ADR 0008 section 14,
  with the chat row locked:

  | The presented token | Result |
  | --- | --- |
  | Bad signature, expired, another workspace, unknown chat, issued before a chat existed, or the current generation with a hash that does not match | fresh credentials, `chat_session: null` (ADR 0008: not an error) |
  | Current generation and the hash matches | **rotate**: generation plus 1, new hash, `visitor_token_rotated_at = now()`; answer with the new token and a new JWT |
  | The generation just before the current one, within 30 seconds of `visitor_token_rotated_at` | treated as a repeat of a lost answer: **rotate** as above |
  | Any other older generation, or the previous one after 30 seconds | **reuse: end the chat's credentials** |
  | Credentials already ended | fresh credentials, `chat_session: null` |

  The status and body are the same for every row that does not resume (200, fresh credentials,
  `chat_session: null`), so a caller cannot tell a reused token from an expired one.
- **Ending a chat's credentials** is one use case in `packages/services/src/chat/`: set
  `credentials_ended_at = now()` and `visitor_token_hash = NULL`, then kick the `/visitor` chat
  room (section 7). From then on every JWT of that chat is refused: by the socket handshake, by
  `auth:renew`, by re-validation, and by every REST visitor operation that names the chat (404),
  which reads the chat row anyway. The chat itself is not ended: the real visitor and the copier
  cannot be told apart, so both lose it; the agent sees the visitor gone, and CHT-10's 10 minutes
  then close it as `visitor_left`.
- **Lock order.** Rotation and ending lock the `chat_session` row only and write no
  `ticket_event`. If a story adds one, it locks the ticket row first (ADR 0006 section 1).
- **Tabs (the widget).** All credentials are stored as one value under one localStorage key.
  Every bootstrap runs inside `navigator.locks.request('helpdesk-widget-bootstrap', ...)`:
  1. read the stored credentials **inside** the lock;
  2. for a renewal only (never for the bootstrap a page load makes): if another tab has already
     stored a JWT with more than 2 minutes left, use it and make no call;
  3. otherwise call bootstrap with the stored token;
  4. store the answer **only if** its `visitor_token_expires_at` is later than the stored one
     ("newer wins"), then release the lock.

  The answer to `POST /chat/sessions` also carries credentials; it is stored inside the same
  lock under the same rule. Each tab has its own socket and sends the stored JWT. A tab that
  sees the stored value change (the `storage` event) sends `auth:renew` with the new JWT. Where
  `navigator.locks` is missing, the widget runs steps 1 to 4 without the lock; the 30 seconds
  and "newer wins" cover the race.

### 10. Where the code goes

| What | Where | Lane |
| --- | --- | --- |
| Event names, payload schemas and acks of `ticket:watch`, `chat:watch`, `view:watch`, their `unwatch` twins, `auth:renew`, `auth:expired`, `room:left`; the `connect_error` codes; the numbers of this ADR as named constants | `packages/realtime/src/protocol/` | realtime-dev |
| `roomName`, `parseRoomName`, the `RoomName` type; `joinRoom`, `leaveRoom`, `emitToRoom`, `disconnectRoom`: the only code that calls Socket.IO's `join`, `leave`, `to`, `in`, `socketsJoin` and `disconnectSockets` | `packages/realtime/src/server/rooms/` | realtime-dev |
| `authoriseJoin(tx, context, target)`, `revalidate(tx, context, rooms)`, `samePrincipal(a, b)`, the `SocketContext` type. They take `tx` and never open a transaction | `packages/realtime/src/server/auth/` | realtime-dev |
| Attaching the server, the two handshakes, the recovery gate, the re-validation timer | `apps/api/src/realtime/` | realtime-dev |
| `staff.gateway.ts`, `visitor.gateway.ts` | `apps/api/src/realtime/gateways/` | realtime-dev |
| Reading a session from a cookie; verifying a visitor JWT. One function each, called by REST and by the handshakes | `apps/api/src/auth/` | backend-dev (security lane) |
| Bootstrap rotation, ending a chat's credentials | `packages/services/src/chat/` | realtime-dev |
| The credential store, the lock and the socket's `auth` function | `apps/widget/src/socket/` | realtime-dev |

`repo-structure.md` listed "room name builders" under `protocol/` (browser-safe). They move to
`server/`: a client never builds or sends a room name. The tree line is changed in this PR.

### Differences from PRD section 16 and ADR 0008

- Room names start with `t:<tenant_id>:`. The PRD's `tenant:<id>:agents` is `t:<id>:agents`.
- `t:<tenant>:session:<id>` is new. The `chat` room exists once per namespace.
- "The Redis adapter" is the Redis Streams adapter (ADR 0001).
- ADR 0008 section 14 says a rotated token "is refused from then on"; here the token just before
  the current one is accepted for 30 seconds (question 3).
- CHT-03 "Token from another workspace is refused ... with 403": bootstrap answers 200 with
  fresh credentials (ADR 0008 section 14); the refusal the scenario describes is the socket's.

## Consequences

- No socket story writes its own auth: a gateway gets a checked context, and joins, emits and
  disconnects only through the functions of section 10.
- An internal note cannot reach a visitor through a shared room, because there is none.
- An event for both sides of a chat costs two emits, built from two schemas.
- A visitor whose token was copied loses the chat too, and starts a new one.
- Rights that change quietly (scope, group, a shared view) can be up to 60 seconds stale on an
  open socket. Writes are never stale: the use case checks them.
- With recovery off there is no code of ours around Socket.IO's reconnect. If it stays on, the
  recovery gate is our own glue around a library seam, re-tested on every upgrade. Either way
  Renovate must not auto-merge `socket.io` or `@socket.io/redis-streams-adapter`.
- ADR 0005 listed the socket handshake under "Not proven by the spike". It is designed here and
  still not proven by code: the first socket story proves it with the tests below.
- **G4:** nothing here blocks the move. WebSocket only, so no sticky sessions; all shared state
  is in Postgres and Valkey; the load balancer must pass WebSocket upgrades and keep idle
  connections open longer than the 25-second ping.

## How it is tested (fitness checks)

Socket tests are `*.realtime.test.ts` (two API processes, Testcontainers) unless marked. Each row
is added to the named story's acceptance criteria by the orchestrator.

| Check | Story | Fails when |
| --- | --- | --- |
| Cross-workspace join: an agent of B sends `ticket:watch`, `chat:watch` and `view:watch` with A's IDs (the two-tenant helper in `packages/testing`); each is `not_found`; an event then emitted to A's room reaches A's agent (positive control) and not B's socket; one `room.join_refused` row in B's audit log and none in A's | CHT-05a | a cross-workspace subscription succeeds, leaks an event, or is not audited |
| B's session cookie on A's host; a customer's cookie on `/staff`; a cookie on `/visitor`; a JWT on `/staff`; a wrong or missing `Origin`; any connection to `/` | the first story that attaches Socket.IO (CHT-04a by the PRD's order) | any of them connects |
| A JWT of workspace A on B's host; a JWT with no chat; a JWT for an ended chat | CHT-03 | any of them connects |
| A visitor payload naming chat 8 with a JWT for chat 7 | CHT-05a | it is not `not_found`, or anything of chat 8 is returned |
| A ticket out of scope is `not_found`; after the ticket is moved out of scope the socket leaves within 60 seconds (fake clock) and gets `room:left` | CHT-05a | the IAM-06 scope is not applied to rooms |
| Room names: unit tests of `roomName` and `parseRoomName` (every name starts with `t:<tenant>:` and round-trips) | CHT-05a (unit) | a name without the workspace can be built |
| Lint rule `no-direct-room-access` (`packages/eslint-config`, devops-engineer): `.join(`, `.leave(`, `.to(`, `.in(`, `.socketsJoin(`, `.disconnectSockets(` on a Socket.IO object, and `.emit(` on the server or a namespace, are errors outside `packages/realtime/src/server/rooms/` | the first story that attaches Socket.IO | a gateway builds a room name or emits without a room |
| The `/visitor` event types accept no staff-only payload (a type test, `tsc`) | CHT-05a | an internal note type-checks as a visitor event |
| Revoked session, deactivated agent: the socket is disconnected; with the kick switched off in the test, within 60 seconds (fake clock) | the first story that attaches Socket.IO | a revoked session keeps its socket |
| JWT expiry: `auth:expired` then a disconnect at `exp`; `auth:renew` with a good JWT keeps the socket; with a JWT for another chat or workspace it is disconnected | CHT-03 | expiry is ignored, or renewal accepts another chat |
| Token rotation: the current token rotates; the previous one inside 30 seconds rotates; after 31 seconds, and any older one at any time, ends the credentials, the visitor sockets are disconnected, the JWT gets 404 on REST, and the body equals the answer to an expired token | CHT-03 | reuse is not detected, or a lost answer ends the chat |
| Two tabs (Playwright, two pages in one context) bootstrap at once: one call, or two in sequence, and the chat survives | CHT-03 | tabs rotate each other out |
| **Recovery off (the recommendation; replaces the four rows below).** The server options have no `connectionStateRecovery`. On each namespace, a client drops and reconnects presenting its `pid` and an offset: `socket.recovered === false`, no event emitted during the drop arrives, and no `sio:session:*` key exists in Valkey after the drop | the first story that attaches Socket.IO (CHT-04a by the PRD's order) | recovery is switched on without the gate, the namespace check and the restore limit |
| *Only if recovery stays on.* **Recovery, first test to write:** with the gate removed, an agent deactivated during a drop receives a missed event before the refusal (this pins the finding; if it stops being true the gate can go). With the gate: no event | CHT-10 | the library's order changed, or the gate is missing |
| *Only if recovery stays on.* **A visitor `pid` presented on `/staff` gets no replay:** a visitor drops its `/visitor` socket; events are emitted to the `/staff` room of its chat; a client presents that `pid` and offset on `/staff`: it receives no event and is refused. The same with a staff `pid` on `/visitor`. More restore attempts from one IP address than the limit: `rate_limited`, and `restoreSession` is not called | CHT-10 | a session is replayed in a namespace that did not store it (M1), or restores are unlimited |
| *Only if recovery stays on.* Recovery: chat credentials ended during the drop, and a ticket out of scope during the drop: plain connect, no replay. A recovered `/visitor` socket presenting a JWT for another chat is refused. A kicked socket is never `recovered` | CHT-10 | recovery skips a check |
| *Only if recovery stays on.* The stored session in Valkey (`sio:session:*`) after a drop holds exactly the keys of section 2 | CHT-10 | a secret or personal data is in `socket.data` |
| No socket before a chat: loading the widget without a chat opens no WebSocket; the client lists only `websocket` | CHT-01 | a page view costs a socket |

## Follow-ups this decision causes

| What | Story |
| --- | --- |
| Expand migration on `chat_session`: `visitor_token_generation integer NOT NULL DEFAULT 0`, `visitor_token_rotated_at timestamptz`, `credentials_ended_at timestamptz` (security review) | CHT-03 |
| REST: every visitor operation that names a chat answers 404 once `credentials_ended_at` is set | CHT-03 |
| Audit action `room.join_refused` in `auditActions` (`@helpdesk/api-spec/events`): `details: ['room_kind']`; area per question 5 | CHT-05a |
| Lint rule `no-direct-room-access` | devops-engineer, with the first socket story |
| Renovate: no auto-merge for `socket.io` and `@socket.io/redis-streams-adapter` | devops-engineer |
| What the agent sees when a chat's credentials end | CHT-03 |
| Handshake rate limits per IP address and per workspace (SEC-08): numbers | CHT-01 (`/visitor`), IAM-05 (`/staff`) |
| How the kick reaches the socket server | the next ADR of this story |

## Revisit when

- Recovery is off and the read after each reconnect shows in load (QA-04), or a Socket.IO
  release checks before it replays and ties a stored session to its namespace: recovery can be
  looked at again, with section 8 in full and a new security review.
- Recovery was kept on and the gate breaks on a Socket.IO or adapter upgrade twice: switch it
  off (option D).
- Re-validation shows in database load (more than about 5,000 open sockets): check per workspace
  in one query, or lengthen the interval for sockets that only listen.
- Customers in the portal need live updates: a third namespace, never a wider `/staff`.
- More than 1 in 1,000 chats end through reuse detection: look at the 30 seconds before
  suspecting theft.
- The socket endpoint moves to another origin than the agent app: the `Origin` rule and the
  cookie's scope change.

## Questions Mohsin checks at G0

1. **Two namespaces.** Staff and visitors never share a room, so an event for both sides of a
   chat is sent twice, once in each shape. Accept, over one shared room?
2. **Connection state recovery: switch it off for the MVP (recommended; changed from run 1,
   and the same decision as ADR 0010 question 7).** Recovery gives a socket that dropped for
   under 2 minutes its missed events without a REST read. Three facts speak against it.
   Socket.IO sends the missed events before it checks who is asking (read in the library's
   source, not yet run). The security review (M1) found that a visitor could use it to replay
   the staff side of their own chat, because a stored session is not tied to staff or visitor.
   And clients read by number after every connect anyway, so recovery protects no message. Off
   costs one line in ADR 0001 and changes CHT-10's "Replay" to "a database read by number". If
   you keep it on, section 8 is built in full: the gate, the namespace check, the per-IP
   restore limit and their CHT-10 tests. Which do you want?
3. **30 seconds of grace for the previous visitor token.** Without it, a bootstrap answer lost
   to a page change ends the real visitor's chat. With it, a copied token works for 30 seconds
   after the visitor's own rotation. It softens security finding L1 and changes one sentence of
   ADR 0008 section 14 and the CHT-03 scenario "The token is rotated when a chat resumes" (the
   old token is refused after 30 seconds). Accept 30, choose another number, or 0?
4. **When a token is reused, the real visitor loses the chat as well** and starts a new one; the
   agent sees the visitor gone. We cannot tell the two apart. Accept?
5. **A refused room subscription is audited in the caller's workspace only** (CHT-05a says "an
   audit event is written", not where). The other workspace sees nothing, because nothing of
   theirs was touched. Accept? And which audit area: `data` (recommended) or `sign_in`?
6. **Refusals by visitors are counted in a metric, not written to the audit log,** so an
   anonymous person cannot fill it. Accept?
7. **Up to 60 seconds stale.** An agent moved out of a ticket's scope can see typing and viewer
   signals for that ticket for up to 60 seconds; they can never write. A revoked session is cut
   in about a second by the kick, and in 60 seconds at worst. Accept 60 seconds?
8. **WebSocket only.** A network that blocks WebSocket gets REST polling every 5 seconds, not
   long-polling. Accept?
9. **No socket for portal customers in the MVP,** and none for the widget before a chat exists.
   Accept?
10. **Room names differ from PRD section 16** (`t:<tenant_id>:` in front, one extra room per
    session). Accept the differences listed above, and the one-line change to
    `repo-structure.md` (room name builders move from `protocol/` to `server/`)?
11. **Visitor token lifetime (ADR 0008 question 16)** is still open. This ADR is written to the
    recommendation (24-hour token, 15-minute JWT) and works with either answer.
