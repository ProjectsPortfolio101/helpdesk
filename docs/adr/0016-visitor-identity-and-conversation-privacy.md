# ADR 0016: A chat visitor is not a customer record; a conversation points at a customer only on a verified identity or an agent's confirmation, and one function each deletes, erases and exports a conversation's data

- Status: Proposed. Accepted when Mohsin signs gate G0.
- Deciders: Mohsin, on the architect's recommendation. Needs security review (CLAUDE.md rule 5:
  personal data, email, privacy code).
- Story: ARCH-05 (#212). Builds on ADR 0002 (`user`, `UNIQUE (tenant_id, email)`), ADR 0004
  (files), ADR 0007 (audit), ADR 0008 section 14 and ADR 0009 section 9 (visitor credentials),
  ADR 0014 (the conversation record) and ADR 0015 (ending, scope).
- **Supersedes ADR 0013 in full.** There is no unverified `user` row and no merge. None of
  ADR 0013's columns was built (checked: no migration or schema file on `origin/main` names
  `unverified_visitor`, `unverified_email` or `merged_into_id`), so nothing is removed.
- Longer than one page on purpose: it is the brief for CHT-02a, CHT-02b, CHT-13, IAM-08 (the
  chat side), PRV-06 and the conversation parts of PRV-01 and PRV-02a.

## Context

ADR 0013 made every anonymous visitor a `user` row, because a chat was a ticket and a ticket
needs a requester. Mohsin's decisions 2a to 2c and 8a to 8d (10 Dec 2026) replace that: the
visitor is a browser with an optional name and email; a typed email produces a *suggested
match* that an agent confirms; only a verified identity links at once. Nine failures to prevent:

1. **Takeover.** A stranger types a customer's address and the chat becomes that customer's,
   or the widget shows them anything of that customer's.
2. **An oracle.** The answer, its timing or the widget tells a stranger whether an address is a
   customer.
3. **A wrong link** puts a stranger's chat in a customer's data export, and nobody can undo it.
4. **A link that spreads:** linking one chat silently links the browser's earlier chats.
5. **History in the widget:** a visitor sees an earlier conversation (decision 8b).
6. **The emailed copy as a weapon:** copies sent to an address its owner never gave, in bulk,
   or holding internal notes.
7. **Data that outlives its rule:** a conversation, a transcript copy or a shared file is kept
   past retention, or erasure misses one of them.
8. **A browser identifier nobody agreed to:** the widget stores more than PRV-05 allows.
9. **A match, a link, a copy or a deletion that crosses workspaces.**

**Findings that shaped the decision.** F1: PRD CHT-02b's scenario confirms the match *during*
the chat, and CHT-11 turns a chat into a ticket while it continues, which needs a customer; the
security review of ADR 0013 (finding M4) had refused a merge during a live chat. F2: the
visitor token is a signed value the widget cannot read (ADR 0009 section 9), and PRV-05 allows
the widget to store "only the visitor token". F3: PRV-01 and PRV-02a now name conversations,
transcript notes and shared files.

**Forecast.** Prevents the nine failures above. Cost to change later: "a visitor is not a
`user` row" and "a typed address is never matched on a visitor's request" are **one-way doors**
once real people chat (G4), because chats wrongly attached to customers cannot be told apart
afterwards; "a link is a pointer and rewrites nothing" is expensive to reverse; who may link,
when, the copy limits, the retention numbers and how long a browser is remembered are cheap.

## Options

**Who a visitor is**

| Option | For | Against |
| --- | --- | --- |
| A. No `user` row. Name, email and browser ID on the conversation; `customer_id` points at a customer once linked (chosen) | Nothing to squat, merge or orphan. `user` and every reader of it are untouched. | A customer exists only once an agent links or creates one. |
| B. ADR 0013: an unverified `user` row, merged later | Was designed for "a chat is a ticket". | Four columns, five constraints and a merge for a row nothing needs any more. |
| C. Match the typed address | No agent step. | Failure 1. |

**Remembering a browser** (for "2 earlier chats from this browser")

| Option | For | Against |
| --- | --- | --- |
| A. A `vid` claim inside the visitor token, made at the browser's first chat and honoured for a fixed time from that moment, never extended (chosen) | One stored value, as PRV-05 says. Signed, so it cannot be forged. Authorises nothing. A page view alone creates none. | A browser that has chatted holds an identifier for that long (question 9). |
| B. A second value in localStorage | Simple. | PRV-05 "stores only the visitor token". |
| C. Recognise by IP address and browser details | Nothing stored in the browser. | Wrong often, and it is tracking the visitor cannot clear. |

**Counting emailed copies**

| Option | For | Against |
| --- | --- | --- |
| A. Count conversation rows in Postgres by `transcript_sent_at`, in the worker when a copy is due, under one transaction-scoped advisory lock per workspace (chosen) | Exact across processes, survives a restart, no new store. It counts copies sent, so a chat nobody answered uses none of a real customer's allowance. The request itself checks nothing, so its answer cannot reveal a cap. | One small query per copy; the copies of one workspace are sent one at a time. |
| B. A counter in Valkey | Fast. | Lost with Valkey; the realtime Valkey keeps nothing on disk. |

## Decision

Rules are numbered R1, R2 and so on. Every `now` is the injected clock's value (ADR 0014
section 18, T1).

### 1. The identity facts (columns of `conversation`, ADR 0014 section 2)

| Column | Meaning |
| --- | --- |
| `visitor_id uuid NOT NULL` | The browser (section 2). |
| `visitor_name`, `visitor_email` | What the visitor typed (pre-chat form, or when asking for a copy) or an agent entered. A claim. |
| `customer_id uuid`, foreign key `(tenant_id, customer_id)` to `user` | The customer this conversation belongs to, or NULL: never linked. |
| `link_method text` | `portal_session`, `signed_identity` (IAM-08) or `agent_confirmed`. `CHECK ((customer_id IS NULL) = (link_method IS NULL))`. |
| `linked_at`, `linked_by_id` | When, and which agent (`CHECK ((link_method = 'agent_confirmed') = (linked_by_id IS NOT NULL))`). |

- **R1.** No chat flow inserts a `user` row except: the signed identity of a new person
  (IAM-08), and an agent creating a customer in the link step (section 5).
- **R2.** The email shown for a conversation has a status worked out from the row, never
  stored: `verified` when `link_method` is `portal_session` or `signed_identity`; `typed` when
  `visitor_email` is set or the link is `agent_confirmed`; otherwise `none`. An agent's
  confirmation never makes it `verified`.

### 2. The browser

- **R3 (made at the first chat, never on a page view).** `visitor_id` is a random UUID made by
  `startConversation` when the verified credential it was called with carries no `vid` that R4
  still honours. From then on it travels as two signed claims in the visitor token and the
  visitor JWT (ADR 0009 amendment): `vid`, and `vid_iat`, the Unix time of that minting.
  **Bootstrap never mints one:** the credentials of a browser that has not started a
  conversation carry neither claim, so a visitor who only loads pages has no identifier.
  `startConversation` takes `visitor_id` from the verified JWT or mints it, never from a
  request body.
- **R4 (a fixed lifetime, never extended).** `vid_iat` is written once, at minting, and copied
  unchanged ever after: no code path sets it to a later time. Whenever new credentials are
  issued (every bootstrap, every start), `vid` and `vid_iat` are copied from the presented token
  if and only if both hold:

  1. its signature and workspace are right (its `exp` may have passed);
  2. `now - vid_iat < VISITOR_REMEMBER_DAYS` (one constant in `apps/api/src/auth/`: 90 or 1,
     question 9).

  Otherwise the new credentials carry neither claim, and the next `startConversation` mints a
  new `vid`. **So a browser's `vid` ends exactly `VISITOR_REMEMBER_DAYS` after its first chat,
  however often it comes back;** the token's own `iat` and `exp` play no part in that. Never
  copied: from an altered token, another workspace's token, a token whose reuse ended a
  conversation's credentials (ADR 0009 section 9), or across a change of signed identity
  (IAM-08 "A new identity on a shared browser"). An expired token still gets what every expired
  token gets: fresh credentials and `conversation: null`. A conversation that is running when
  its browser's `vid` ends is not affected: the row keeps its `visitor_id`.
- **R5.** `vid` authorises nothing. No visitor operation finds, reads or resumes a conversation
  by it; a conversation is reached only through the token bound to it (CHT-03).
- **R6.** Staff see a browser's other conversations as a count and a list, in scope only
  (ADR 0015 R22): the customer panel and `GET /conversations?related_to=` (R10a).
- The widget stores one value, as PRV-05 says. Bootstrap still writes nothing to the database
  when there is no conversation (ADR 0008 section 14): the pre-chat token is stateless, and
  before a first chat it identifies nobody (R3).

### 3. Starting a conversation: who it belongs to

`resolveConversationIdentity(tx, input)`, called only by `startConversation`:

| The caller has | `customer_id`, `link_method` | Reads `user` by email? |
| --- | --- | --- |
| A portal session | that user, `portal_session` | no |
| A valid signed identity (IAM-08) | the customer with that address, created if new and the access mode allows; `signed_identity` | yes, after the HMAC check passed |
| Neither | NULL, NULL; `visitor_name` and `visitor_email` as typed (trimmed, the address lower-cased) | **never** |

- **R7.** On the third path the request sends no statement that reads `user` or
  `organization_domain`, and none with `ON CONFLICT`. Status, body keys and the statements run
  are the same whether the address belongs to a customer, to nobody, or was left out. No timer
  pads it. The same holds for every other visitor operation that takes an email (the copy
  request, section 6).
- **R8.** Nothing sent to a visitor credential is read from a `user` row other than the agent's
  display name: no customer ID, name, address, ticket or earlier conversation (CHT-02b).
- The access mode (TEN-05) is decided by a pure function of the mode, the typed address and the
  allow and block lists; it never asks "is this a customer". Closed refuses every caller
  without a verified identity. What Restricted means for a chat is question 12.

### 4. The suggested match, and the customer panel

`GET /conversations/{id}/customer_panel` (staff, `conversation.read`, in scope) returns one
answer for the panel: `visitor_name`, `visitor_email`, `email_status` (R2),
`can_continue_by_email`, `current_page_url`, `customer` (when linked: `id`, `name`, `email`,
ticket counts and the five most recent tickets the caller may read under IAM-06),
`suggested_customer` (`id`, `name`) or null, and `earlier_conversations` (R10a).

- **R9.** `suggested_customer` is worked out at read time, only when `customer_id IS NULL` and
  `visitor_email` is set, by `findCustomerByEmail(tx, visitor_email)` in the caller's tenant
  transaction. It is never stored, never put in an event, a log or a webhook, and never
  computed in a request made with a visitor credential.
- **R10.** Before a link, the panel shows the suggested customer's name and nothing else of
  theirs: no ticket, no organisation, no other conversation.
- **R10a (earlier chats: the set and the order).** `earlier_conversations` is every **other**
  conversation of the workspace, in the caller's scope (ADR 0015 R22), that has this
  conversation's `visitor_id` (the same browser) or, **once this conversation is linked,** its
  `customer_id` (the same customer). Before a link it is the browser's chats only: nothing of a
  suggested customer (R10). The order is `started_at` descending, then `id` descending. The
  answer holds `count` (the size of the whole set) and `items`, the first five: `id`, `number`,
  `started_at`, `ended_at`, `end_reason`, `first_message_preview` (120 characters), `linked`,
  and `match` (`browser`, `customer` or `both`), so the screen can say which are "from this
  browser": on a shared computer the same browser can be another person. "All earlier chats"
  is `GET /conversations?related_to=<this conversation's id>`: the same set in the same order,
  in cursor pages of 50.

### 5. Linking

`linkConversation(context, { conversationId, customerId, expectedCustomerId, create? })` behind
`PUT /conversations/{id}/customer`. The caller needs `conversation.link` (question 10) and the
conversation in scope. In one transaction, under the conversation lock (ADR 0014 R12):

| Step | Statement | Refusal |
| --- | --- | --- |
| 1 | The row's `customer_id` must equal `expectedCustomerId` (NULL for a first link) | 409 `already_linked` |
| 2 | With `create { name, email }`: if `findCustomerByEmail` finds someone, refuse; otherwise insert the customer (`role = 'end_user'`, `is_verified = false`) through the ordinary create-user use case | 409 `confirm_match` with that customer's `id` and `name` |
| 3 | Read the target `user` `FOR SHARE`: `role = 'end_user'`, not erased | another workspace's ID or an unknown one: 404; otherwise 422 |
| 4 | Set `customer_id`, `link_method = 'agent_confirmed'`, `linked_at`, `linked_by_id`; with `customerId: null`, clear all four (an unlink) | |
| 5 | Set `transcript_note.customer_id` to the same value for every note of this conversation. The note stays on its ticket, and that ticket's requester does not change: R23 says how erasure and export treat it | |
| 6 | A `customer_linked` or `customer_unlinked` event, an audit row `conversation.linked` or `conversation.unlinked` (IDs only, ADR 0007), the outbox row `conversation.changed` (`what: 'link'`) | |

- **R11.** A link writes one conversation row. The browser's other conversations are unchanged;
  each is linked by the same operation after the agent opens it (CHT-02b).
- **R12.** A link changes no message, no `user` column and nothing a visitor can observe:
  nothing is emitted to `/visitor` and no visitor answer changes.
- **R13.** A link may be made while the conversation is open or after it has ended (F1;
  question 8). After it, staff see the customer's tickets; `email_status` stays `typed` (R2). While the
  conversation is open and `email_status` is not `verified`, the agent app shows a standing
  line, "Not verified: don't share account details", in the panel and above the customer's
  ticket list, whether the chat is linked or only has a suggested match. It is drawn from
  `email_status` and `ended_at` (no new field), is an i18n string, and gets a CHT-02b scenario.
- **R14.** A wrong link is corrected by the same operation with `expectedCustomerId` = the
  customer it is linked to now. Two agents linking at once: the second gets 409 (step 1).
- **R15.** `PATCH /conversations/{id}` (name, email, tags) is the only other writer of
  `visitor_name` and `visitor_email`; it writes a `details_changed` event (field names only).

### 6. The emailed copy (CHT-13)

**The request.** `requestTranscript` behind `POST /widget/conversations/{id}/transcript { email? }`,
with that conversation's visitor JWT, while it is open or within `POST_END_WINDOW_MS` of its
end. Under the conversation lock:

1. `tenant_settings.chat_transcript_email_enabled` (`boolean NOT NULL DEFAULT false`) is false:
   404.
2. `transcript_requested_at` is already set: the same 200 as the first time; nothing changes.
3. The address is, in order: the linked customer's `email` when the link is verified (read from
   `user` by `customer_id`, never by address); the body's `email`, which is also stored as
   `visitor_email` if that is empty; `visitor_email`. None: 422 `email_required`. A body `email`
   must be **one mailbox**: `local@domain`, at most 254 characters, with no display name, angle
   bracket, comma, semicolon, space, CR or LF; anything else is a 422 on that field. It is
   trimmed and lower-cased. The answer never contains an address.
4. Set `transcript_requested_at`, `transcript_email` and `transcript_email_typed` (false only
   when the address came from a verified link). Enqueue `conversation.transcript_requested`
   (`conversation_id`; never a webhook) and, if step 3 stored a new `visitor_email`,
   `conversation.changed` (`what: 'details'`), so the agent's panel reads again and may show a
   suggested match.
5. Answer 200 `{ "requested": true }`.

- **R16 (the request checks no cap).** The request counts nothing and takes no lock on an
  address. Its status, body and statements are the same whatever the address is and however
  many copies that address, that browser or that workspace has had (R7). There is no 429 for a
  cap, and **nothing a visitor credential can read says whether a copy was sent, held back or
  not due**: the visitor's conversation read carries `transcript_requested` (a boolean) and no
  more. Staff reads carry `transcript_requested_at`, `transcript_sent_at` and
  `transcript_suppressed_at`, so an agent can tell a visitor that no copy went.

**The send.** The job `send-transcript` (`apps/worker/src/jobs/email/`) is woken by
`conversation.ended` and by `conversation.transcript_requested` (ADR 0006 A4); its job data is
the outbox event's IDs only. In one transaction it takes the conversation lock, then
`pg_advisory_xact_lock(hashtextextended('transcript:' || tenant_id, 0))` (no other flow takes
that lock, so the order cannot cross), and goes on only if all of these hold: the conversation
has ended; `transcript_requested_at` is set; `first_accepted_at IS NOT NULL`;
`transcript_sent_at IS NULL`; `transcript_suppressed_at IS NULL`. A conversation no agent
accepted gets no copy, whatever its end reason.

- **R17 (the caps count copies sent, not requests).** The job then counts this workspace's
  conversations by `transcript_sent_at`:

  | Cap | Counted | Constant |
  | --- | --- | --- |
  | Per address or browser | `transcript_sent_at` in the last 24 hours and (`transcript_email` = this address or `visitor_id` = this browser) | `TRANSCRIPT_MAX_PER_ADDRESS_PER_DAY = 3` (CHT-13) |
  | Per workspace, typed addresses only | `transcript_sent_at` in the last hour and `transcript_email_typed` | `TRANSCRIPT_MAX_TYPED_PER_WORKSPACE_PER_HOUR = 30` (ADR 0013's security finding M6, restored) |

  At or over either cap: set `transcript_suppressed_at`, send nothing and never retry (a held
  copy is not sent later); count it in the metric `chat_transcript_suppressed_total{cap}`, with
  no address in a label or a log line. A copy to a verified customer's own address is outside
  the workspace cap and inside the per-address cap. Under both caps: set `transcript_sent_at`,
  `COMMIT`, then hand the mail to `sendEmail` (`packages/email`). If the provider refuses it,
  the job sets `transcript_sent_at` back to NULL in a new transaction and BullMQ retries; if
  the process dies in between, that copy is lost. **A copy is sent at most once, never twice.**
- **R17a (what the mail is).** It is built **at send time** from the database: every public
  message with its time, through the visitor mapper of ADR 0014 (which throws on a note): no
  internal note, no AI draft, no other conversation. It is **`text/plain` only**, with no HTML
  part, so nothing a visitor typed is rendered as markup or made into a link by us. The subject
  is a fixed string and no header holds visitor text; `To` is the one validated mailbox. It is
  sent from the workspace's support address and its first line says that someone asked for
  this copy in a chat.
- **R17b (nothing rendered is stored).** The outbox row and the job hold IDs only. The rendered
  mail is kept nowhere of ours: not in `outbox_event`, job data, a log line or a table. If an
  outbound mail log is added later (EML), its row for a copy keeps IDs, status and the
  provider's message ID, never the body. The email provider keeps what it sent for its own
  retention period: the sub-processor notes of the privacy guide must name that period and how
  to shorten it. I could not verify the period.
- **R18.** Its `Reply-To` carries a signed token naming the conversation. A reply is an
  ordinary inbound email (EML-02): a new ticket, `channel = 'email'`, the requester found by
  the sender's address as for any email, plus the `conversation_ticket` row with
  `origin = 'email_reply'` (ADR 0014 R23). The reply does not link the conversation to anyone.

### 7. Retention and deletion (PRV-06)

`purgeConversation(tx, conversationId)` in `packages/services/src/privacy/` is the only code
that deletes a conversation: it releases its files (ADR 0014 R21) and deletes the row; messages,
events, offers, read positions and ticket links go by cascade, and `transcript_note` rows keep
their content with `conversation_id` NULL.

- **R19.** `tenant_settings.conversation_retention_months integer NOT NULL DEFAULT 12 CHECK
  (conversation_retention_months BETWEEN 1 AND 120)`. Only the owner changes it (403 for an
  admin); it cannot be switched off.
- **R20.** The nightly job (`apps/worker/src/jobs/retention/`, one `withTenant` per workspace,
  batches of 500) purges every conversation with `ended_at` older than the setting, and every
  conversation with `customer_id IS NULL` and `ended_at` older than
  `ANONYMOUS_RETENTION_DAYS = 90`, whatever the setting. "Never linked" is read when the job
  runs, so an unlinked conversation follows the 90 days again. It never touches a conversation
  with `ended_at IS NULL`. It writes one audit row per workspace and run with the counts.
- **R21.** `DELETE /conversations/{id}` needs `conversation.delete` (admins and owners), works
  only on an ended conversation (409 otherwise), calls `purgeConversation`, and writes an audit
  row `conversation.deleted` with who, when and the ID. The confirmation text names the tickets
  that keep a copy, from the `tickets` of `GET /conversations/{id}`.
- **R22.** Transcript notes and shared files on tickets follow ticket retention (PRV-03): the
  ticket purge deletes the note, its `transcript_note` row and its shares, then releases files.
- A holder of `conversation.delete` may filter `GET /conversations` by `visitor_email`, to find
  an anonymous visitor's chat named in a request (decision 8d). The match is exact on the
  lower-cased address, never a prefix or a pattern, and each use writes an audit row
  `conversation.searched_by_email` (who and when, not the address), so the filter cannot be
  used as a directory of visitors.

### 8. Erasure (PRV-02a) and export (PRV-01)

- **R23.** `listPersonConversationData(tx, userId)` in `packages/services/src/privacy/` is the
  only code that works out a person's chat data. It returns two sets, because erasing too much
  harms nobody and exporting too much is a disclosure:

  | | The **erasure** set (wide) | The **export** set (narrow) |
  | --- | --- | --- |
  | Conversations | `customer_id` = the user | the same |
  | Transcript notes | `transcript_note.customer_id` = the user, **or** the note's ticket has `requester_id` = the user | `transcript_note.customer_id` = the user only |
  | Files | `attachment` rows with `uploaded_by_visitor` of those conversations, and their shares | the same, for the export set's conversations |
  | Conversations found by address | R26 | never |

  Both sets find a note whose conversation is already deleted. The second way into the
  erasure set is for a chat that was unlinked or linked to someone else after a ticket was
  made from it: the note stays on the first customer's ticket (section 5 step 5), and that
  customer's erasure must still reach the lines in it.
- **R24 (erasure).** For the erasure set, in the erasure job: every personal column of
  ADR 0014 section 2 is cleared as its table says (`visitor_name`, `visitor_email`,
  `transcript_email`, `current_page_url`, `rating_comment`); visitor messages and the visitor's
  lines in transcript notes become `[erased]`; the visitor's files, their shares and objects
  are deleted. Times, end reasons, `agent_id`, the rating choice and the links stay, so reports
  do not change. Counts go to the audit row; no erased value does.
- **R25.** Erasure is refused while one of the person's conversations is open: 409, "End the
  chat first". A link to an erased customer is refused (section 5 step 3), and erasure sets
  `erased_at` before it lists the conversations, so a link either commits first or is refused.
- **R26.** Erasing a customer also erases, the same way and counted separately, every
  **unlinked** conversation of the workspace whose `visitor_email` **or `transcript_email`**
  equals the customer's `email`, compared exactly, both lower-cased (question 11). On a
  conversation linked to **someone else** whose `transcript_email` equals it, only
  `transcript_email` is cleared: the address is this customer's, the chat is not. The address
  is the customer's data whoever typed it.
- **R27 (export).** For the export set, the file holds, for each conversation: `number`,
  `started_at`, `ended_at`, `end_reason`; **every personal column of ADR 0014 section 2**:
  `visitor_name`, `visitor_email`, `transcript_email`, `current_page_url`, `rating_choice` and
  `rating_comment`; the public messages of both sides with sender and time; and the list of
  the visitor's files with 24-hour links. It also holds the export set's transcript notes
  (their entries are public messages). It holds no internal note of a conversation, no
  `visitor_id`, never a conversation found only by address (R26), and never a transcript note
  whose conversation is now unlinked or linked to someone else: sending a stranger's chat to
  the customer would be a disclosure; deleting it is not.
- **The emailed copy** leaves nothing of ours to erase or to purge: nothing rendered is stored
  (R17b), and `transcript_email` goes with the row's other personal columns. What the email
  provider keeps follows the provider's retention, which the privacy guide records.
- An anonymous visitor's request is met by R21 and the 90 days of R20.

### 9. Failure modes

| Failure | Handling |
| --- | --- |
| A stranger types a customer's address | R7: nothing is matched or shown; staff see a suggestion (R9) and decide |
| An agent links the wrong customer | R14, with an audit row for each step; until corrected the chat is in the wrong export (no rule can tell a wrong link from a right one) |
| A chat is unlinked, or linked to someone else, after a ticket was made from it | the transcript note stays on the first customer's ticket. Erasing that customer still blanks the visitor's lines in it (R23, the wide set); only the customer the conversation is linked to now gets the note in an export (the narrow set) |
| A copy went to a customer's address from a chat that typed another address, or that is linked to someone else | R26: the unlinked chat is erased with the customer; on the other, `transcript_email` is cleared |
| The visitor is talked into "please link my account" | the screen keeps `typed` (R2); the link is audited; whether to forbid linking during a chat is question 8 |
| A copy is asked for a third party's address | one per conversation, only after an agent accepted it; at most 3 a day per address or browser and 30 an hour per workspace to typed addresses, counted over copies sent; plain text, public messages only, with a line saying it was asked for in a chat; the requester is never told whether it went (R16 to R17b) |
| Requests on chats nobody answered are used to exhaust a customer's allowance | R17 counts copies sent; a request that sends nothing counts for nothing |
| The copy job runs twice | the second run reads `transcript_sent_at` under the conversation lock and does nothing (R17) |
| The retention job dies mid-run | each batch is its own transaction; the next night continues |
| A ticket still shows a file of a purged conversation | ADR 0014 R21: the share keeps it |
| A customer is erased while their conversation is being linked or is open | R25 |
| Another workspace's customer, conversation or token anywhere above | RLS shows no row (404); the foreign keys carry `tenant_id`; a token of another workspace fails the verifier and its `vid` is not carried forward (R4) |

### 10. Where the code goes

| What | Where | Lane |
| --- | --- | --- |
| `resolveConversationIdentity`, `linkConversation`, `requestTranscript`, the panel read. **The only code that writes `customer_id`, `link_method`, `linked_at`, `linked_by_id`, `visitor_name`, `visitor_email`, `transcript_requested_at`, `transcript_email` or `transcript_email_typed`,** apart from erasure. `transcript_sent_at` and `transcript_suppressed_at` are written only by the copy job | `packages/services/src/chat/` | realtime-dev (security review by path) |
| `purgeConversation`, `listPersonConversationData`, the erasure and export steps | `packages/services/src/privacy/` | backend-dev (security review by path) |
| The retention job; the copy job | `apps/worker/src/jobs/retention/`; `jobs/email/` | backend-dev |
| `findCustomerByEmail` | `packages/services/src/users/` | backend-dev |
| The `vid` and `vid_iat` claims, the minting inside `startConversation`'s credential step, the R4 rule, `VISITOR_REMEMBER_DAYS` | `apps/api/src/auth/` | backend-dev (security review by path) |

### Differences from the PRD, and conflicts not settled here

- **Conflict 1 (security).** CHT-02b and CHT-11 link during a live chat. The security review of
  ADR 0013 (M4) refused that. This ADR follows the PRD and keeps the `typed` label; question 8.
- **Conflict 2.** PRV-05's guide must say why no consent banner is needed. The visitor token of
  a browser that has chatted also remembers that browser for a fixed 90 days or 24 hours from
  its first chat (question 9); a browser that never chats is not remembered at all (R3). I
  could not verify that 90 days stays inside the "strictly necessary" exemption; it needs
  Mohsin's judgement or legal advice. The security reviewer reads the exemption as covering the
  chat the visitor asked for, and probably not showing agents a browser's earlier chats.
- CHT-03 says the visitor token is "bound to tenant_id and chat_id": before a conversation
  exists it has none, and it now carries `vid`.
- The PRD's permissions matrix names no permission for linking or for editing a visitor's
  details; `conversation.link` is proposed (question 10).
- CHT-13's limit is "per email address and per visitor": here per address or per browser,
  counted over copies sent, in one workspace, plus an hourly cap per workspace on typed
  addresses that the PRD does not name (R17).
- **Conflict 3.** CHT-13 "Copies are limited per address" ends "the widget says 'We couldn't
  send a copy this time'". That sentence tells a stranger that an address has already had
  three copies today. The security review asked that no visitor answer reveal a cap, and this
  ADR follows it (R16): the widget shows one line for every accepted request. The PRD scenario
  needs a decision and one changed line; nothing else in the design depends on it.
- PRV-02a confirms by typing the person's email; unchanged. An anonymous visitor has no
  erasure job: their chat is deleted by hand (R21).
- TEN-05's story says the access mode applies "on any channel", and its scenarios do not
  cover chat (question 12; carried from ADR 0013).
- IAM-08 does not say how a portal session reaches the widget; until CHT-02b settles it the
  first row of section 3 has no caller (carried from ADR 0013).

## Consequences

- `user` and every reader of it are unchanged: email matching, rules, SLA and the portal never
  meet a visitor.
- A visitor who never gives an email leaves nothing that outlives 90 days.
- A customer's chat history for agents depends on agents linking chats; unlinked chats are
  found only by browser.
- Cost: no new table beyond ADR 0014's, no new store, one nightly job extended, two audit
  actions and two outbox uses added.
- **G4:** nothing blocks the move. The copy counter is in Postgres, not in process memory.

## How it is tested (fitness checks)

Time is controlled as ADR 0014 section 18 says (T1, T2): a `FakeClock`, never a wait, never a
backdated column. "The two-tenant helper" is in `packages/testing`.

| Check | Story | Fails when |
| --- | --- | --- |
| **Cross-workspace, first to write** (`conversation-identity-leak.integration.test.ts`). "tom@example.com" is a customer in B only: a chat in A with that address shows no `suggested_customer`; linking A's conversation to B's customer is 404 and writes nothing; B's agent linking, deleting, exporting or reading the panel of A's conversation is 404; the copy count in A ignores B's rows; erasing Tom in B leaves A's conversations byte-for-byte unchanged | CHT-02b; PRV-02a and PRV-06 repeat it for their operations | failure 9 |
| **No oracle.** Three starts (a customer's address, an unknown address, none) and three copy requests the same way, and a copy request for an address under its cap and one over it: equal status and body keys, and a statement recorder (a Drizzle query logger in `packages/testing`) shows the same statements in the same order with none reading `user` (R7, R16) | CHT-02b, CHT-13 | failure 2 |
| Verified paths link at once; a typed address links nothing; after an agent's confirmation the conversation is linked, `email_status` is `typed`, a recording `/visitor` socket and every visitor read show no change (R2, R12, R13) | CHT-02b, IAM-08 | failures 1 and 5 |
| A browser with 2 earlier unlinked chats: linking the current one leaves the other two unchanged; the panel says 2; each is linked by its own call. Two links at once: one 200, one 409. A correction moves the conversation and its transcript notes' `customer_id` together (R11, R14) | CHT-02b | failures 3 and 4 |
| **Earlier chats.** A browser with 7 other chats in the caller's scope and 1 outside it, started on different days. Before a link: `count` is 7, `items` are the newest five by `started_at`, each `match: 'browser'`, and nothing of the suggested customer appears. After linking to Tom, who has 2 chats from another browser: `count` is 9, the order is still `started_at` descending then `id`, and those two are `match: 'customer'`. `GET /conversations?related_to=` returns the same 9 in the same order. B's agent: 404 (R10a) | CHT-09 (the panel), CHT-02b (after a link) | the list has no fixed order, shows a suggested customer's chats, or ignores scope |
| Lint (ADR 0014 E1): nothing under `apps/api/src/routes/widget/**` or the `/visitor` gateway imports `findCustomerByEmail`; inside `packages/services/` only the panel read, `linkConversation`, the customer step of `createTicketFromConversation` and the signed-identity branch of `resolveConversationIdentity` do (R7, R9) | CHT-02b | a visitor request can reach the matcher |
| **`vid`** (unit on the credential functions in `apps/api/src/auth/` with the fake clock, and one integration test through bootstrap and start). A bootstrap with no token, and each renewal of it, issues credentials with no `vid` and no `vid_iat`; the first `startConversation` mints both. **A chain:** start on day 0 (`vid` V, `vid_iat` day 0); a bootstrap with the expired token on day 80 carries V and `vid_iat` still day 0; a bootstrap on day 160 carries neither, and the next start gets a `vid` that is not V. With the constant at 1: carried at 23 hours, dropped at 25. An altered token, another workspace's token, a reused token and a new signed identity carry none; no visitor operation returns a conversation for a `vid`; the widget's localStorage holds one key (R3 to R5, PRV-05) | CHT-01 (bootstrap), CHT-02a (minting), CHT-03 (renewal), PRV-05 | failures 5 and 8: a browser is remembered past the fixed time, or before it ever chatted |
| **The copy** (fake clock; the job is called as a function). Off by default: 404. On: one mail after the end, `text/plain`, with the public messages and no note; asked twice: one mail; a body `email` with a display name, two addresses or a line break: 422; an unanswered conversation: none. **Caps count sends:** three copies sent to one address inside 24 hours, then a fourth conversation asks: its request gets the same 200 and body as the first, no mail leaves, `transcript_suppressed_at` is set, and a job run an hour later still sends nothing; three requests on chats nobody answered send nothing and use no allowance, so the next answered chat gets its copy; allowed again 24 hours after the first send. **Workspace cap:** with 30 copies sent to typed addresses in the hour, the 31st typed one is held while a verified customer's copy goes; A's count ignores B's rows. The provider refuses once: `transcript_sent_at` is NULL again and the retry sends one mail. No visitor read or event differs between sent, held and not due. Another conversation's JWT: 403. A reply creates a ticket linked with `origin = 'email_reply'` (R16 to R18) | CHT-13 (EML-02 for the reply) | failure 6: copies in bulk, a cap a stranger can read, or a cap a stranger can use up |
| **Retention** (fake clock). 12 months: a conversation ended 12 months and a day ago is gone with its messages, events, offers and unshared files; one ended 11 months ago stays. Setting 120: an unlinked one ended 91 days ago is gone, a linked one stays. An open one is never touched. A's setting 1 and B's 12: only A's go. The ticket of a purged conversation keeps its note and shared file. 0, 121 and "off" are refused; an admin gets 403; the audit row has the counts (R19, R20, R22) | PRV-06 | failure 7 |
| Delete by hand: an agent 403; an open conversation 409; an admin deletes an ended one, the audit row names it, and the `single-writer` lint rule (ADR 0014 E1) allows a delete of `conversation` only in `purgeConversation`; the `visitor_email` filter matches exactly, refuses a holder of `conversation.read` alone, and writes its audit row (R21) | PRV-06 | a second deleter appears |
| **Erasure.** Tom has 3 linked conversations, one turned into ticket 42 with a file he sent, and one unlinked chat typed his address: his messages and his lines in the transcript note are `[erased]`; `visitor_name`, `visitor_email`, `transcript_email`, the page and the rating comment are NULL; his files and their shares are gone; times, reasons and the rating choice remain; the unlinked chat is erased and counted apart; an open conversation gives 409. **After an unlink or a relink:** a chat linked to Tom becomes ticket 43 (requester Tom) and is then unlinked, and in a second case linked to Priya: erasing Tom still blanks the visitor's lines in the note on ticket 43. **The copy address:** an unlinked chat that typed "x@example.com" and had its copy sent to Tom's address is erased with Tom; a chat linked to Priya whose copy went to Tom's address loses only `transcript_email`. Agents' messages are unchanged throughout (R23 to R26) | PRV-02a | failure 7: erasure misses a place a chat's personal data lands |
| **Erase while linking** (two database connections; the test holds the link's transaction open after step 3's `FOR SHARE`). The erasure waits; when the link commits, the erasure runs and that conversation is erased with the rest. In the other order the erasure commits first and the link's step 3 reads an erased user: 422, nothing linked. In neither order is a conversation left linked to an erased customer with its text intact (R25) | PRV-02a | a link slips past an erasure |
| **Export.** Tom's file holds his linked conversations with `visitor_name`, `visitor_email`, `transcript_email`, the page URL, the rating choice and comment, times and end reason, the public messages, his transcript notes and file links; no conversation note; not the unlinked chat that typed his address; not the note of the chat that was unlinked from him or linked to Priya (Priya's export holds that one); nothing of B. A schema test: every column that ADR 0014 section 2 marks as personal data is either a key of the export schema or in a named exclusion list with a reason (R23, R27) | PRV-01 | the export leaks, or misses a personal column |

**Verified and inferred.** Read: PRD CHT-02, CHT-13, IAM-08, PRV-01, PRV-02, PRV-05, PRV-06;
ADR 0009 section 9; the absence of ADR 0013's columns in `packages/db` (searched). Inferred,
not run: every rule above. Not verified: the legal reading of PRV-05 (conflict 2).

## Follow-ups this decision causes

| What | Story |
| --- | --- |
| The `vid` claim, R4, and the bootstrap answer's `conversation` | CHT-01, CHT-03 |
| `resolveConversationIdentity`; the oracle test | CHT-02a, CHT-02b, IAM-08 |
| `linkConversation`, the panel read, `conversation.link` in the permissions matrix | CHT-02b (PRD PR for the permission) |
| The copy: setting, request, job, `Reply-To` token, inbound link | CHT-13, EML-02 |
| `purgeConversation`, the retention job, delete by hand, the `visitor_email` filter | PRV-06 |
| Erasure and export of conversation data; PRV-02b's note scan also reads conversation notes | PRV-02a, PRV-02b, PRV-01 |
| Audit actions `conversation.linked`, `.unlinked`, `.deleted`, `.retention_ran`, `.searched_by_email` in `auditActions` | the enabler story of ADR 0014 section 17 |
| The setup guide's consent-banner text, after question 9 | docs-writer (PRV-05) |
| The `portal_session` row of section 3 has no caller and so no test: CHT-02b must name how a portal session reaches the widget, then add its leg to the "verified paths" row | CHT-02b (orchestrator refines it) |
| A scenario for the standing "Not verified" line (R13); panel wording that says earlier chats are "from this browser", using `match` (R10a) | CHT-02b; product-designer for the wording |
| The privacy guide says that nightly backups hold erased data until they expire (14 days), and names the email provider's retention for sent copies (R17b) | docs-writer (PRV-02a, PRV-06) |

## Revisit when

- Agents link so rarely that customers' chat history is empty: consider proving the address in
  the chat (a one-time code), never matching.
- A wrong link reaches a customer's export.
- Copies hit the limit for honest visitors, or are reported as spam.
- A regulator or a customer questions the 90-day browser memory.

## Questions Mohsin checks at G0

**Accept together (a sensible default exists):**

1. **A chat visitor is not saved as a customer** until a verified identity, an agent's
   confirmation or an agent creating one. Accept?
2. **A suggested match is shown to agents only, with the customer's name and nothing else,
   until the agent confirms.** Accept?
3. **Linking a chat changes only where it is filed;** no message and no customer detail
   changes, and the visitor sees nothing. Accept?
4. **A wrong link is fixed by linking again,** and every link is in the audit log. Accept?
5. **One emailed copy per chat, public messages only, plain text; at most three a day to one
   address and at most 30 an hour per workspace to addresses nobody has verified.** A visitor
   is not told when a limit holds a copy back; the agent can see it. Accept? (The PRD's line
   "We couldn't send a copy this time" then changes: conflict 3.)
6. **A reply to an emailed copy becomes a new email ticket linked to the chat;** it does not
   link the chat to a customer. Accept?
7. **Exports are narrower than erasure:** a customer's export never includes a chat that only
   typed their address, nor the ticket note of a chat that was later unlinked from them; their
   erasure reaches both. Accept?

**Real choices:**

8. **May an agent link a chat to a customer while the chat is still going?** (A) Yes, as the
   PRD's scenarios read; the screen keeps saying the email was "typed, not verified", and it
   is what lets an agent make a ticket during the chat. Risk: a stranger who talks well gets
   their chat filed under a real customer, and the agent sees that customer's tickets while
   talking to them. (B) Only after the chat has ended: safer, but a ticket for an existing
   customer cannot be made until the chat is over. **Architect's recommendation: A,** because CHT-11 needs it.
   **Security reviewer's view: A is safe only with the standing warning of R13** ("Not
   verified: don't share account details" while the chat is open and the email is unverified),
   because the remaining risk is what the agent says, not what the system shows. What would
   change mine: one wrong link found in a customer's export.
9. **How long is a browser remembered, so agents see "2 earlier chats from this browser"?**
   The identifier is made at a browser's first chat, never on a page view, and ends a fixed
   time later; coming back does not extend it. (A) 90 days from the first chat: an agent sees
   that browser's chats of the last 90 days at most, and on day 91 the browser is a stranger
   again. It is the same number as the rule that deletes unlinked chats. Cost: every browser
   that has chatted holds an identifier for up to 90 days, which needs a sentence in the widget
   and in the customer's privacy notice, and the claim "no consent banner needed" (PRV-05) is
   unproven for it: **I could not verify it.** (B) 24 hours from the first chat: an agent sees
   only chats of the same day ("1 earlier chat" for someone who wrote this morning) and nothing
   the day after. The identifier then does no more than serve the chat the visitor asked for.
   Either is one number and can be changed later without a migration.
   **Architect's recommendation: A, with the legal check of the consent claim a condition of
   G4.** **Security reviewer's view: B unless legal advice backs A;** A is acceptable for demo
   data only. What would change mine: advice that A needs consent.
10. **Who may link a chat to a customer and edit a visitor's details?** (A) Any agent who can
    see the chat. (B) Admins and owners only: safer, slower, and agents could not make tickets
    for existing customers. **Recommended: A.** The PRD's permissions table needs a new line.
11. **Erasing a customer also erases unlinked chats that typed their email address, or had
    their copy sent to it.** (A) Yes: the address is theirs. A chat linked to someone else
    that only sent its copy to the address loses that address and nothing more. (B) No: only
    chats linked to them; the others go within 90 days anyway. **Architect's recommendation:
    A. Security reviewer's view: A, with the copy address included** (it is, R26).
12. **What does the "Restricted" access mode mean for chat?** TEN-05's story says the mode
    applies "on any channel"; its scenarios cover email, the portal and the web form, not chat.
    (A) Chat stays open to anyone; only "Closed" needs a verified identity. The admin screen
    must then say that chat is not covered by Restricted. (B) Restricted also applies to chat:
    a visitor needs a verified identity, or a typed email whose domain is on the allow list.
    The check reads only the typed address and the lists; it never asks whether the address is
    a customer (R7), so it tells a stranger nothing. A visitor who does not pass sees the
    offline form. **Architect's recommendation: A,** the smaller change. **Security reviewer's
    view: leans B,** because it matches the PRD's "any channel" and the web form already holds
    back typed addresses under Restricted. CHT-02a cannot finish its access-mode test until
    this is answered.
