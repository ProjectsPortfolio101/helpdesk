# ADR 0009: Sockets have one credential per namespace, join only rooms the server names, and prove their rights again before anything is replayed

- Status: Proposed. Accepted when Mohsin signs gate G0.
- **Amended by ARCH-05 (#212, 10 Dec 2026):** rooms and join rights for conversations, the
  read-only colleague and a cap on watched chats. See "Amendment" below.
- **Amended by ARCH-06 (11 Dec 2026):** the staff principal is read from `"user".role` through
  `findActivePrincipal` (no `membership` table), the `/staff` handshake and re-validation
  refuse a person held for email verification or without a confirmed second factor, and the
  `/staff` handshake rate limit moves to CHT-05a. Effective when the amendment merges. See the
  second "Amendment" below.
- Deciders: Mohsin, on the architect's recommendation. Needs security review (CLAUDE.md rule 5).
- Story: ARCH-02b (#114). Builds on ADR 0001 (Socket.IO 4.8, Redis Streams adapter,
  connection state recovery), ADR 0002 (tenancy), ADR 0005 (sessions), ADR 0007 (audit) and
  ADR 0008 sections 5 and 14 (one credential per operation, visitor credentials). Sequencing and
  the outbox split are ADR 0010 as amended by ADR 0014, presence is ADR 0011, routing is
  ADR 0015 and visitor identity is ADR 0016.
- Longer than one page on purpose: it is realtime-dev's brief for every socket story.
- Changed in fix round 1 (10 Dec 2026) after the security review of PR #186: connection state
  recovery off is the recommendation for the MVP, and section 8 says what the gate must also do
  if it stays on (finding M1); the 30-second grace is used at most once per rotation, the JWT
  carries the token generation (`gen`), and the token and the JWT each carry their own `typ`
  (sections 4 and 9, findings M2 and L2); `maxHttpBufferSize` and a cap on `/visitor` sockets
  per chat (sections 1 and 4, finding M3, decided in ADR 0010 section 9).

## Amendment (ARCH-05, #212, 10 Dec 2026): rooms and join rights for conversations

A chat is a conversation, not a ticket (ADR 0014). The namespaces, the two handshakes, the
60-second re-validation, the kick, the recovery gate and the visitor credentials of this ADR
stand. What changes: which rooms exist, who may join a conversation's room, a cap on watched
chats, and two claims.

**How to read every section below that carries no banner.** The old names are history, not a second
truth: read `chat_session` and `chat_session_id` as `conversation` and `conversation_id`,
`/chat/sessions/**` as `/widget/conversations/**` (visitor) or `/conversations/**` (staff),
`chat_offer` as `conversation_offer`, `queue:changed` as `inbox:changed`, outbox events `chat.*` as
`conversation.*`, "ADR 0012" as ADR 0015 and "ADR 0013" as ADR 0016. Where a sentence says a chat
is, has or creates a ticket, it is superseded by ADR 0014 section 1. If the two readings still
differ, ADR 0014 to 0016 and this amendment win.

**C1. Rooms (replaces the table in section 5).** Names come only from `roomName`.

| Room | Namespace | Carries | Who may be in it | Joined |
| --- | --- | --- | --- | --- |
| `t:<tenant>:agents` | `/staff` | presence only | every staff socket of the workspace | by the server at connect |
| `t:<tenant>:agent:<user_id>` | `/staff` | chat offers, `inbox:changed` for my own chats, personal notifications | that user's sockets | by the server at connect |
| `t:<tenant>:session:<auth_session_id>` | `/staff` | nothing; used to disconnect one session | that session's sockets | by the server at connect |
| `t:<tenant>:inbox:all`, `t:<tenant>:inbox:group:<group_id>`, `t:<tenant>:inbox:group:none` | `/staff` | `inbox:changed {}` only | ADR 0015 section 12: by the agent's scope and groups | by the server at connect, corrected at every re-validation |
| `t:<tenant>:conversation:<id>:staff` | `/staff` | the chat as staff see it: public messages, `chat:sync`, typing, lifecycle, visitor presence. Never a note | staff with `conversation.read` and the conversation in scope (`conversationInScope`, ADR 0015 section 11) | by the server for the agent who has it (at connect, on accept, at re-validation); a colleague on `chat:watch { conversation_id }` |
| `t:<tenant>:conversation:<id>:visitor` | `/visitor` | the chat as the visitor sees it | sockets whose JWT is bound to that conversation | by the server at connect |
| `t:<tenant>:ticket:<ticket_id>`, `t:<tenant>:view:<view_id>` | `/staff` | unchanged | unchanged | unchanged |

- **C2.** The staff and visitor rooms of one conversation have different names. `roomName`
  takes the namespace's kind and can never return one string for both (the premise of security
  finding M1 on ADR 0010 is removed; its rule, no note in any chat room, is kept: ADR 0014 R31).
- **C3. `chat:watch`.** `authoriseJoin` for a conversation loads the row in the caller's tenant
  transaction and requires: it exists (RLS), it is open, the caller has `conversation.read`,
  and `conversationInScope` is true. Any failure is `not_found`, audited as in section 6 with
  `target_type: 'conversation'`. A ticket's scope is not consulted: a conversation has no
  ticket.
- **C4. The cap.** A socket may watch at most `MAX_WATCHED_CONVERSATIONS = 20` conversations,
  inside the existing limit of 50 watched rooms. The 21st `chat:watch` is
  `{ ok: false, error: 'limit' }` and joins nothing. Rooms the server joins (the agent's own
  chats, the inbox rooms) count towards neither number. The agent app closes a tab's watch when
  the tab closes.
- **C5. The read-only colleague.** Being in the staff room gives reading and nothing else: a
  colleague's `chat:send` is refused by the use case (ADR 0014 R16), their `chat:typing` is
  dropped (R33), and they add notes over REST. A visitor's typing reaches everyone in the
  staff room.
- **C6. Re-validation (section 7).** For a visitor: the conversation is open, its credentials
  have not ended and `gen` passes. For staff, each watched conversation room is re-checked with
  C3, and the inbox rooms are worked out again from the agent's scope and groups: the socket
  leaves those it lost and joins those it gained, within 60 seconds of the change.
- **C7. `socket.data` (section 2)** holds `conversationId` instead of `chatSessionId`. The line
  "a use case reads `ticket.requester_id`" no longer applies: a visitor has no user row and
  writes as `sender = 'visitor'` of the JWT's conversation.
- **C8. The visitor handshake (section 4)** reads the claims `typ`, `tenant_id`,
  `conversation_id`, `gen`, `exp`; step 6 requires `ended_at IS NULL`. Once the browser
  has started a conversation, the JWT and the visitor token also carry `vid` and `vid_iat`
  (ADR 0016 R3, R4), which the handshake ignores; before that they carry neither.
- **C9. Credentials (section 9)** are columns of `conversation` with the same names. A visitor
  token whose signature and workspace are right, expired or not, has its `vid` and `vid_iat`
  copied unchanged into the fresh credentials while `now - vid_iat < VISITOR_REMEMBER_DAYS`,
  and dropped after that; `vid_iat` is never moved, so the identifier has a fixed life from the
  browser's first chat (ADR 0016 R4). The answer is otherwise the same as for any expired token.
  After a conversation ends, its JWT still works on the REST operations of ADR 0015 R18 for 15
  minutes and opens no socket.
- **C10. Connection state recovery (section 8)** is unchanged, and off stays the
  recommendation (ADR 0014 question 10). If it is on, a restored room list is checked with C3
  and the inbox rooms are rebuilt, never restored.

"Fake clock" in these rows is ADR 0014 section 18 (T1, T2): the re-validation function is called
with a `FakeClock`; no test waits 60 seconds.

| Check | Story | Fails when |
| --- | --- | --- |
| **Cross-workspace watch** (the two-tenant helper, `conversation-watch.realtime.test.ts`). B's agent sends `chat:watch` with A's `conversation_id`: `not_found`, one audit row in B's log, none in A's, and the socket receives nothing when A's visitor then writes. A's agent watching the same conversation receives the message (the positive control) | CHT-05a | a join crosses workspaces |
| In one workspace: an agent with "my groups" watching a conversation of another group gets `not_found`; added to the group, the watch succeeds; removed again, the socket leaves within 60 seconds (fake clock) and gets `room:left` (C3, C6) | WS-09 | scope is not applied or not re-applied |
| The 21st `chat:watch` on one socket is `limit`; after one `chat:unwatch` it succeeds; an agent with 10 chats of their own and 20 watched is not refused (C4) | WS-09 | the cap is missing or counts server joins |
| Unit: for every conversation ID, `roomName(staff)` differs from `roomName(visitor)`; `parseRoomName` round-trips both; a `/visitor` socket is in exactly one room (C2) | the first story that attaches Socket.IO | the two rooms can share a name |
| A visitor JWT for conversation 7 naming conversation 8 in any payload: `not_found`, nothing returned (section 5, kept) | CHT-05a | a visitor reaches another chat |

**Question Mohsin checks at G0 (added, accept together):** an agent can keep up to 20
colleagues' chats open to read at once; the 21st asks them to close one. The designer proposed
20. Accept?

## Amendment (ARCH-06, 11 Dec 2026): the staff principal without `membership`; who builds the `/staff` rate limit

Accepted by Mohsin on 11 Dec 2026 with the step 2 plan; effective when this amendment merges.
ADR 0005 as amended has no `membership` table and no transaction per request, and stores
"deactivated" on the person's row. This ADR's design stands; five lines are brought in step, and
each is marked where it stands.

| Where | Said | Now |
| --- | --- | --- |
| Section 3, step 3 | "Inside the tenant transaction for that workspace ... (ADR 0005 item 4)" | One short `withTenant` for that workspace, calling the same function as the REST session hook. ADR 0005 item 4 is superseded by ADR 0005 K6 |
| Section 3, step 4 | "The user must have a `membership` row (owner, admin or agent)" | `findActivePrincipal` (ADR 0005 K9) must return a person whose `"user".role` is `owner`, `admin` or `agent`, **and who is neither held for verification (`isHeldForVerification`, ADR 0005 K11) nor gated for two-factor (`two_factor_enabled` is false)**; otherwise `unauthorized` (corrected 13 Dec 2026, security review of PR #258, finding 1; ADR 0008 E4.3). A customer's session is refused, as before. A deactivated person has no principal |
| Section 7, re-validation (a) | "the user is active and has a membership" | `findActivePrincipal` still returns a staff role, **and the person is still neither held nor gated**: the same check as step 4 (corrected 17 Dec 2026: "with the injected clock" was left from the 24-hour window, and the check takes no time). If it fails the socket is disconnected |
| Section 7, the kick for "sign-out", "a revoked session" and "a deactivated agent (IAM-07)" | how the kick is raised was left to ADR 0010 section 8 | Unchanged, with one owner named for both paths (corrected 13 Dec 2026: sign-out had none): the realtime enabler before the first socket story (IAM-10, #292) adds the `access.revoked` enqueue to `revokeSessions` (`kind: 'user'`), to `signOut` (`kind: 'session'`) and to the delete that ends the session a browser presented at a new sign-in (`kind: 'session'`; ADR 0005 K8 rule 2; added 17 Dec 2026, code review of PR #326), each in the same transaction as its delete (ADR 0005 K8). Until then the 60-second bound is the guarantee |
| Follow-ups, handshake rate limits | "CHT-01 (`/visitor`), IAM-05 (`/staff`)" | CHT-01 (`/visitor`), **CHT-05a (`/staff`)**: it is realtime-lane code, and no socket exists when IAM-05 merges |

| Check | Story | Fails when |
| --- | --- | --- |
| `/staff` handshake: a deactivated agent with a live session row is refused `unauthorized`; a customer's session is refused; the same email at workspace B, active there, connects and joins only B's rooms | the first story that attaches Socket.IO | a deactivated person or a customer connects, or B is affected by A |
| `/staff` handshake, held and gated: a staff person with a live session and `two_factor_enabled` false is refused `unauthorized`; an unverified owner with a live session is refused `unauthorized`, however long ago they signed up, and connects after `verifyEmail` and a confirmed second factor (corrected 15 Dec 2026, D30); an enrolled, verified agent connects (the positive control); the same email at workspace B, enrolled there, connects and joins only B's rooms | the first story that attaches Socket.IO | a held or gated person holds a `/staff` socket, or B is affected by A |
| Re-validation, held and gated: a connected owner whose `is_verified` is set to false directly by the test helper, so that no session ends and no kick is sent, is disconnected within 60 seconds (fake clock) (corrected 15 Dec 2026, D30); a connected agent whose `two_factor_enabled` is set to false directly by the test helper, so that no session ends and no kick is sent, is disconnected within 60 seconds (fake clock) | the first story that attaches Socket.IO | a socket outlives the hold or the gate by more than 60 seconds |

The handshake and re-validation use the two rules REST uses (`isHeldForVerification` in
`packages/domain/src/auth/`, and the two-factor gate of ADR 0008 E4.2) on the principal
`findActivePrincipal` already returns; no new query. A person can become gated while connected
only by an admin's reset or by accepting an invitation on an existing account, and both end
every session (ADR 0005 K8, K10), so the kick applies; re-validation is the bound if the kick
is missed. No operation makes a verified person held again: `is_verified` is never cleared in
the MVP, so the hold is decided at the handshake (corrected 15 Dec 2026, D30). Re-validation
still applies the rule, and is the only signal, within 60 seconds, if a later story clears
`is_verified`.

Forecast: prevents the socket server keeping its own idea of who is staff, and a stolen staff
password opening the live stream before a second factor exists. Cheap to change.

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
| A. The token carries a generation number; an old generation ends the chat's credentials, except the one just before the current one for 30 seconds, once per rotation (chosen) | Reuse of any old token is detected with one column, no table of old tokens. The 30 seconds save the chat when an answer is lost: a visitor who clicks a link while bootstrap is in flight loads the next page with the old token. | A copied token still works for 30 seconds after the real visitor's rotation. Softens security finding L1. The security review (PR #186, M2) accepts it on two conditions, both in section 9: the grace is used at most once per rotation, and the JWT carries the generation. |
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
- `maxHttpBufferSize: 65_536`, not the 1 MB default: the largest packet a client may send, set
  near the 10,000-character message limit (ADR 0010 section 9).
- **Never emit without a room.** `io.emit(...)` and `namespace.emit(...)` reach every workspace,
  and the adapter also replays a room-less event to every recovered socket. Every emit goes
  through `emitToRoom(room, event, payload)` (section 10).
- A refused connection carries one of three codes in `connect_error` (`err.data.code`):
  `unauthorized` (missing, invalid, expired or wrong-workspace credential, a customer on `/staff`,
  a chat that is closed: always the same code, so nothing can be probed), `rate_limited`,
  `unavailable` (Postgres or Valkey is down; the client retries with backoff).

### 2. What a socket carries

> **Amended by ARCH-05 (see the amendment at the top of this file):** `chatSessionId` is `conversationId`, and a visitor has no user row (C7).

`socket.data` is the socket's context. The handshake sets it and every reconnect replaces it.
Only renewal and re-validation (section 7) change `expiresAt`, and only renewal changes `gen`; no
gateway handler writes to it.
It holds identity only:

| Key | Staff | Visitor |
| --- | --- | --- |
| `kind` | `'staff'` | `'visitor'` |
| `tenantId` | the workspace found from the request host | the same |
| `userId` | the signed-in user | absent |
| `authSessionId` | the `auth_session` row's ID | absent |
| `chatSessionId` | absent | the chat the JWT is bound to |
| `gen` | absent | the JWT's `gen`: the token generation it was issued with (section 9) |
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
3. **Superseded in part (ARCH-06):** one short `withTenant`; "ADR 0005 item 4" is now ADR 0005 K6. Inside the tenant transaction for that workspace, read the session from the request's cookie
   with the same function the REST `session` hook calls in `apps/api/src/auth/` (ADR 0005 item
   4). A cookie from another workspace finds no row under RLS.
4. **Superseded (ARCH-06):** `findActivePrincipal` must return a person whose `"user".role` is `owner`, `admin` or `agent` (ADR 0005 K2, K9), and who is neither held for verification nor gated for two-factor (ADR 0008 E4.3; the second amendment above). The user must have a `membership` row (owner, admin or agent). A customer's session is refused.
5. Set the context and join the rooms of section 5.

Never read from `auth`, the query string or any header: a workspace, a user ID or a role.

### 4. Visitor handshake (`/visitor`)

> **Amended by ARCH-05 (see the amendment at the top of this file):** the claim is `conversation_id`, the conversation must be open (`ended_at IS NULL`), and the credentials carry `vid` and `vid_iat` once the browser has started a conversation (C8).

In this order; any failure is `unauthorized`, except the cap of step 7:

1. Find the workspace from the `Host` header, as above. The cookie header is never read.
2. Read `visitor_jwt` from the `auth` payload. The widget passes `auth` as a function that reads
   the stored credentials at each attempt.
3. Verify it with the one function REST uses for `visitor_token` operations
   (`apps/api/src/auth/`): signature, a fixed algorithm, `exp`, and `typ` equal to
   `visitor_jwt` (section 9: a visitor token presented here is refused). Never a second
   verifier.
4. The JWT's `tenant_id` must equal the workspace from step 1 (CHT-03 "Token from another
   workspace is refused": on the socket this is the refused connection).
5. The JWT must carry `chat_session_id`. A JWT from before a chat exists is refused: the widget
   opens a socket only once it holds a chat that is `queued` or `active`, so a page view on a
   customer's website never costs a socket.
6. Inside the tenant transaction, load that `chat_session`: it exists, its state is `queued` or
   `active`, its credentials have not ended, and the JWT's `gen` passes the generation check
   (both section 9).
7. Check the cap on sockets per chat: with five `/visitor` sockets of that chat already live,
   refuse with `rate_limited` (ADR 0010 section 9 says how they are counted). Then set the
   context and join the one room of section 5.

There is no `Origin` rule here: the JWT is sent by the widget's own code, not by the browser, so
another website cannot ride it.

**Claims the socket reads:** `typ`, `tenant_id`, `chat_session_id`, `gen`, `exp`. CHT-01 chooses
the signing key and library under these rules: one algorithm, named in the verifier, never taken
from the token; the key comes from the environment with a key ID so it can be replaced (KMS at
G4); `typ` is required and checked (section 9).

**Lifetimes: the visitor token lasts 24 hours and is replaced at every bootstrap; the JWT lasts
15 minutes.** That is the recommended answer to ADR 0008 question 16 (awaiting Mohsin, question
11 here), and the security review of PR #186 (M2) asks for the same. A copied JWT is then good
for 15 minutes at most, and for less once the visitor bootstraps again (the generation check of
section 9). If Mohsin chooses one 24-hour JWT instead, nothing here changes shape: `expiresAt` is
24 hours away and `auth:renew` is rarely used. But a copied JWT then works until the visitor's
next bootstrap (their next page view), and for the whole day if there is none.

### 5. Rooms

> **Amended by ARCH-05 (see the amendment at the top of this file):** the room table is replaced by C1; a conversation's room is joined on scope over the conversation, not over a ticket (C3), with a cap of 20 watched chats (C4).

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
  ADR 0010 carry `chat_session_id` in both namespaces. The `/visitor` gateway compares it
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
  session row exists and has not expired, the user is active and has a membership (**superseded, ARCH-06:** `findActivePrincipal` still returns a staff role, and the person is neither held nor gated, ADR 0008 E4.3); visitor:
  `expiresAt` has not passed, the chat is `queued` or `active`, its credentials have not ended
  and `socket.data.gen` passes the generation check of section 9); (b) each watched room still
  passes `authoriseJoin`. If (a) fails the socket is disconnected. For each room that fails (b)
  the socket leaves it and is told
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
  workspace and the same chat as `socket.data`; then `expiresAt` and `gen` are replaced. Anything
  else disconnects the socket. Staff sockets have no renewal: the session cookie is not readable by
  the page, and a live session is seen by re-validation.
- **The kick** is `disconnectRoom(room)`: Socket.IO's `disconnectSockets(true)` on one room,
  which reaches every API instance through the adapter. Rooms: `t:<tenant>:session:<id>` for one
  session, `t:<tenant>:agent:<user_id>` for every socket of a user, the `/visitor` chat room for
  a chat's credentials. Routes and use cases cannot import the realtime code
  (`repo-structure.md`), so how the kick travels from the use case that ends the right to the
  socket server is part of the outbox split in ADR 0010 (section 8). Until that path exists, the
  60-second bound is the guarantee. **Added by ARCH-06:** the realtime enabler before the
  first socket story (IAM-10, #292) adds the `access.revoked` enqueue to `revokeSessions` (every session of a
  person: `kind: 'user'`), to `signOut` (one session: `kind: 'session'`) and to the delete that ends
  the session a browser presented at a new sign-in (`kind: 'session'`; added 17 Dec 2026), ADR 0005 K8.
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

> **Amended by ARCH-05 (see the amendment at the top of this file):** the columns live on `conversation`, and an expired token keeps its `vid` (C9).

"A chat's credentials" are its current visitor token and every `visitor_jwt` issued for it.

- **The token carries its generation.** The visitor token is a signed value holding `tenant_id`,
  `chat_session_id`, a generation number, a random ID and `exp` (opaque to the widget).
  `chat_session` stores the hash of the current token (`visitor_token_hash`, SEC-03) and four
  new columns: `visitor_token_generation`, `visitor_token_rotated_at`,
  `visitor_token_grace_used` and `credentials_ended_at`.
- **Two types that cannot be mistaken for each other (security finding L2).** The token and the
  JWT are both signed and both hold `tenant_id`, `chat_session_id` and `exp`. Each also carries
  a `typ` inside what is signed: `visitor_token` in the token, `visitor_jwt` in the JWT (the
  JOSE header's `typ` where the library signs it there, RFC 8725 section 3.11). The token
  verifier requires `visitor_token` and the JWT verifier requires `visitor_jwt`; a missing or
  other `typ` fails exactly like a bad signature. `aud`, required and checked the same way,
  takes the place of `typ` only if CHT-01's library cannot require `typ`. Separate signing keys
  may be added on top, never instead.
- **Bootstrap with a token** (`POST /widget/sessions`), after the checks of ADR 0008 section 14,
  with the chat row locked:

  | The presented token | Result |
  | --- | --- |
  | Bad signature, expired, another workspace, unknown chat, issued before a chat existed, or the current generation with a hash that does not match | fresh credentials, `chat_session: null` (ADR 0008: not an error) |
  | Current generation and the hash matches | **rotate**: generation plus 1, new hash, `visitor_token_rotated_at = now()`, `visitor_token_grace_used = false`; answer with the new token and a new JWT, both of the new generation |
  | The generation just before the current one, within 30 seconds of `visitor_token_rotated_at`, and `visitor_token_grace_used` is false | treated as a repeat of a lost answer: **rotate** as above, except that it sets `visitor_token_grace_used = true` |
  | The generation just before the current one when `visitor_token_grace_used` is true, or after 30 seconds; any older generation at any time | **reuse: end the chat's credentials** |
  | Credentials already ended | fresh credentials, `chat_session: null` |

  The status and body are the same for every row that does not resume (200, fresh credentials,
  `chat_session: null`), so a caller cannot tell a reused token from an expired one.
- **The grace is used at most once per rotation (security finding M2).** A rotation granted
  under the grace opens no new grace; the next normal rotation opens one again. Without the
  flag, a copier and the visitor holding the same token could rotate each other every few
  seconds for ever, and reuse would never be detected. With it: the visitor rotates (generation
  n+1), the copier presents n inside 30 seconds and gets n+2 (the grace, now used), and the
  visitor's next bootstrap, with n+1, ends the credentials whenever it comes. The honest case
  still works: one lost answer is repeated once. Two answers lost in a row end the chat's
  credentials and the visitor starts a new chat.
- **The JWT carries the generation (`gen`, M2).** A JWT that names a chat carries `gen`: the
  generation of the visitor token issued in the same answer (bootstrap, or
  `POST /chat/sessions`). A JWT with no chat has no `gen` and opens no socket (section 4
  step 5).
- **The generation check** is one function next to the verifier, given the chat row (which every
  caller has already read) and a `gen`:
  1. `gen = visitor_token_generation`: pass;
  2. `gen = visitor_token_generation - 1` and `now() < visitor_token_rotated_at + 30 seconds`:
     pass;
  3. anything else, a missing `gen` included: refuse.

  It runs in four places and nowhere is it copied: the socket handshake (section 4 step 6),
  `auth:renew`, every re-validation (section 7, on `socket.data.gen`) and every REST visitor
  operation that names a chat. A refused `gen` is answered exactly like an expired JWT:
  `unauthorized` at the handshake, `auth:expired` and a disconnect on an open socket, and on
  REST the status an expired JWT gets. **It never ends the chat's credentials:** only a reused
  token does that. The widget treats it as an expiry: it renews as under "Tabs" below and
  connects again.
- **What a rotation now cuts.** Every JWT of an earlier generation stops working 30 seconds
  after the rotation on REST and at a handshake, and within 90 seconds on an open socket (the
  30 seconds plus one re-validation interval). The visitor's own tabs are not cut: each sends
  `auth:renew` when it sees the new credentials ("Tabs").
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
  sees the stored value change (the `storage` event) sends `auth:renew` with the new JWT at
  once, because its old JWT's `gen` is refused 30 seconds after the rotation. A tab that misses
  the event gets `auth:expired`, is disconnected, reads the stored JWT and connects again; it
  loses nothing (ADR 0010 section 6). Where `navigator.locks` is missing, the widget runs steps
  1 to 4 without the lock; the 30 seconds and "newer wins" cover the race.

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
  the current one is accepted for 30 seconds, once per rotation (question 3).
- The token and the JWT gain `typ`, and the JWT gains `gen`. Both are inside the signed values;
  `VisitorCredentials` and every other contract shape are unchanged.
- CHT-03 "Token from another workspace is refused ... with 403": bootstrap answers 200 with
  fresh credentials (ADR 0008 section 14); the refusal the scenario describes is the socket's.

## Consequences

- No socket story writes its own auth: a gateway gets a checked context, and joins, emits and
  disconnects only through the functions of section 10.
- An internal note cannot reach a visitor through a shared room, because there is none.
- An event for both sides of a chat costs two emits, built from two schemas.
- A visitor whose token was copied loses the chat too, and starts a new one. So does a visitor
  who loses two bootstrap answers in a row.
- A rotation also ends every JWT issued before it, so a tab that misses the new credentials
  reconnects once.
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
| Revoked session, deactivated agent, sign-out (**added, ARCH-06:** a sign-out disconnects that session's sockets and leaves the person's other session connected): the socket is disconnected; with the kick switched off in the test, within 60 seconds (fake clock) | the first story that attaches Socket.IO | a revoked session keeps its socket |
| JWT expiry: `auth:expired` then a disconnect at `exp`; `auth:renew` with a good JWT keeps the socket; with a JWT for another chat or workspace it is disconnected | CHT-03 | expiry is ignored, or renewal accepts another chat |
| Token rotation: the current token rotates; the previous one inside 30 seconds rotates (a lost answer); after 31 seconds, and any older one at any time, ends the credentials, the visitor sockets are disconnected, the JWT gets 404 on REST, and the body equals the answer to an expired token | CHT-03 | reuse is not detected, or a lost answer ends the chat |
| The grace is used once: after a rotation granted under the grace, the token of the generation just before it, presented inside 30 seconds, ends the credentials; after the next normal rotation the grace works again. Ping-pong: two holders of one token bootstrap in turn every 10 seconds, and the third call ends the credentials | CHT-03 | two holders of one token can keep rotating each other and reuse is never detected (M2) |
| The JWT's `gen`: after a rotation, a JWT of the generation before it is accepted for 30 seconds, then refused at the handshake, by `auth:renew` and by a REST visitor operation, each with the answer an expired JWT gets; an open socket holding it gets `auth:expired` and is disconnected within 90 seconds (fake clock); a JWT two generations old and a JWT with no `gen` are refused at once; none of these ends the chat's credentials. A second tab that sends `auth:renew` on the `storage` event keeps its socket | CHT-01 (the claim and the check); CHT-03 (after a rotation) | a copied JWT outlives the visitor's next bootstrap, or a stale JWT ends the chat |
| `typ`, both directions: a visitor token presented as `visitor_jwt` (handshake, `auth:renew`, REST) is refused; a JWT presented to bootstrap as `visitor_token` gets fresh credentials and `chat_session: null`; a correctly signed value with no `typ` fails both verifiers | CHT-01 | one credential is accepted in place of the other (L2) |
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
| Expand migration on `chat_session`: `visitor_token_generation integer NOT NULL DEFAULT 0`, `visitor_token_rotated_at timestamptz`, `visitor_token_grace_used boolean NOT NULL DEFAULT false`, `credentials_ended_at timestamptz` (security review) | CHT-03 |
| `typ` on the token and the JWT; `gen` in every JWT that names a chat; the generation check, in the one verifier | CHT-01 |
| The G0 list: question 16's recommendation is the 15-minute JWT, and question 3's grace is once per rotation | orchestrator |
| REST: every visitor operation that names a chat answers 404 once `credentials_ended_at` is set | CHT-03 |
| Audit action `room.join_refused` in `auditActions` (`@helpdesk/api-spec/events`): `details: ['room_kind']`; area per question 5 | CHT-05a |
| Lint rule `no-direct-room-access` | devops-engineer, with the first socket story |
| Renovate: no auto-merge for `socket.io` and `@socket.io/redis-streams-adapter` | devops-engineer |
| What the agent sees when a chat's credentials end | CHT-03 |
| Handshake rate limits per IP address and per workspace (SEC-08): numbers | CHT-01 (`/visitor`), IAM-05 (`/staff`) (**superseded, ARCH-06:** CHT-05a builds the `/staff` limit) |
| How the kick reaches the socket server | ADR 0010 section 8 |

## Revisit when

- Recovery is off and the read after each reconnect shows in load (QA-04), or a Socket.IO
  release checks before it replays and ties a stored session to its namespace: recovery can be
  looked at again, with section 8 in full and a new security review.
- Recovery was kept on and the gate breaks on a Socket.IO or adapter upgrade twice: switch it
  off (option D).
- Re-validation shows in database load (more than about 5,000 open sockets): check per workspace
  in one query, or lengthen the interval for sockets that only listen.
- Customers in the portal need live updates: a third namespace, never a wider `/staff`.
- More than 1 in 1,000 chats end through reuse detection: look at the 30 seconds and the
  once-only grace before suspecting theft.
- The socket endpoint moves to another origin than the agent app: the `Origin` rule and the
  cookie's scope change.

## Questions Mohsin checks at G0

1. **Two namespaces.** Staff and visitors never share a room, so an event for both sides of a
   chat is sent twice, once in each shape. Accept, over one shared room?
2. **Connection state recovery: switch it off for the MVP (recommended; changed from the first draft of this ADR,
   and the same decision as ADR 0010 question 7).** Recovery gives a socket that dropped for
   under 2 minutes its missed events without a REST read. Three facts speak against it.
   Socket.IO sends the missed events before it checks who is asking (read in the library's
   source, not yet run). The security review (M1) found that a visitor could use it to replay
   the staff side of their own chat, because a stored session is not tied to staff or visitor.
   And clients read by number after every connect anyway, so recovery protects no message. Off
   costs one line in ADR 0001 and changes CHT-10's "Replay" to "a database read by number". If
   you keep it on, section 8 is built in full: the gate, the namespace check, the per-IP
   restore limit and their CHT-10 tests. Which do you want?
3. **30 seconds of grace for the previous visitor token, usable once per rotation.** Without a
   grace, a bootstrap answer lost to a page change ends the real visitor's chat. With it, a
   copied token works for 30 seconds after the visitor's own rotation. The security review (M2)
   accepts 30 seconds on two conditions, both now in section 9. First, the grace is used at
   most once per rotation, so two holders of one token cannot keep rotating each other for
   ever. Second, the JWT carries the token's generation, so a rotation also cuts copied JWTs:
   after 30 seconds on REST, within 90 seconds on an open socket. It still softens security
   finding L1 and changes one sentence of ADR 0008 section 14 and the CHT-03 scenario "The
   token is rotated when a chat resumes" (the old token is refused after 30 seconds, or at once
   if the grace was already used). Accept 30 with these conditions, choose another number, or 0?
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
11. **Visitor token lifetime (ADR 0008 question 16): the recommendation is the 15-minute JWT**
    with the 24-hour visitor token, and the security review (M2) asks for the same. With one
    24-hour JWT, a copied JWT works until the visitor's next page view, and for the whole day
    if there is none. The design works with either answer. Choose the 15-minute JWT?
