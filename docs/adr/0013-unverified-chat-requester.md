# ADR 0013: A chat visitor without a verified identity is a new `user` row that can never hold `email`; what they typed is kept apart, and an agent's merge moves the ticket's requester and nothing else

- Status: **Superseded by ADR 0016** (ARCH-05, #212, 10 Dec 2026). A chat visitor is no longer a
  `user` row: there is no unverified requester and no merge. None of the columns below was
  built. Do not build from this file; it is kept for the record and nothing is deleted.
- Deciders: Mohsin, on the architect's recommendation. Needs security review (CLAUDE.md rule 5).
- Story: ARCH-02b (#114), run 4 of 4, the last ADR of the story. Builds on ADR 0002 (`user`,
  `UNIQUE (tenant_id, email)`), ADR 0006 (event log, lock order, erasure), ADR 0008 section 14
  (option B: a chat links to a customer only on a verified identity), ADR 0009 (visitor
  credentials, rooms), ADR 0010 (who a visitor writes as, retries), ADR 0011 (leases) and
  ADR 0012 (routing).
- Longer than one page on purpose: it is the brief for CHT-02, for the merge, and for what
  PRV-02a must do with these rows.
- Changed in fix round 1 (10 Dec 2026) after the security review of PR #186: a merge is refused
  while the chat is `queued` or `active`, and the merge dialog says what counts as confirmation
  (section 4, questions 5 and 8, finding M4); a wrong merge is corrected by merging again, the
  ticket and `merged_into_id` move together, and `ticket.unverified_requester_id` is new
  (sections 1, 3, 4 and 5, question 6, finding M5); mail to an `unverified_email` is capped and
  the transcript goes out once per chat (section 3, finding M6).

## Context

Mohsin decided at G0 (10 Dec 2026) that an email address typed into the pre-chat form is a
claim, never proof (ADR 0008 section 14; PRD CHT-02 after PR #174). CHT-02 also makes the address
optional: the workspace setting "Require email" is off by default. Two facts of the schema make
"just store it" impossible: `user` has `UNIQUE (tenant_id, email)`, and `ticket.requester_id` is
NOT NULL, so every chat needs a `user` row. Six failures to prevent:

1. **Takeover.** A stranger types a customer's address and the chat, its history or its email
   becomes that customer's.
2. **An oracle.** The answer, its timing or what the widget shows tells a stranger whether an
   address belongs to a customer.
3. **Squatting.** A row made from a typed address holds that address, so the real person's
   later email, portal sign-up (WEB-05 "Existing customer record is reused") or signed identity
   (IAM-08) attaches to the stranger's row.
4. **Privilege from a typed domain.** Typing `x@acme.com` puts the visitor in Acme's
   organisation, with its tier, its SLA and whatever a rule gives "verified" requesters.
5. **A merge in the middle of a chat.** The visitor's word becomes an identity while they are
   still talking: the agent's screen stops saying "Unverified" and shows the customer's name,
   organisation and tickets (security finding M4). Or the chat, its lease, its rooms or a retry
   stop matching. Or a merge changes the real customer's record.
6. **Erasure that misses data:** the typed address on another row, or the rows merged into a
   customer.

**Forecast.** Prevents the six failures above. Cost to change later: "an unverified row never
holds `email`" is a one-way door once real people chat (G4), because rows that once matched by a
typed address cannot be told apart afterwards; the column names are expensive once three stories
read them; "a merge rewrites no history" is expensive to reverse; who may merge, when a merge
may run, how a wrong merge is corrected and the erasure rules are cheap. Revisit on the signals
under "Revisit when".

**Words used here.** A *verified identity* is a portal session or the signed identity of IAM-08
(CHT-02). An *unverified requester* is the `user` row made from a pre-chat form sent without
one. An *established customer* is any other `user` row with `role = 'end_user'`. `is_verified`
is an older column with another meaning ("this person proved the address in `email`", WEB-05,
and the rule condition "requester is verified"); it is always false on an unverified requester.

## Options

**Where the unverified requester is stored**

| Option | For | Against |
| --- | --- | --- |
| A. Match the typed address to the existing customer | No new row. | Failure 1. Rejected by Mohsin at G0 (ADR 0008 section 14, option A). |
| B. A new `user` row for every such chat; `email` stays NULL for ever; the typed address goes in its own column, which nothing matches on (chosen) | `ticket.requester_id` stays NOT NULL and ADR 0006's "a chat visitor always has a user row" holds. The start path has no case for "address already known", so failures 2 and 3 cannot happen. One CHECK constraint carries the rule. | A person who chats three times is three rows until an agent merges them. Every reader of `user` must know the column exists. |
| C. A new `user` row; the typed address goes in `email` when it is free and elsewhere when it is taken | Email matching works for new people. | Two cases, chosen by whether a customer exists: failure 2 (a unique-index conflict is measurable) and failure 3 (the first stranger to type a free address owns it). |
| D. Make the unique index partial (established rows only) and store the typed address in `email` | No new column. | Every reader of `email` (inbound email, WEB-05, IAM-08, sign-in, organisation domains) must add "and established". One forgotten filter is option A. Changes the constraint ADR 0002 and ADR 0005 rest on. |
| E. No `user` row: `ticket.requester_id` nullable, the name and address on `chat_session` | Nothing in `user`. | Breaks ADR 0006 (`end_user` needs an actor), `comment.author_id`, ADR 0010 step 3, and every screen that shows a requester. |

**How "the same response, the same time" is met (CHT-02's rule)**

| Option | For | Against |
| --- | --- | --- |
| A. The unverified path never reads `user` at all, so there is nothing to differ (chosen) | Proven by comparing the statements sent, which is exact and never flaky. | Needs option B above. |
| B. Look the address up, then pad the answer to a fixed time | Works with any storage. | A padded timer is tuned by hand, drifts with load and is tested with a stopwatch. |

**What an agent's merge does**

| Option | For | Against |
| --- | --- | --- |
| A. Move the ticket's requester to the customer; keep the unverified row, pointing at the customer; rewrite no history (chosen) | One ticket row changes. ADR 0006's append-only log is untouched. ADR 0010 already tells a visitor's messages by their history source, not by author. The chat's row, credentials and rooms are not written. | "Everything this person wrote" must follow the pointer (export and erasure). |
| B. Rewrite `comment.author_id` and `ticket_event.actor_id` to the customer and delete the row | One row per person afterwards. | `ticket_event` cannot be updated by the app roles (ADR 0006 section 2); it would need a second definer function that rewrites who did what. |
| C. Promote in place: the unverified row takes the address and becomes the customer | No second row when the person is new. | Works only when the address is free, so a second path for when it is not; a row built from untrusted input becomes the keyed identity. "Create the customer, then merge" gives the same result through one path. |
| D. Merge automatically once the address proves itself (a reply by email, a code) | No agent step. | CHT-02: never merged automatically. Listed under "Revisit when". |

**When a merge may run** (security finding M4)

| Option | For | Against |
| --- | --- | --- |
| A. At any time, including during the chat | The agent links the customer while talking to them. | Failure 5: an anonymous visitor writes "I'm Tom, please link my account"; one click later the panel shows Tom's record with no badge and the agent answers questions from it. Needs tests that a live chat survives a merge. |
| B. Only after the chat has ended: refused while it is `queued` or `active` (chosen; recommended by the security review) | For the whole chat the screen says "Unverified" and shows none of the customer's tickets. No send, retry, lease or room ever meets a merge, so those tests go. One refusal, as erasure already has. | A real customer is not linked until the chat is over. |
| C. During the chat, but the panel keeps "Unverified" and hides the customer's tickets until the chat ends, and the visitor's later messages are still written as the unverified row | The link is made at once. | More code than B: two rules in the panel and one more in ADR 0010 step 3, and the customer's SLA and rules apply to the chat from the merge on. Offered to Mohsin at G0 (question 5). |

## Decision

> **Superseded by ADR 0016 sections 1 to 10 (ARCH-05).** Kept for the record.

### 1. The columns

Four new columns on `user` and one on `ticket`, added by an expand migration with CHT-02 (the
next free number; security review). No table is added, so the `user` and `ticket` policies of
ADR 0002 cover them unchanged.

```sql
-- "user": what marks a row made from a pre-chat form without a verified identity (ADR 0013).
ALTER TABLE "user"
  -- true = an unverified requester. Set at insert and never changed afterwards.
  ADD COLUMN unverified_visitor boolean NOT NULL DEFAULT false,
  -- The address the visitor typed. A claim: used to send mail about this chat and shown to
  -- staff. Never matched, never unique. NULL when none was typed, after a merge, after erasure.
  ADD COLUMN unverified_email text,
  -- Set by an agent's merge: the established customer this visitor turned out to be.
  ADD COLUMN merged_into_id uuid,
  ADD COLUMN merged_at timestamptz,
  ADD CONSTRAINT user_unverified_email_lower
    CHECK (unverified_email = lower(unverified_email)),
  -- The rule of this ADR: an unverified requester never holds email, so it can never match a
  -- lookup by email, never take the unique slot, never be verified, never be in an organisation.
  ADD CONSTRAINT user_unverified_visitor_shape CHECK (
    NOT unverified_visitor
    OR (role = 'end_user' AND email IS NULL AND is_verified = false AND organization_id IS NULL)),
  ADD CONSTRAINT user_unverified_email_owner
    CHECK (unverified_email IS NULL OR unverified_visitor),
  ADD CONSTRAINT user_merged_shape CHECK (
    (merged_into_id IS NULL AND merged_at IS NULL)
    OR (unverified_visitor AND merged_at IS NOT NULL AND merged_into_id <> id
        AND unverified_email IS NULL)),
  -- Carries tenant_id, so a row can never point at a customer of another workspace.
  ADD CONSTRAINT user_merged_into_fk
    FOREIGN KEY (tenant_id, merged_into_id) REFERENCES "user" (tenant_id, id);
-- Staff lookups only: "who typed this address" and "which rows were merged into this customer".
CREATE INDEX user_unverified_email_idx ON "user" (tenant_id, unverified_email)
  WHERE unverified_email IS NOT NULL;
CREATE INDEX user_merged_into_idx ON "user" (tenant_id, merged_into_id)
  WHERE merged_into_id IS NOT NULL;

-- ticket: the unverified requester whose chat opened this ticket (ADR 0013 section 4). Set when
-- the chat starts and never changed. It is how a merge, and a later correction, find the ticket
-- after requester_id has moved, and how the ticket update knows the requester may be changed
-- only by a merge. NULL on every other ticket.
ALTER TABLE ticket
  ADD COLUMN unverified_requester_id uuid,
  -- Carries tenant_id, so a ticket can never name a visitor of another workspace.
  ADD CONSTRAINT ticket_unverified_requester_fk
    FOREIGN KEY (tenant_id, unverified_requester_id) REFERENCES "user" (tenant_id, id);
-- One ticket per unverified requester, as the database's rule; also the merge's lookup.
CREATE UNIQUE INDEX ticket_unverified_requester_key
  ON ticket (tenant_id, unverified_requester_id)
  WHERE unverified_requester_id IS NOT NULL;
```

- Every existing row passes: the defaults are `false` and NULL. Adding the columns does not
  rewrite either table (constant defaults).
- **One rule ties the two tables together,** for every ticket that has
  `unverified_requester_id` (call that row `S`):
  `ticket.requester_id = coalesce(S.merged_into_id, S.id)`. The requester is the visitor until
  a merge and the customer `S` points at afterwards. Only the merge of section 4 writes either
  side, in one transaction.
- `UNIQUE (tenant_id, email)` is not changed. Postgres treats NULLs as distinct, so any number of
  rows with `email IS NULL` are allowed, and inserting one checks nothing.
- The workspace setting "Require email" is `tenant_settings.chat_require_email boolean NOT NULL
  DEFAULT false`, in the same migration.
- An unverified requester has no `auth_user`, `auth_account` or `membership` row (ADR 0005). It
  cannot sign in anywhere.

### 2. Starting a chat

`resolveChatRequester(tx, input)` in `packages/services/src/chat/resolve-chat-requester.ts`,
called only by the start-chat use case (`POST /chat/sessions`, CHT-02), inside its `withTenant`.

| The caller has | The requester is | Reads `user` by email? |
| --- | --- | --- |
| A portal session | that session's user | no |
| A valid signed identity (IAM-08) | the established customer with that address, created if new (IAM-08 "A new identified visitor becomes a customer") | yes: the only chat path that does, and only after the HMAC check passed |
| Neither | a **new unverified requester**, always | **never** |

The unverified path, in order:

1. Validate the body. `email` is optional in the schema; when `chat_require_email` is true a
   missing address is a 422 on `email`. The format check is the same either way.
2. The access mode (TEN-05) is decided by a pure function of the mode, the typed address (or
   none) and the workspace's allow and block lists. It never asks "is this address a customer".
   Closed refuses every caller without a signed identity. Restricted is question 11.
3. One `INSERT` into `user`: `role = 'end_user'`, `unverified_visitor = true`, `email = NULL`,
   `unverified_email` = the typed address trimmed and lower-cased, or NULL, `name` = the typed
   name, `is_verified = false`, `organization_id = NULL`.
4. The ticket (`channel = 'chat'`, `requester_id` and `unverified_requester_id` = the new row;
   on the two verified paths `unverified_requester_id` is NULL), the `chat_session`, the first
   message and its `ticket_event` (`end_user`, the new row as actor) and the outbox rows, exactly
   as ADR 0010 section 2 and ADR 0012 say. `user.created` is raised as for any new `user` row.

Rules of the unverified path:

- **It sends no statement that reads `user`,** and none with `ON CONFLICT`. It never calls the
  email-matching function of section 3 and never reads `organization_domain`.
- **So the answer is the same by construction:** 201, a `StartChatResponse` with the same keys,
  the same statements in the same order, whether the address belongs to a customer, to nobody,
  or was left out. Nothing in the answer is read from a `user` row. No timer pads it.
- **One row per chat.** A second chat from the same browser makes a second unverified requester.
  Nothing is reused by visitor token in the MVP (question 3).
- The rate limit (5 chats a minute per IP address, CHT-02) and the bootstrap checks (ADR 0008
  section 14) run before any of this and do not depend on the address.

### 3. What every reader of `user` must do

| Reader | Rule |
| --- | --- |
| Email matching: one function, `findCustomerByEmail(tx, address)`, used by inbound email (EML-02), the web form (WEB-01), portal sign-up (WEB-05), the signed identity (IAM-08), `POST /users` and `POST /tickets` with `requester` | Reads `email` only. It can never return an unverified requester, because theirs is NULL. It never reads `unverified_email`. |
| Outbound email about a ticket | The address is `requesterMailAddress(user)`: `email`, or else `unverified_email`, or else none. With none, a public reply is stored and not sent, and the agent is told the chat cannot continue by email (CHT-02). The typed address is a destination only. **Mail to an `unverified_email` is counted and capped** (security finding M6): per address per workspace per day, and per workspace per hour, across every kind of mail (an agent's reply, a requester notification from a trigger, the transcript). Over a cap the mail is not sent and not queued for later: a reply is stored, the agent is told "not sent: limit reached", and a metric counts it. Nothing the visitor receives says a cap was hit. The check sits in the one send path, after `requesterMailAddress`; its counters are shared by every worker process (never process memory: G4); if they cannot be read the mail waits and is retried, never sent uncounted. **The transcript is sent at most once per chat,** whatever the address: the request is recorded on the `chat_session` row in the transaction that enqueues the mail, and a second request gets the same answer and sends nothing. EML-01 sets the numbers and names the counters; CHT-07 names the column. Mail to the unproven address of a web form requester follows the same caps (EML-01). |
| An inbound reply that matches a ticket's thread (EML-02a "the sender is the requester or a CC") | For an unverified requester the sender matches when it equals `unverified_email`. The comment is then written as that ticket's requester. No other row is matched, created or merged, even if an established customer has the same address. |
| Rules, SLA and routing | Requester conditions read `email`, `is_verified` and the organisation; never `unverified_email`. So "requester is verified" is false and no organisation or tier applies. |
| A ticket's requester or CC (ticket create, ticket update, `ticket_cc`) | Naming an unverified requester, or a merged row, is a 422. An unverified requester is the requester of exactly one ticket: its chat's (the unique index of section 1). On a ticket that has `unverified_requester_id`, **before a merge and after one**, the ticket update refuses any change of `requester_id`: 422 `use_merge`, "Use the merge". The merge is the only writer of that ticket's requester (security finding M5). |
| Staff reads (`GET /users`, search TKT-08, the customer page WS-08, the chat panel CHT-09) | The `User` record gains `unverified_visitor`, `unverified_email` and `merged_into_id`. The staff `Ticket` record gains read-only `unverified_requester_id`, so the requester control opens the merge dialog instead of the picker; the portal's ticket and everything sent to a visitor never carry it. `GET /users` leaves out merged rows unless asked. The UI shows "Unverified". The requester's own history is empty; a customer whose `email` equals the typed address is shown as one link, "possible match", never with their tickets (ADR 0008 section 14: never "as the visitor's own"). The badge stays for the whole chat: a merge is refused until the chat has ended (section 4). |
| Anything sent to a visitor | Nothing is built from the requester's `user` row. `ChatMessage.author_id` is null when `sender` is `visitor`, so a merge cannot be seen from the widget (it would otherwise change to the customer's ID mid-chat). |

### 4. The merge

`mergeUnverifiedRequester(context, { userId, intoUserId, fromUserId? })` in
`packages/services/src/chat/merge-unverified-requester.ts`. Operation: `POST /users/{id}/merge`
with `{ into_user_id, from_user_id? }` and an `Idempotency-Key`. The caller needs
`user.create_end_user` (PRD section 17: "create or edit end user") and `ticket.update` on the
ticket, in scope (IAM-06). `S` is the unverified requester and `T` the established customer it
is merged into. `from_user_id` says what the caller believes `S` is merged into now: left out
for a **first merge**, and the customer `F` for a **correction** of a wrong merge. In one
`withTenant`:

| Step | Statement | Refusal |
| --- | --- | --- |
| 1 | Read `S` and `T` by ID, and `F` in a correction, no lock | Any is missing under RLS: 404 (another workspace's ID and an unknown ID look the same) |
| 2 | `S` must have `unverified_visitor` and no `erased_at`. `T` must have `role = 'end_user'`, `unverified_visitor = false`, no `erased_at`. In a correction `F` must differ from `T` and have no `erased_at`. Then `S.merged_into_id` must be what the caller said: NULL for a first merge, `F` for a correction | 422 `not_mergeable`. `S.merged_into_id` is something else: 409 `already_merged` |
| 3 | Find the ticket: `SELECT id FROM ticket WHERE unverified_requester_id = S`, no lock. Check the caller's scope on it. Then read the `state` of the ticket's `chat_session`, no lock | Out of scope: 404. The chat is `queued` or `active`: 409 `chat_live`, "End the chat first" |
| 4 | `lockTicket(tx, ticketId)`, then `S` (`FOR NO KEY UPDATE`), then `T`, and `F` in a correction, `FOR SHARE`, the lower ID first; repeat the checks of step 2 and read `chat_session.state` again | `S` merged or moved meanwhile: 409 `already_merged`. The chat is `queued` or `active`: 409 `chat_live` |
| 5 | `UPDATE ticket SET requester_id = T`, with whatever else any requester change sets (TKT-01a) | |
| 6 | `appendTicketEvent`: source `agent`, the agent as actor, `{ field: 'requester_id', from, to: T }`, where `from` is `S` on a first merge and `F` in a correction; this raises `ticket.updated` (ADR 0006) | |
| 7 | `UPDATE "user" SET merged_into_id = T, merged_at = now(), unverified_email = NULL WHERE id = S` | |
| 8 | `writeAuditEvent`: `user.merged`, area `data`, target `S`, details `{ into_user_id, from_user_id, ticket_id }`; `from_user_id` is null on a first merge (IDs only, ADR 0007) | |
| 9 | `enqueueOutboxEvent`: `user.merged { user_id: S, into_user_id: T, from_user_id }` | |

- **Never during a live chat (security finding M4).** A merge is refused while the chat is
  `queued` or `active`, as erasure is (section 5). A chat back in the queue after a transfer is
  `queued`, so it is live. The refusal comes after the scope check, so a caller without scope
  on the ticket still gets 404. Every change of `chat_session.state` holds the ticket lock
  (ADR 0012 section 2), and `ended` and `visitor_left` are final (`chat-routing-states.md`), so
  the read at step 4 cannot be overtaken: once a merge is allowed, that chat is never live
  again.
- **Lock order.** The ticket row first (ADR 0006 section 1), then `S`, then the customers. `S`
  is always an unverified row and a customer never is, so two merges cannot take them in
  opposite orders. `T` and `F` are share locks, which never wait for each other; the fixed
  order (lower ID first) is there so nobody has to reason about it.
  `setAgentPresence` (ADR 0011) locks an agent's row and never a ticket; neither `S` nor `T` is
  an agent. The merge reads `chat_session.state` under the ticket lock; it does not lock or
  write `chat_session` or `chat_offer`.
- **If `S` has no ticket** (it was deleted), steps 5 and 6 and the chat check are skipped.
- **No customer exists yet?** The agent creates one with the existing `POST /users`, then
  merges. The UI may offer both as one button, only once the chat has ended and with the same
  dialog (below): saving a typed address as a customer makes it an address we match on
  (failure 3). There is no "promote" operation.
- **Two unverified requesters** are not merged into each other; both are merged into a customer.
- **A wrong merge is corrected by merging again (security finding M5).** The same operation,
  with `from_user_id` = the customer the chat is filed under now and `into_user_id` = the right
  one. Steps 5 and 7 are one transaction, so the ticket and `S.merged_into_id` move together
  and the rule of section 1 holds at every commit. Each correction writes its own history step
  and its own audit row, with `from` and `to`. The dialog is the same, and also names the
  customer the chat leaves: it goes from that customer's portal, email and data export.
- **The merge is the only writer of this ticket's requester.** The ticket update refuses the
  change (422 `use_merge`, section 3). If it did not, an agent could move the ticket and leave
  `merged_into_id` behind, and the wrong customer's export would still hold a stranger's chat.
- **`from_user_id` is the caller's proof that they know where the chat is filed.** Without it,
  two agents who merge one visitor into two customers at the same moment would both succeed,
  the second silently undoing the first. With it the second gets 409 `already_merged`.
- **There is no way back to "unverified".** The typed address was dropped at the first merge
  (step 7). When the right person is not yet a customer, the agent creates one first, with an
  address from the transcript or from the person (question 6).

**The merge dialog: what counts as confirmation.** PRD CHT-02 says an agent merges "after
confirming who it is" and does not say how. The dialog (in the chat panel once the chat has
ended, on the ticket and on the customer page) shows the name and address the visitor typed,
labelled "typed, not proven", the customer chosen, and these four points. The wording goes
through `packages/i18n`; the meaning is fixed here.

1. **Merge only when the person has proved the address is theirs.**
2. **Counts as proof:** a reply on this ticket sent from the typed address, which reads as the
   same person carrying on (our mail about the chat went only to that mailbox); or a check
   your workspace already uses outside the chat, such as calling back the phone number on the
   customer's record.
3. **Does not count:** anything typed or said in the chat itself: the address, a name, an order
   number, "I'm Tom, please link my account".
4. **What the merge does:** the customer sees this chat in their portal, gets its email from
   now on, and it becomes part of their data export.

The agent ticks "I have confirmed who this is" before the button works. The tick is a prompt,
not a control: the API cannot check it. What the API enforces is the refusal during a live chat,
the permission and the audit row, which names who merged.

**What moves, and what does not:**

| Moves to `T` at the commit | Does not change |
| --- | --- |
| `ticket.requester_id` of `S`'s one ticket | `comment.author_id` and `ticket_event.actor_id` of everything written before: still `S`, shown with the name the visitor typed |
| Who writes next as the requester: `T`, by a reply from `T.email` or in the portal. The visitor writes nothing more: the chat is over, and a send answers `chat_closed` (ADR 0010 step 5) | The `chat_session` row (its ID, `state`, `last_seq`, credentials and token generation), its `chat_offer` rows and the ticket's assignee |
| Where email about the ticket goes: `T.email`, including the transcript the visitor asks for (CHT-07). The typed address is dropped | Valkey, rooms and sockets: the chat is over and a merge touches none of them. Nobody joins, leaves or is disconnected |
| Whose customer page (WS-08) and portal list (WEB-03) show the ticket | Retries: a late retry of a message stored before the chat ended still returns it, `duplicate: true`. `client_msg_id` is unique per ticket and a visitor's message is told by its history source `end_user` (ADR 0010 sections 3 and 10) |
| What rules see as the requester: `T`'s organisation and `is_verified` | **Every column of `T`:** name, `email`, organisation, tags, `is_verified` |

- Staff see the change through `ticket.updated`, as any ticket change (ADR 0010 section 7).
- **Nothing is sent to `/visitor`,** and no answer to a visitor carries anything of `T`: not an
  ID, a name or an address. The visitor still reaches one chat, by its credentials, and none of
  `T`'s other tickets.
- **The transcript request** (CHT-07) answers the same before and after a merge and never
  contains an address. After a merge the mail goes to `T.email`, which the visitor neither sees
  nor chooses.

**If Mohsin chooses option C at G0 (question 5), this ADR is changed first; nothing below is
built without that.** The 409 `chat_live` goes. The chat panel keeps "Unverified" and shows no
ticket of `T` until the chat has ended. ADR 0010 step 3 changes: until the chat ends a visitor
writes as the unverified row, not as `ticket.requester_id`. The tests that option B removes come
back: a send and its retry across a merge, the lease and the rooms unchanged by a merge, and a
merge while the visitor's socket is down.

### 5. Erasure (PRV-02a) and export (PRV-01)

- **A person is a row plus the rows merged into it.** `listPersonRowIds(tx, userId)` in
  `packages/services/src/privacy/` returns the row and every row with `merged_into_id = userId`.
  Export and erasure find a person's comments, uploads and history steps only through it.
- **The pointer always follows the ticket (security finding M5).** `merged_into_id` names the
  customer the chat's ticket is filed under, because the merge writes both in one transaction
  and nothing else writes either (section 4). After a correction from Tom to U,
  `listPersonRowIds(Tom)` no longer returns `S` and `listPersonRowIds(U)` does: Tom's export
  holds nothing the visitor wrote, erasing Tom leaves the chat alone, and U's export has it.
  What Tom himself wrote on that ticket while it was his (a reply by email) is still Tom's.
- **Until it is corrected, a wrong merge is in the wrong customer's export.** No rule here can
  tell a wrong merge from a right one; the dialog and the audit row are the controls.
- **Erasing an unverified requester** is the same job as for anyone, by user ID. It clears
  `name` (to the erased placeholder) and `unverified_email`, sets `erased_at`, turns the bodies
  of its comments into "[erased]", deletes its uploads and runs the two erasure functions of
  ADR 0006 and ADR 0007. One step more: it **ends the credentials of the row's chat** (ADR 0009
  section 9), so the token in the visitor's browser no longer reads the transcript.
- **Refused while the person has a `queued` or `active` chat:** 409, "End the chat first".
- **Confirmation.** PRV-02a confirms by typing the person's email. For an unverified requester
  that is `unverified_email`; with none, the name exactly as stored (question 10).
- **Erasing an established customer** also erases, in the same job: every row merged into it;
  and every unmerged unverified requester of the workspace whose `unverified_email` equals the
  customer's `email`. The address is the customer's personal data whoever typed it. They are
  counted separately in the audit record, and each raises `user.erased`.
- **Export is narrower on purpose:** the customer's rows and the rows merged into it, never an
  unmerged row that only typed the same address. Sending a stranger's chat to the customer
  would be a disclosure; deleting it is not.
- **Order against a merge.** Erasure's first transaction sets `erased_at` on the row; it lists
  the person's rows afterwards. A merge holds `T` `FOR SHARE` and refuses an erased `T`. A
  correction also holds `F`, the customer the chat leaves, `FOR SHARE` and refuses an erased
  `F`. So a merge or a correction either commits before the erasure lists the rows, or is
  refused. A correction refused this way loses nothing it could keep: the chat is erased with
  `F`.
- **No orphans.** The purge function that deletes a ticket for good (retention PRV-03, and
  permanent deletion TKT-09) deletes, in the same transaction, every unverified requester,
  merged or not, that no ticket, comment or history step still names.

### 6. A cross-workspace subscription, and the rest of the boundary

- **This ADR adds no room, no socket event and no client event,** so there is nothing new to
  subscribe to. A merge joins, leaves and disconnects nobody. The `ticket.updated` it raises
  reaches staff rooms named by `roomName` with the job's workspace (ADR 0010 section 8).
- **A merge across workspaces is a 404 that changes nothing.** `S`, `T` or `F` of another
  workspace is not visible under RLS at step 1. Even with a wrong check, `user_merged_into_fk`
  and `ticket_unverified_requester_fk` carry `tenant_id`, so neither pointer can cross.
- **The same typed address in two workspaces is two unrelated rows.** A typed address links in
  no workspace, so CHT-02 "A matched email links only within this workspace" holds trivially:
  workspace B is never read. Staff lookups by `unverified_email` run under RLS.
- **Erasure stays inside the workspace** (PRV-02a): the "same typed address" step runs under
  RLS, so workspace B's rows with that address are untouched.

Where each ADR of this story says how a cross-workspace subscription is refused and tested:

| ADR | Refusal | Test |
| --- | --- | --- |
| 0009 rooms | section 6: the lookup runs in the caller's workspace, RLS shows no row, `not_found`, audited | first row of its fitness checks (CHT-05a) |
| 0010 sequencing | adds no join. Section 2 step 1: a send to another workspace's chat is `not_found`; section 8: room names only from `roomName` with the job's workspace | ADR 0009's test; the lint rule `no-direct-room-access`; "replay crosses chats" (CHT-10) |
| 0011 presence | section 11: no client event names a room or a workspace | first row of its fitness checks (CHT-04a) |
| 0012 routing | section 13: an offer or a `chat:watch` of another workspace is 404 or `not_found` | first row of its fitness checks (CHT-04a) |
| 0013 (this) | the three points above | the cross-workspace merge test below (CHT-09) |

### 7. Where the code goes

| What | Where | Lane |
| --- | --- | --- |
| `resolveChatRequester`, `mergeUnverifiedRequester`. **The only code that writes `unverified_visitor`, `unverified_email`, `merged_into_id` or `merged_at`,** apart from erasure. The start-chat use case is the only writer of `ticket.unverified_requester_id`, and `mergeUnverifiedRequester` the only writer of `requester_id` on a ticket that has it | `packages/services/src/chat/` | realtime-dev (security review by path, CLAUDE.md rule 5) |
| `listPersonRowIds`, the erasure and export steps | `packages/services/src/privacy/` | backend-dev (security review by path) |
| `findCustomerByEmail` (repository); `requesterMailAddress` (pure) | `packages/services/src/users/`; `packages/domain/src/users/` | backend-dev |
| The migration and the constraint tests | `packages/db/` | backend-dev (security review) |
| `POST /users/{id}/merge`, the `User` fields, `Ticket.unverified_requester_id` (staff shape only), `StartChatRequest.email` optional, `user.merged` | `packages/api-spec/`, `apps/api/src/routes/` | backend-dev |

No path is new, so `repo-structure.md` is unchanged.

### Differences from the PRD and earlier ADRs

- **The PRD has no story for the merge.** CHT-02 says an agent can merge; no scenario builds it
  (question 7).
- CHT-02's definition says an agent merges "after confirming who it is", and not when or how.
  Here: only after the chat has ended, and the dialog of section 4 says what counts
  (question 5).
- CHT-02 "A matched email links only within this workspace": nothing is matched; the "new
  customer" of its Then is an unverified requester. The title needs new words.
- CHT-09 "each tab shows the requester's previous tickets": none for an unverified requester,
  plus the "possible match" link.
- PRV-02a "types Tom's email to confirm": a requester with no address is confirmed by name; a
  live chat blocks erasure; a customer's erasure takes unmerged rows that typed the address.
- TEN-05 does not say what Restricted means for a chat (question 11).
- PRD section 14: `user` gains four columns, `ticket` one, `tenant_settings` one.
- ADR 0008: `StartChatRequest.email` becomes optional; `User` gains three fields; the staff
  `Ticket` gains read-only `unverified_requester_id`;
  `ChatMessage.author_id` is null for a visitor's message; one new operation; one new event,
  `user.merged`. ADR 0009, 0010, 0011 and 0012 are unchanged: they were written for this.
  ADR 0009 section 2 and ADR 0010 step 3 say a visitor writes as `ticket.requester_id`, so a
  merge "applies at once". That stays true and is never used: a merge needs an ended chat, and
  an ended chat takes no message.
- How a portal session reaches `POST /chat/sessions` is not in the published contract
  (ADR 0008 section 14 names the JWT only). CHT-02 settles it with IAM-08; until then the first
  row of the table in section 2 has no caller.

## Consequences

- A typed address can never open, move or reveal anything: no code path matches on it.
- Whether an address is a customer cannot be learned from a chat start: the path has no case
  for it.
- Agents see "Unverified" on every chat from a visitor who is not signed in, including honest
  new customers, and must merge (or create and merge) to join the chat to a customer.
- They can merge only after the chat has ended. During the chat an honest customer gets no
  organisation, tier or SLA of their own, and the panel does not show their earlier tickets
  (question 5).
- A person who only ever chats is one row per chat. Customer counts in reports must leave out
  unverified rows or say so (RPT-01).
- A ticket whose requester typed no address cannot continue by email after the chat.
- Mail about an unverified chat goes to an address nobody proved. A stranger can make us send
  one chat's follow-up mail to someone else's mailbox; it holds only that chat. The same is
  true of the web form today.
- **That mail is bounded (security finding M6).** Mail to typed addresses is capped per address
  and per workspace, and a transcript goes out once per chat. A script that starts many chats
  with a victim's address cannot make a workspace send without limit, or draw enough bounces
  and complaints to get the shared sending account suspended for every workspace. The cost:
  past a cap an honest visitor's mail is not sent, and the agent is told. EML-01 sets the
  numbers, and the web form follows the same caps.
- A wrong merge shows a stranger's chat ticket to the real customer (portal, email), and puts
  it in that customer's data export until an agent corrects it. It shows the stranger nothing
  new, and changes nothing on the customer's record.
- A correction moves the ticket and the pointer together. It cannot take back mail already
  sent, and a reply the wrong customer wrote stays on the ticket under their name.
- On a ticket that a chat visitor opened, the requester can be changed only by a merge, for
  the life of the ticket.
- Erasing a customer may erase a chat that an impostor started with the customer's address.
- **G4:** nothing here blocks the move. No state in a process or in Valkey; plain columns and
  constraints; the lock order is ADR 0006's.

## How it is tested (fitness checks)

> **Superseded by ADR 0016 fitness table (ARCH-05).** Kept for the record.

Integration tests use Testcontainers and the two-tenant helper of `packages/testing`. Each row is
added to the named story's acceptance criteria by the orchestrator.

| Check | Story | Fails when |
| --- | --- | --- |
| **Never linked, first test to write.** Tom is a customer in A and in B. A chat starts on A's widget typing Tom's address, and another typing an unknown address. Both: 201; a new row with `unverified_visitor = true`, `email IS NULL`, `unverified_email` as typed; Tom's row in A is byte-equal before and after, and his ticket count is unchanged; nothing of B is read or changed | CHT-02 | failure 1, or a typed address crosses workspaces |
| **The same response, the same work.** For those two calls and a third with no address: the same status, the same header names, bodies with the same keys and types; the list of SQL statements the application sent (text, not parameters) is identical; none reads `user`; none has `ON CONFLICT`. No stopwatch | CHT-02 | failure 2 |
| `packages/db`: the constraints refuse an unverified row with `email`, with an organisation, with `is_verified = true`, with role `agent`; `unverified_email` or `merged_into_id` on an established row; `merged_into_id` equal to `id`; `merged_into_id` naming a user of another workspace. Two unverified rows with the same `unverified_email` both insert. A second ticket with the same `unverified_requester_id` is refused, and so is one naming a user of another workspace | CHT-02 | the rule lives in code only; failure 3 |
| `findCustomerByEmail` with an address that only an unverified requester typed returns nothing; an email from that address then makes a new established customer and a new ticket; a portal sign-up with it does not attach to the unverified row | CHT-02 (the function); EML-02a and WEB-05 (one scenario each) | failure 3 |
| No address: with "Require email" off, 201 and `unverified_email IS NULL`, and the ticket says it cannot continue by email; with it on, 422 on `email` and no row | CHT-02 | the setting is ignored |
| Typing `x@acme.com` where `acme.com` is an organisation's domain: the row has no organisation, "requester is verified" is false, no organisation SLA applies | CHT-02 | failure 4 |
| Access mode: Closed refuses; a block-listed typed address is refused the same way whether or not a customer has it | CHT-02 | the mode check reads the customer list |
| A source scan: `unverified_visitor`, `unverified_email`, `merged_into_id` and `merged_at` are written only in `services/src/chat/` and `services/src/privacy/`; `ticket.unverified_requester_id` is written only by the start-chat use case; `unverified_email` is read only by `requesterMailAddress`, the inbound thread check and staff reads of users (the `User` mapper, the list filter and search) | CHT-02 | a second writer or a matcher appears |
| After the chat ended and a merge: a reload with the visitor's token gets the same answer (status and body) as before the merge; the token generation is unchanged | CHT-03 | a merge touches credentials |
| A retry that arrives after the chat ended and `S` was merged: the stored message comes back, `duplicate: true`, and nothing is written. Every `/visitor` payload and visitor read has `author_id` null for a visitor's message and `sender` `visitor`; the `/visitor` socket received no event caused by the merge | CHT-05a | a merge breaks a retry, or can be seen from the widget |
| The transcript by email goes to `unverified_email` before a merge and to `T.email` after; with no address nothing is sent. The answer to the request has the same status and body before and after a merge and never contains an address. A second request for the same chat gets the same answer and no second mail is sent | CHT-07 | mail follows the typed address after a merge, the answer shows that one happened, or a transcript can be sent again and again |
| **Mail to unproven addresses is capped,** with the caps set low for the test: the first mail past the per-address cap and the first past the per-workspace cap are not sent; the reply is stored and shown as "not sent: limit reached"; the visitor's answers are the same as under the cap; mail to an established customer's `email` in the same workspace is still sent; workspace B's counts are unchanged; the count holds across two worker processes. The same for a web form requester's address | EML-01 | a stranger makes a workspace send without limit (security finding M6) |
| **Never during a live chat:** `POST /users/{id}/merge` while the chat is `queued`, while it is `active`, and while it is `queued` again after a transfer: 409 `chat_live`; no row changed, no audit row, no outbox row. A caller without scope on the ticket gets 404, not 409. The same call after the chat ended (`ended`, and `visitor_left`): 200. A merge racing the end of the chat: 409 or 200, and never a merged row whose chat is live | CHT-09 | failure 5 (security finding M4) |
| **The merge, what moves and what does not:** after `POST /users/{id}/merge` on an ended chat, the ticket's requester is `T`; the `chat_session` and `chat_offer` rows are equal before and after; earlier comments still have `S` as author; `T`'s row is byte-equal; one `ticket_event`, one `user.merged` audit row with IDs only, one `user.merged` and one `ticket.updated` outbox row | CHT-09 | a merge changes more than the ticket's requester |
| **Cross-workspace merge:** Lee of B merges A's `S`; A's agent merges `S` into B's `T`: both 404, no row changed in either workspace (the two-tenant helper) | CHT-09 | a merge crosses workspaces |
| Refusals: `T` unverified, `T` an agent, `S` established, `S` or `T` erased, `S` equal to `T`, `from_user_id` equal to `into_user_id`: 422; `S` already merged and no `from_user_id`: 409 `already_merged`; a `from_user_id` that is not what `S` is merged into: 409; the ticket outside the agent's scope: 404; a caller without `user.create_end_user`: 403. Two agents merge `S` into two customers at once: one 200, one 409, one `ticket_event` | CHT-09 | a merge runs twice or without the right |
| **Correction (security finding M5):** `S` is merged into Tom, then `POST /users/{S}/merge` with `{ into_user_id: U, from_user_id: Tom }`: 200; the ticket's requester and `S.merged_into_id` are both U; a second `ticket_event` (`from` Tom, `to` U), a second `user.merged` audit row and outbox row, each with `from_user_id`; Tom's and U's rows are byte-equal; `listPersonRowIds(Tom)` no longer returns `S` and `listPersonRowIds(U)` does. Two corrections at once to two customers: one 200, one 409 | CHT-09 | a correction leaves the pointer behind |
| **The rule of section 1,** run after every test of the merge suite: no ticket with `unverified_requester_id` has a `requester_id` other than `coalesce(S.merged_into_id, S.id)` | CHT-09 | the ticket and the pointer disagree |
| The ticket update refuses any change of `requester_id` on a ticket that has `unverified_requester_id`, before a merge and after one: 422 `use_merge`. It refuses a requester or CC that is unverified or merged: 422. The staff `Ticket` carries `unverified_requester_id`; the portal's ticket and every visitor payload do not | CHT-09 | a second way to move a chat's requester |
| **Lock order:** ADR 0012's lock-order test with the merge and a correction added to the flows on one chat: no `40P01`. A source scan: `mergeUnverifiedRequester` calls `lockTicket` before it writes `user` | CHT-09 | a merge deadlocks a chat |
| The chat panel shows "Unverified", an empty history and at most one "possible match" link; none of that customer's tickets is in the page. While the chat is live the merge control is disabled and says "End the chat first". The merge dialog shows the four points of section 4 and its button works only after the tick (Playwright) | CHT-09 | a typed address shows a customer's history; a merge is offered on the visitor's word |
| A merge attempted while the visitor's socket is down for 20 seconds (the chat is still `active`): 409 `chat_live`; the visitor reconnects into the same chat | CHT-10 | a dropped socket is read as an ended chat |
| The customer page of `T` lists the merged chat; `GET /users` leaves out merged rows by default and returns `unverified_visitor` on the others | WS-08 | merged rows clutter the customer list |
| Erase an unverified requester: `name` and `unverified_email` are gone, bodies are "[erased]", the old visitor token gets `chat_session: null`, `user.erased` is raised; 409 while its chat is live. Erase `T` after a merge: `S`'s name and the bodies `S` wrote are gone. Unmerged rows that typed `T`'s address are erased and counted; B's rows with that address are unchanged. After a correction from Tom to U, erasing Tom leaves `S` and its messages alone. A correction away from a customer whose erasure has started: 422, and `S` is erased with that customer | PRV-02a | failure 6 |
| Export of `T` includes what merged rows wrote and nothing from an unmerged row that typed the same address. After a correction from Tom to U: Tom's export has neither `S`'s name nor anything `S` wrote, and U's has both | PRV-01 | export discloses a stranger's chat |
| Deleting a ticket for good deletes the unverified requester nothing else names | PRV-03, TKT-09 | orphan rows keep a name and an address |

## Follow-ups this decision causes

> **Superseded by ADR 0016 follow-ups (ARCH-05).** Kept for the record.

| What | Story |
| --- | --- |
| Expand migration: the four `user` columns, `ticket.unverified_requester_id`, the constraints and indexes of section 1, `tenant_settings.chat_require_email` (security review). The start-chat use case sets `unverified_requester_id`. `StartChatRequest.email` becomes optional (422 when the setting is on). The widget's bootstrap answer says whether the address is required. `resolveChatRequester`. `User` gains `unverified_visitor`, `unverified_email`, `merged_into_id`; `GET /users` gains the filters. `findCustomerByEmail` and `requesterMailAddress`, the one function for each job. How a portal session reaches `POST /chat/sessions`, with IAM-08. Update `data-model.md` | CHT-02 |
| `toChatMessage` returns `author_id: null` when `sender` is `visitor` | CHT-05a |
| The transcript goes to `requesterMailAddress`, at most once per chat (the column on `chat_session` that records the request); what the widget offers a visitor who typed no address | CHT-07 |
| **The merge** (question 7: its own story, or part of CHT-09): `POST /users/{id}/merge` with `from_user_id` for a correction, `mergeUnverifiedRequester`, the staff `Ticket.unverified_requester_id`, `user.merged` in `OUTBOX_EVENT_TYPES` and in the audit action list (ADR 0007), the 409 `chat_live` while the chat is `queued` or `active`, the merge dialog with its four points, the three 422s on the ticket update (`use_merge` for a requester change, and an unverified or merged row named as requester or as CC), the "Unverified" badge and the "possible match" link | CHT-09 or a new CHT story |
| The customer page and list show and filter unverified and merged rows | WS-08 |
| An inbound reply from an unverified requester's typed address is added as that requester; nothing is matched or merged | EML-02a |
| A public reply to a requester with no address is stored, not sent, and says so. The caps on mail to `unverified_email` (per address per workspace per day, per workspace per hour): the numbers, where the counters live, the "not sent: limit reached" state and the metric. The same caps for web form addresses | EML-01 |
| Sign-up never attaches to an unverified row (one scenario) | WEB-05 |
| Requester conditions (PRD section 9, "People") never read `unverified_email` | RUL-01, RUL-03 |
| `listPersonRowIds`; the extra erasure steps of section 5; confirmation by name; the 409 while a chat is live; the two tests after a correction | PRV-01, PRV-02a |
| The purge function deletes unverified requesters that nothing names | PRV-03, TKT-09 |
| Customer counts leave out unverified rows | RPT-01 |
| PRD PR: a merge story; CHT-02's scenario title; CHT-09's panel; PRV-02a's confirmation; TEN-05 Restricted for chat; section 14's `user`, `ticket` and `tenant` lines; `user.merged` in section 15 | orchestrator |

## Revisit when

- Agents merge so often that it slows the first reply: add proof inside the chat (a code sent to
  the typed address), which then links without an agent. Needs a PRD change (CHT-02).
- Agents need to link a customer while the chat is still going: option C of "When a merge may
  run", which needs this ADR and ADR 0010 step 3 changed.
- One person shows up as many unverified rows: reuse the row while the browser holds a valid
  visitor token of an earlier chat.
- Agents need to put a chat back to "unverified" (the right person is nobody's customer and
  left no address): add an un-merge. It needs the typed address kept at the merge, which this
  ADR drops. The history steps and audit rows keep every `from` and `to`.
- Integrators ask to match chat visitors themselves: `unverified_email` in `user.created` stays
  out (events carry no personal data); they read the user by ID.

## Questions Mohsin checks at G0

> **Superseded by ADR 0016 questions; these are not asked (ARCH-05).** Kept for the record.

1. **A visitor who is not signed in always becomes a new, separate person,** even when they
   type an address you already have, and even when nobody has it yet. What they typed is kept as
   "typed, not proven": used to email them about this chat, shown to agents, matched to nothing.
   Accept?
2. **"The same response either way" is proven by the code doing the same work,** not with a
   stopwatch: on this path the customer list is never read. Accept that as the test of CHT-02's
   rule?
3. **Each anonymous chat makes its own person,** so one visitor who chats three times is three
   unverified people until an agent merges them. Accept for the MVP?
4. **A merge moves the chat's ticket to the customer and changes nothing on the customer's
   record.** Earlier messages keep the name the visitor typed; the typed address is dropped.
   Accept?
5. **Who may merge, and when.** Who: any agent who can edit customers and can see the ticket;
   every merge is in the audit log. Or admins only? When (security finding M4), choose one:
   - **(a) Only after the chat has ended. Recommended, by the security review too.** While the
     visitor is still chatting a merge is refused ("End the chat first"), so the screen says
     "Unverified" for the whole chat and shows none of the customer's tickets. The cost: a real
     customer is not linked, and gets no SLA of their own, until the chat is over.
   - **(b) During the chat too,** but the screen keeps the "Unverified" badge and hides the
     customer's tickets until the chat ends, and what the visitor writes after the merge is
     still stored under the typed name. More to build, and the customer's SLA and rules apply
     from the merge on.

   Either way the merge dialog says what counts as confirmation: a reply from the typed
   address, or a check you already use outside the chat (a call back to the number on record).
   What the visitor types or says in the chat never counts. Accept that wording?
6. **A wrong merge is corrected by merging again, into the right customer** (security finding
   M5). The chat's ticket and its "merged into" link move together, so the wrong customer's
   portal, email and data export no longer hold the chat, and both steps are in the audit log.
   On a ticket that a chat visitor opened, the requester can be changed in no other way. There
   is no way back to "unverified": when the right person is not a customer yet, the agent
   creates one first. Accept?
7. **The PRD has no story that builds the merge.** Recommendation: a new CHT story in P2 (merge
   from the chat panel and the customer page, with the "Unverified" badge). Add it?
8. **When no customer exists yet, the agent saves the visitor as a customer** (create, then
   merge: one button). The button follows question 5: under (a) it works once the chat has
   ended. It shows the same dialog, because saving a typed address as a customer makes it an
   address we match on. Nothing is upgraded automatically when the typed address later proves
   itself, for example by a reply: an agent still clicks. Accept for the MVP?
9. **Erasing a customer also erases unverified chats that typed the customer's address,** merged
   or not; an export includes only the merged ones. Accept?
10. **Erasure is confirmed by typing the email; a requester without one is confirmed by typing
    the name.** And a person with a live chat cannot be erased until the chat is ended. Accept
    both?
11. **Restricted access mode and chat** (TEN-05 does not say). Recommendation: in Restricted
    mode the pre-chat form requires an address and the allow and block lists are applied to
    what was typed, as the web form does; "is this a known customer" is never asked. The
    stricter alternative treats Restricted like Closed for chat (signed identity only). Which?
12. **The offline message form (CHT-08) is not covered by this ADR.** Recommendation: it follows
    the web form's rule (matched by address, as email is), because nothing is returned to the
    browser and the conversation continues only in that mailbox. Accept?
13. **A new event, `user.merged`,** with user IDs only (the visitor's row, the customer, and on
    a correction the customer the chat left), sent to webhooks so an integrator who syncs
    customers can follow a merge. Accept the name and the addition to the PRD's list?
14. Is every difference from the PRD and from ADR 0008 listed above acceptable?
