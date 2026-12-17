# ADR 0014: A conversation is its own record with its own messages and two gapless numbers; a ticket is made from it only by an explicit step, and a chat message never touches a ticket

- Status: Proposed. Accepted when Mohsin signs gate G0.
- Deciders: Mohsin, on the architect's recommendation. Needs security review (CLAUDE.md rule 5:
  schema, RLS, personal data, uploads).
- Story: ARCH-05 (#212). Builds on ADR 0002 (tenancy, RLS), ADR 0003 (IDs, per-workspace
  numbers), ADR 0004 (files), ADR 0006 (outbox), ADR 0008 (contract) and ADR 0009 (rooms).
  Its twins are ADR 0015 (routing, ending, timers, the inbox) and ADR 0016 (who the visitor is,
  retention, erasure, export, the emailed copy).
- **Supersedes ADR 0010 sections 1, 2, 3, 10, 11 and 12, its "Differences", its fitness table
  and its G0 questions.** ADR 0010 sections 4 to 9 (the acknowledgement, the two delivery paths,
  the client, the outbox split, the publishers, the adapter stream) stand, read with the
  substitutions of section 12 here.
- Longer than one page on purpose: it is the brief for CHT-02a, CHT-05a, CHT-05b, CHT-06,
  CHT-09, CHT-11, CHT-12 and the data side of WS-09.
- **Corrected 17 Dec 2026 (ARCH-08):** R21 only, with the three lines that depend on it (the
  section 16 row, the "Files" check row and the CHT-06 story row). `releaseAttachments` marks
  a file and starts its delete; the object and the row are deleted by the two jobs of ADR 0006
  J5, each through one function.

## Context

Mohsin decided on 10 Dec 2026 that live chat is a separate product made of conversations (PRD
section 8; `docs/planning/chat-redesign-decisions.md` on `plan/P0`). ADR 0010 stored a chat
message as a `comment` on a ticket, numbered under the ticket's lock, with one `ticket_event`
per message. None of that survives: a conversation has no ticket until an agent makes one
(CHT-11). Seven failures to prevent:

1. A chat message, a chat event or a chat timer changes a ticket, starts an SLA clock or fires
   a trigger (decisions 6a and 6b).
2. A message is acknowledged and lost, stored twice, or shown in different orders (ADR 0010's
   failures 1 to 3, which still apply).
3. An internal note reaches a visitor, or a visitor can count notes (ADR 0010's failure 5).
4. A colleague who is only reading a chat sends the visitor a message (WS-09).
5. A ticket made from a chat shows the customer the transcript note, or a file is stored twice,
   or a file is deleted while a ticket still shows it (CHT-11, PRV-06).
6. A row of one workspace is read or written from another.
7. Text a visitor typed is copied somewhere erasure does not reach.

**Findings that shaped the decision** (read on `origin/main` at `843cbbb`, 10 Dec 2026):

- **F1.** `0005_chat.sql` creates `chat_session` with `ticket_id NOT NULL` and
  `UNIQUE (tenant_id, ticket_id)`. `0004_tickets.sql` gives `comment` the columns `chat_seq` and
  `client_msg_id` with two unique keys per ticket. No application code writes any of them yet.
- **F2.** `attachment` (`0004`) has `comment_id`, `article_id` and
  `CHECK (num_nonnulls(comment_id, article_id) <= 1)`, and no `ON DELETE` action on purpose: the
  row is the only way to a stored file (ADR 0004 rule 7).
- **F3.** `packages/api-spec` publishes ten chat operations under `/chat/sessions/**` and
  `/widget/sessions`, and four outbox events named `chat.*`. PRD section 15 now names the events
  `conversation.*` and the staff resource `/conversations`.
- **F4.** ADR 0010's security finding M1 rested on one fact: the staff and the visitor chat
  rooms had the same name in two namespaces.

**Forecast.** Prevents the seven failures above. Cost to change later: "a visitor's message is
not a comment and a visitor is not a `user` row" is a **one-way door** once real people chat
(G4); "the visitor's number counts public messages only" and "the acknowledgement means
committed" are one-way doors once clients ship; table, event and room names are expensive once
P2 stories merge; every number is a named constant and cheap. Revisit on the signals under
"Revisit when".

## Options

**Where a conversation and its messages live**

| Option | For | Against |
| --- | --- | --- |
| A. New tables `conversation` and `conversation_message`; nothing on `ticket` or `comment` (chosen) | Failure 1 is impossible by construction: no ticket row exists to change. Retention and erasure of chats are plain deletes and updates on their own tables. | New tables, a new migration, and the merged groundwork (F1, F3) is replaced. |
| B. Keep `chat_session` and `comment`, make `ticket_id` nullable | Smallest migration. | A `comment` needs a ticket; rules, SLA and history code read `comment` and would each need an "unless it is a chat" check. One missed check is failure 1. |
| C. A hidden ticket per conversation | No schema change. | It is the model Mohsin replaced. Reports, retention and ticket numbers all count the hidden ticket. |

**How staff order notes and events among messages**

| Option | For | Against |
| --- | --- | --- |
| A. Two numbers per conversation: `seq` for public messages (what the visitor sees) and `staff_seq` for every entry staff see (chosen) | Both sides get a gapless order they can heal by number. A colleague's unread count is one comparison. | Two counters, raised under one row lock. |
| B. One number for public messages; notes placed by time (ADR 0010) | One counter. | A staff client cannot notice a missed note, and "read after time T" can skip a row that committed late. |
| C. One number for everything | Simplest. | The visitor sees holes where notes are (failure 3). |

**How a ticket keeps the transcript**

| Option | For | Against |
| --- | --- | --- |
| A. One internal `comment` of kind `transcript`, whose content is a structured copy in `transcript_note` (chosen) | The ticket keeps it after the conversation is deleted (PRV-06). Erasure can blank one person's lines (PRV-02a). | A second copy of message text that erasure and export must cover. |
| B. A link only; the ticket shows the live conversation | No copy. | The ticket loses the transcript when the conversation is deleted, which PRV-06 forbids. |
| C. Rendered text in `comment.body_md` | No new table. | Erasure cannot blank one sender's lines in free text. |

**How a file is shared with a ticket**

| Option | For | Against |
| --- | --- | --- |
| A. One `attachment` row per stored file; `attachment_share` rows say which transcript notes also show it; one function releases files (chosen) | Stored once. "Kept while any side needs it" is one query. | Deleting a file is no longer "delete the owner's rows". |
| B. Copy the object | Each side owns its file. | Stored twice, which CHT-11 forbids, and twice the storage bill. |
| C. Two `attachment` rows with one `storage_key` | No new table. | `UNIQUE (tenant_id, storage_key)` forbids it, rightly: nobody knows when to delete the object. |

## Decision

Rules are numbered R1, R2 and so on; a test can check each. "Conversation" is the record;
"chat" is the word in the UI and in socket event names.

### 1. Names

| ADR 0009 to 0013 said | Now |
| --- | --- |
| table `chat_session`, key `chat_session_id` | table `conversation`, key `conversation_id` |
| `comment.chat_seq`, `comment.client_msg_id`, `chat_session.last_seq` | `conversation_message.seq`, `.client_msg_id`, `conversation.last_seq` |
| table `chat_offer` | table `conversation_offer` (ADR 0015) |
| `chat_session.state`, `ticket.assignee_id`, `ticket.group_id` of the chat's ticket | no state column; `conversation.ended_at`, `conversation.agent_id`, `conversation.group_id` (ADR 0015) |
| outbox events `chat.*` | `conversation.*` (section 13) |
| rooms `t:<tenant>:chat:<chat_session_id>` in both namespaces | `t:<tenant>:conversation:<id>:staff` in `/staff`, `t:<tenant>:conversation:<id>:visitor` in `/visitor` (ADR 0009 amendment) |
| REST `/chat/sessions/**`, `/chat/offers`, `/chat/queue` | `/widget/conversations/**` (visitor), `/conversations/**`, `/conversation_offers`, `/inbox/chats` (staff) (section 14) |
| socket events `chat:send`, `chat:message`, `chat:sync`, `chat:typing`, `chat:seen`, `chat:agent_joined`, `chat:ended`, `chat:requeued`, `chat:offer`, `chat:offer_closed`, `chat:visitor_presence` | **unchanged names**; the key `chat_session_id` becomes `conversation_id` and `ticket_id` is removed |
| `sendChatMessage`, `insertChatMessage` | `sendConversationMessage`, `insertConversationMessage` |

- **R1.** No table, column, event, operation or room named above on the left exists after the
  follow-up migration and contract change of section 17.
- **R2.** `ticket`, `comment`, `ticket_event`, `ticket_metrics` and `ticket_sla_timer` are
  written by a chat flow in exactly three places, each of which **creates** a ticket through
  the ordinary create-ticket use case: the conversion of section 9 (CHT-11), and the two use
  cases of R23, the offline form after a missed chat (CHT-08; ADR 0015 R17) and the reply to an
  emailed copy (EML-02; ADR 0016 R18). No chat flow changes a ticket that already exists, and
  a message, a note, a transfer, an end and a rating write none of these tables (R10).

### 2. Tables

Every table below has `tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE`, a
primary key that starts with `tenant_id`, foreign keys that carry `tenant_id`, an index that
leads with `tenant_id`, and the ADR 0002 policy, in raw SQL, in the form the merged migrations
use. The sketch for `conversation`; the other tables repeat it with their own names:

```sql
-- conversation: one live chat between a website visitor and the team (CHT-02). Holds who has
-- it, why it ended and what the visitor typed about themselves. Isolation by tenant (ADR 0002).
ALTER TABLE conversation ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversation FORCE ROW LEVEL SECURITY;
-- Protects every visitor's chat: a session reads and writes only rows of the tenant in
-- app.tenant_id; unset or '' matches no row (fails closed).
CREATE POLICY conversation_tenant_isolation ON conversation
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
```

**`conversation`** (replaces `chat_session`)

| Columns | Rule |
| --- | --- |
| `id uuid DEFAULT uuidv7()`, `number integer NOT NULL` | `UNIQUE (tenant_id, number)`; the number comes from `conversation_counter` exactly as a ticket's does (ADR 0003: `integer`, as `ticket.number`). An unnamed visitor is shown as "Visitor" and this number. |
| `visitor_id uuid NOT NULL` | The browser (ADR 0016). Not a foreign key: there is no visitor table. Index `(tenant_id, visitor_id)`. |
| `customer_id`, `link_method`, `linked_at`, `linked_by_id` | The linked customer (`user`), or NULL: ADR 0016. |
| `visitor_name text`, `visitor_email text` | What the visitor typed or an agent entered. `CHECK (visitor_email = lower(visitor_email))`, at most 200 and 254 characters. A claim, never matched on a visitor's request (ADR 0016). |
| `current_page_url text`, `current_page_at` | The page the widget last loaded on: origin and path only, never the query string or fragment; at most 2,000 characters. Accepted only when it parses as an `http` or `https` URL with no userinfo whose origin equals the request's `page_origin` (which has passed the allowed-domain check); anything else is stored as NULL and the bootstrap still succeeds. The agent app shows it as text with a separate link, never as an anchor built from the raw value. |
| `tags text[] NOT NULL DEFAULT '{}'` | Copied to a ticket at conversion (CHT-11). |
| `group_id`, `agent_id`, `previous_agent_id`, `waiting_since`, `first_accepted_at`, `ended_at`, `end_reason`, `ended_by_id` | Routing and ending: ADR 0015. |
| `started_at timestamptz NOT NULL DEFAULT now()` | The time of the first message: `startConversation` passes `$now` (T1, section 18); the default is for seeds only. |
| `last_seq integer NOT NULL DEFAULT 0`, `last_staff_seq integer NOT NULL DEFAULT 0` | The two counters (section 4). |
| `last_visitor_message_at`, `last_agent_message_at`, `oldest_unanswered_at` | Set by the write of section 5. `last_agent_message_at` is the last public message **of the agent who has the conversation now**: `requeueConversation` sets it to NULL, so it stays NULL until the next agent writes (ADR 0015 R19). It drives the silence end and nothing else; `oldest_unanswered_at` drives the reminder and nothing else (ADR 0015 R20). No order and no other read uses either. |
| `visitor_seen_seq`, `staff_seen_seq integer NOT NULL DEFAULT 0` | `chat:seen` (ADR 0010 section 7). |
| `visitor_token_hash`, `visitor_token_generation`, `visitor_token_rotated_at`, `visitor_token_grace_used`, `credentials_ended_at` | ADR 0009 section 9, unchanged. `UNIQUE (tenant_id, visitor_token_hash)`. |
| `visitor_send_window_started_at`, `visitor_send_count integer NOT NULL DEFAULT 0` | ADR 0010 section 9, unchanged. |
| `rating_choice`, `rating_comment`, `rated_at` | Section 10. |
| `transcript_requested_at`, `transcript_email`, `transcript_email_typed boolean`, `transcript_sent_at`, `transcript_suppressed_at` | ADR 0016 section 6. `CHECK (transcript_sent_at IS NULL OR transcript_suppressed_at IS NULL)`; index `(tenant_id, transcript_sent_at) WHERE transcript_sent_at IS NOT NULL` for the caps. |

**`conversation_message`**: a public message or an internal note.

| Columns | Rule |
| --- | --- |
| `id`, `conversation_id` | Foreign key to `conversation` `ON DELETE CASCADE`. |
| `staff_seq integer NOT NULL`, `seq integer` | `UNIQUE (tenant_id, conversation_id, staff_seq)`, `UNIQUE (tenant_id, conversation_id, seq)`. |
| `public boolean NOT NULL` | `CHECK ((seq IS NOT NULL) = public)`. |
| `sender text NOT NULL`, `author_id uuid` | `sender IN ('visitor', 'agent', 'system')`; `CHECK ((sender = 'agent') = (author_id IS NOT NULL))`; `CHECK (sender <> 'visitor' OR public)`. `author_id` is a staff `user`. |
| `client_msg_id uuid` | `UNIQUE (tenant_id, conversation_id, client_msg_id)`; `CHECK (sender = 'system' OR client_msg_id IS NOT NULL)`. |
| `body text NOT NULL`, `redacted_at`, `created_at` | Plain text, `CHECK (char_length(body) <= 10000)` (CHT-05b). No HTML and no Markdown is stored. |

**`conversation_event`**: what happened to the conversation, for the thread and for reports.
Append-only: it joins `APPEND_ONLY_TABLES` (ADR 0006 section 2) and goes only with its
conversation (cascade).

| Columns | Rule |
| --- | --- |
| `id`, `conversation_id`, `staff_seq integer NOT NULL` | `staff_seq` is unique per conversation **across this table and `conversation_message`**: both take it from `last_staff_seq` under the row lock. |
| `type text NOT NULL` | `started`, `agent_joined`, `requeued`, `customer_linked`, `customer_unlinked`, `details_changed`, `ticket_created`, `ended`, `rated`. |
| `source text NOT NULL`, `actor_id uuid` | The vocabulary of `ticket_event.source` (ADR 0006): `agent`, `end_user`, `system`. `actor_id` is a staff user or NULL; a visitor has no user row. |
| `payload jsonb NOT NULL DEFAULT '{}'`, `created_at` | A closed schema per type in `@helpdesk/api-spec/events`: IDs, enum values and timestamps only. No name, address or text can be written, so erasure never edits this table. |

**`conversation_ticket`**: the link, both ways.

| Columns | Rule |
| --- | --- |
| `conversation_id`, `ticket_id`, `conversation_number integer NOT NULL` | Primary key `(tenant_id, conversation_id, ticket_id)`; `UNIQUE (tenant_id, ticket_id)`: a ticket comes from at most one conversation. Both foreign keys `ON DELETE CASCADE`: the link goes when either side is deleted for good. `conversation_number` is copied from `conversation.number` at insert and never changes (a number is never reused or edited), so a ticket read needs no `conversation` row (R13). |
| `origin text NOT NULL` | `agent` (CHT-11), `offline_message` (CHT-04b), `email_reply` (CHT-11 "A reply to a chat email"). |
| `transcript_comment_id uuid`, `created_by_id uuid`, `created_at` | The transcript note on that ticket; NULL when `origin` is not `agent` (question 4). |

**`transcript_note`**: the content of one transcript note.

| Columns | Rule |
| --- | --- |
| `comment_id` | Primary key `(tenant_id, comment_id)`; foreign key to `comment` `ON DELETE CASCADE`. |
| `ticket_id`, `conversation_id` | `conversation_id` is `ON DELETE SET NULL (conversation_id)`: the note outlives the conversation (PRV-06). |
| `customer_id uuid` | The conversation's linked customer, copied at conversion and kept in step by `linkConversation` (ADR 0016 section 5). It is how erasure and export find a note whose conversation is gone; erasure also finds a note by its ticket's requester (ADR 0016 R23). |
| `through_seq integer NOT NULL` | The last `seq` copied. |
| `entries jsonb NOT NULL` | An array of `{ seq, sender, author_id, sent_at, body, attachment_ids }`, **public messages only**. |

`comment` gains `kind text NOT NULL DEFAULT 'comment' CHECK (kind IN ('comment', 'transcript'))`
and `CHECK (kind <> 'transcript' OR NOT public)`.

**`conversation_read`**: `conversation_id`, `user_id`, `last_read_staff_seq integer NOT NULL`,
`updated_at`; primary key `(tenant_id, conversation_id, user_id)`; cascade from both parents.

**`conversation_counter`**: `tenant_id` (primary key), `last_number integer NOT NULL CHECK (last_number >= 1)`. Filled by
`next_conversation_number()`, a copy of `next_ticket_number()` (ADR 0003).

**`attachment`** gains `conversation_id uuid` (set at upload) and `conversation_message_id uuid`
(set when the message is sent), both foreign keys **with no `ON DELETE` action**, and its check
becomes `num_nonnulls(comment_id, article_id, conversation_id) <= 1`. It also gains
`uploaded_by_visitor boolean NOT NULL DEFAULT false` with
`CHECK (NOT uploaded_by_visitor OR uploader_id IS NULL)`: the visitor's upload operation sets it
to true (a visitor has no `user` row), and a staff upload sets the existing `uploader_id` to
the caller. Together they say who uploaded a file; step 7 of section 5 and R22 read them.

**`attachment_share`**: `attachment_id`, `comment_id`, `created_at`; primary key
`(tenant_id, attachment_id, comment_id)`; no `ON DELETE` action on either foreign key.

**Personal data, column by column**

| Column | Kept until | Erasure (PRV-02a, ADR 0016 section 8) |
| --- | --- | --- |
| `conversation.visitor_name`, `visitor_email`, `transcript_email`, `current_page_url`, `rating_comment` | the conversation is deleted (retention, the 90-day rule or by hand: ADR 0016 section 7) | set to NULL |
| `conversation_message.body` where `sender = 'visitor'` | the same | `'[erased]'`, `redacted_at = $now` |
| `conversation_message.body` of agents and notes | the same | kept; PRV-02b's flagging of notes that name the person covers them |
| `transcript_note.entries[].body` where `sender` is `visitor` | the ticket is deleted (PRV-03) | `'[erased]'` in place |
| Files the visitor sent (`attachment` with `uploaded_by_visitor` and this `conversation_id`, and their `attachment_share` rows) | no conversation and no share needs them (R21) | object and rows deleted, shares included |
| `conversation.visitor_id`, `conversation_read`, `conversation_event`, `conversation_ticket` | the conversation is deleted | not personal data on their own; not edited |

### 3. What a conversation's state is

There is no status column (decision 10a). Three facts are read from the row:

- **R3.** *Open* means `ended_at IS NULL`. *Waiting* means open and `agent_id IS NULL`. *With an
  agent* means open and `agent_id IS NOT NULL`. Two CHECK constraints:
  `(ended_at IS NULL) = (end_reason IS NULL)` and
  `(waiting_since IS NOT NULL) = (ended_at IS NULL AND agent_id IS NULL)`.
- **R4.** An ended conversation never opens again: no statement sets `ended_at` back to NULL
  (CHT-03 "A finished chat does not resume"; decision 5b).

### 4. The two numbers

- **R5.** `seq` is a public message's position: 1, 2, 3, no gaps, in commit order. A note has
  `seq` NULL. The visitor's side orders, heals and reads by `seq` only.
- **R6.** `staff_seq` is the position of every entry staff see (public messages, notes and
  `conversation_event` rows): 1, 2, 3, no gaps, in commit order. Staff clients order, heal and
  keep their read position by `staff_seq` only.
- **R7.** Both are given by one statement inside the write transaction, which also takes the
  conversation's row lock:
  `UPDATE conversation SET last_staff_seq = last_staff_seq + 1, last_seq = last_seq + $public::int, ... WHERE id = $1 RETURNING ...`.
  A rollback undoes both. When number n is committed, every lower number is committed.
- **R8.** Nothing sent to `/visitor`, and no answer to a visitor credential, carries
  `staff_seq`, `last_staff_seq` or a note. A visitor cannot count notes.

### 5. The write, in one transaction

`sendConversationMessage(context, { conversationId, clientMsgId, body, attachmentIds, public })`
in `packages/services/src/chat/`. Both gateways, the visitor's REST send and the staff note
operation call it. Inside one `withTenant`, in this order:

| Step | Statement | Refusal |
| --- | --- | --- |
| 1 | `SELECT ... FROM conversation WHERE id = $1 FOR NO KEY UPDATE` | no row (another workspace's ID, an unknown ID): `not_found` |
| 2 | Check the caller (section 8) | `forbidden`, or `not_found` when the conversation is outside the caller's scope |
| 3 | Look for a message with this `(conversation_id, client_msg_id)`. Same sender: return it, write nothing, `duplicate: true`. Another sender: `conflict` | |
| 4 | Visitor sends only: the per-conversation send limit (ADR 0010 section 9) | `rate_limited` |
| 5 | `ended_at IS NULL` | `chat_closed` |
| 6 | The `UPDATE` of R7, which also sets: for a visitor message `last_visitor_message_at = $now` and `oldest_unanswered_at = coalesce(oldest_unanswered_at, $now)`; for an agent's public message `last_agent_message_at = $now` and `oldest_unanswered_at = NULL` (`$now`: T1, section 18); for a note neither | |
| 7 | `insertConversationMessage`; then one `UPDATE attachment SET conversation_message_id = $message WHERE id = ANY($ids) AND conversation_id = $1 AND conversation_message_id IS NULL AND <the caller uploaded it>`, where "the caller uploaded it" is `uploaded_by_visitor` for a visitor credential and `uploader_id = $caller` for staff. It must change exactly as many rows as IDs were named | any other count: `invalid`, the transaction rolls back, nothing is stored. The answer is the same whichever condition failed: another conversation's file, a file already on a message, **someone else's upload**, an unknown ID |
| 8 | `enqueueOutboxEvent(tx, { type: 'conversation.message_created', payload: { conversation_id, message_id, staff_seq, seq, public } })` | |
| 9 | `COMMIT` | failure: `unavailable`, nothing emitted |

- **R9.** "Same sender" in step 3 is `sender = 'visitor'` for a visitor credential and
  `author_id =` the caller for staff. The first write wins whatever body a retry carries.
- **R10.** A message writes no `ticket_event`, no `comment` and exactly one outbox row.
- **R11.** The use case returns after `COMMIT` and never touches a socket, Valkey or BullMQ.
  The acknowledgement and both delivery paths are ADR 0010 sections 4 and 5.

### 6. The lock order

- **R12.** Every chat use case locks **the conversation row first** (`FOR NO KEY UPDATE`), then
  reads everything again. Offer rows are read and written only under it. The agent slot lock of
  ADR 0015 is last. One conversation per transaction.
- **R13.** No use case holds a ticket lock and then takes a conversation lock. The conversion
  (section 9) locks the conversation and then *creates* its ticket; ticket use cases never read
  or lock a `conversation` row. A ticket read takes its `conversation` field (`id`, `number`)
  from `conversation_ticket` alone, which stores `conversation_number` for that purpose.
  ADR 0006's "the ticket row before any `chat_session` row" is replaced by this rule (ADR 0006
  amendment).
- **R13a (scope of that field).** Every staff reader of the ticket gets `conversation`
  (`id`, `number`), whatever their scope for conversations: it says a chat existed, which the
  transcript note on the same ticket already shows. Opening the conversation applies ADR 0015
  R22, so a reader outside its scope gets 404 there. `/requests` never returns the field. Once
  the conversation is deleted the link row is gone and the field is null.

### 7. Starting a conversation

`startConversation` behind `POST /widget/conversations` (CHT-02a), with the bootstrap JWT, after
the checks and rate limits of ADR 0008 section 14. One transaction: the number, the
`conversation` row (waiting, `group_id` per ADR 0015 section 3, `visitor_id` and identity per
ADR 0016), a `started` event (`staff_seq` 1), the first message (`seq` 1, `staff_seq` 2) through
`insertConversationMessage`, and the outbox rows `conversation.started` and
`conversation.message_created`.

- **R14.** Starting a conversation creates no ticket and no `user` row (CHT-02a).
- **R15.** The pre-chat form is a workspace setting, off by default
  (`tenant_settings.chat_prechat_enabled`, `chat_prechat_name` and `chat_prechat_email`, each
  `off`, `optional` or `required`). The request schema makes `name` and `email` optional; a
  field the settings require and the body lacks is a 422 on that field, and nothing is stored.
  The first message is always required.
- `current_page_url` is written by `startConversation` and by the bootstrap that resumes a
  conversation, in the statement that rotates its token (ADR 0009 section 9). When the value
  changed, that bootstrap enqueues `conversation.changed` (`what: 'page'`). A site that changes
  its address without loading a page is not followed in the MVP.

### 8. Who may write what

| Caller | Public message | Internal note |
| --- | --- | --- |
| The visitor (the JWT's conversation; any other ID is `not_found`, ADR 0009 section 5) | yes, while open | never |
| The agent who has it (`conversation.agent_id =` caller) | yes, over the socket only (question 8 of this ADR, which carries ADR 0010's question 8) | yes |
| Any other staff member with `conversation.note` and the conversation in scope (ADR 0015 section 11) | **no: `forbidden` with reason `not_assigned`** ("Lee has this chat") | yes, while the conversation is open (waiting included) |
| Anyone, once it has ended | `chat_closed` | `chat_closed` (question 5) |

- **R16.** The check is in the use case, under the row lock, so a transfer and a send cannot
  cross: a message is accepted only from whoever has the chat at the commit.
- **R17.** A note is written through `POST /conversations/{id}/notes` (REST, staff). It reaches
  staff as `chat:sync` and a read, never as a socket payload (section 13).

### 9. Turning a conversation into a ticket (CHT-11)

`createTicketFromConversation(context, { conversationId, subject, customer })` behind
`POST /conversations/{id}/tickets`, with an `Idempotency-Key`. The caller needs
`conversation.ticket_create` and the conversation in scope; it may be open or ended, and need
not be the caller's own (question 6). One transaction:

1. Lock the conversation (R12).
2. Resolve the requester through ADR 0016 section 5: the linked customer, or a customer the
   agent has confirmed or created in this request. No customer: 422 `customer_required`. An
   existing customer with that address the agent has not confirmed: 409 `confirm_match`.
3. Create the ticket with the ordinary create-ticket use case: `channel = 'chat'`, requester
   from step 2, assignee the caller, tags copied from the conversation. Its first `ticket_event`
   has source `agent`, the caller as actor, and a new closed payload key
   `created_from: { conversation_id }`.
4. Insert the transcript note: a `comment` with `kind = 'transcript'`, `public = false`, the
   caller as author, and its `transcript_note` row holding every public message up to
   `last_seq`. Insert one `attachment_share` per attachment of those messages.
5. Insert the `conversation_ticket` row (`origin = 'agent'`), a `ticket_created` event, and the
   outbox rows `conversation.ticket_created` plus whatever the ticket use case raises.

- **R18.** A conversion never changes `agent_id`, `ended_at` or any message: the chat continues.
- **R19.** One conversation may have any number of tickets; each has its own note. No operation
  turns a ticket into a conversation: the path does not exist (404).
- **R20.** A transcript note is never public, never editable and never sent: no operation
  updates a `comment` of kind `transcript`; the portal and outbound email read `public` comments
  only; `/requests` never returns it. Its content is the public messages only, so a chat's
  internal notes are never copied into a ticket.
- **R21.** The delete of a stored file is started only by `releaseAttachments(tx, ...)` in
  `packages/services/src/storage/`, and only when no owner (`comment_id`, `article_id`,
  `conversation_id`) and no `attachment_share` remains. (Corrected 17 Dec 2026, ARCH-08, to
  say what ADR 0006 J5 says: this read "A stored file is deleted only by
  `releaseAttachments(tx, ...)`", which put the store's delete inside a transaction.)
  `releaseAttachments` deletes nothing itself. In the caller's transaction it marks the row,
  sets the row's owner columns and `conversation_message_id` to NULL (the row outlives the
  owner being deleted until the jobs have run, and these foreign keys have no `ON DELETE`
  action) and raises the outbox event of J5. From
  that commit the file can be neither downloaded nor attached: a download is 404 (R22). The
  object and then the row are deleted by J5's two jobs, through `deleteStoredObjects` and
  `deleteReleasedAttachments` in the same folder. Deleting a conversation sets
  `conversation_id` and `conversation_message_id` to NULL on files that still have a share and
  releases the rest. Purging a ticket deletes its shares, then releases files left with none.
- **R22.** Who may download a conversation's file. Every refusal is a 404 with the body an
  unknown ID gets, whichever condition failed:

  | Caller | Allowed when all of these hold |
  | --- | --- |
  | Staff, through the conversation | `conversation.read`; the conversation in scope; `scan_status = 'clean'`. A note's file is included |
  | Staff, through the ticket | an `attachment_share` joins the file to a transcript note of a ticket they may read; `scan_status = 'clean'` |
  | The visitor, `GET /widget/conversations/{id}/attachments/{attachment_id}/download` (CHT-06) | the conversation in the path is the JWT's and is open; `attachment.conversation_id` is that conversation; **`attachment.conversation_message_id` points at a message with `public = true`**; `scan_status = 'clean'`. So a note's file, a file uploaded and not yet sent, and another conversation's file are all 404 |
  | The portal | never |

  A visitor is never told a note's attachment ID either: the visitor's message list and
  `chat:message` are built by the visitor mapper, which maps public messages only (R31).
- **R23.** Tickets with `origin` `offline_message` (CHT-04b) and `email_reply` (CHT-11) are made
  by their own use cases (CHT-08, EML-02); each inserts the `conversation_ticket` row in the
  transaction that creates the ticket. The ticket's first event has source `end_user`.

### 10. Rating (CHT-12)

`rateConversation` behind `POST /widget/conversations/{id}/rating`, with the visitor JWT of that
conversation.

- **R24.** One statement decides: `UPDATE conversation SET rating_choice = $1, rating_comment = $2, rated_at = $now WHERE id = $3 AND rating_choice IS NULL AND ended_at IS NOT NULL AND end_reason IN ('agent_ended', 'visitor_ended', 'silence') AND first_accepted_at IS NOT NULL AND ended_at > $window_start`, where `$window_start` is `$now - POST_END_WINDOW_MS`, worked out by the use case (T1).
  No row changed and a rating exists: 409. No row changed otherwise: 422.
- **R25.** `rating_choice IN ('great', 'okay', 'not_good')`;
  `CHECK (char_length(rating_comment) <= 500)`; `tenant_settings.chat_rating_enabled boolean NOT
  NULL DEFAULT true`, and the operation is 404 when it is false.
- **R26.** The credited agent is `conversation.agent_id`, which no statement changes after the
  end (ADR 0015 R2). A rating writes a `rated` event and the outbox row `conversation.rated`
  and nothing else: no ticket and no other conversation column changes.
- **R27.** The comment is never logged, never in an outbox or event payload, and never sent to
  a webhook.

### 11. Read position and unread counts

- **R28.** `PUT /conversations/{id}/read { staff_seq }` upserts `conversation_read` with
  `greatest(last_read_staff_seq, least($1, last_staff_seq))`. It takes no conversation lock and
  raises no event.
- **R29.** An agent's unread count for a conversation is the number of `conversation_message`
  rows with `staff_seq` above their `last_read_staff_seq` (0 when no row) and not written by
  them. Events do not count. The count is per agent and survives a reload.

### 12. What stands from ADR 0010, and how to read it

| ADR 0010 section | Stands? | Read it with |
| --- | --- | --- |
| 1 The number, 2 The write, 3 The client message ID | **Superseded** by sections 4, 5 and R9 here | |
| 4 The acknowledgement | Stands | `{ ok, duplicate, message }` in both namespaces; one more error code, `forbidden` with `reason: 'not_assigned'` |
| 5 Fan-out | Stands | the two room names of section 1; `chat:sync` carries `{ conversation_id, last_seq }` to `/visitor` and `{ conversation_id, last_seq, last_staff_seq }` to `/staff` |
| 6 The client | Stands | the visitor reads `GET /widget/conversations/{id}/messages?after_seq=`; staff hold `lastStaffSeq` and read `GET /conversations/{id}/messages?after_staff_seq=` and `GET /conversations/{id}/events?after_staff_seq=`; "read the chat session" is `GET /widget/conversations/{id}` or `GET /conversations/{id}`. The client library reports two separate facts to the UI: `connected` (the socket is up) and `caught_up` (true once the reads that follow a connect have finished) |
| 7 The outbox split | Stands | event names of section 13; `chat:seen` updates `conversation` and writes no event of any kind |
| 8 Publishers, the `realtime` queue, the kick | Stands | `kind: 'visitor_chat'` disconnects `t:<tenant>:conversation:<id>:visitor` |
| 9 The adapter stream, the realtime Valkey, the four limits | Stands | "under the ticket lock" is "under the conversation lock"; the lease member is `<conversation_id>:<socket_id>` |
| 10 Two payload shapes | **Superseded** by section 13 here | |
| 11 Where the code goes, 12 Cross-workspace | **Superseded** by sections 16 and 15 here | |

### 13. Events

**Outbox events** (`@helpdesk/api-spec/events`; closed schemas; IDs, enums and timestamps only):

| Event | Raised by | Payload keys | Webhook |
| --- | --- | --- | --- |
| `conversation.started` | `startConversation` | the conversation facts (below) | yes |
| `conversation.ended` | every end (ADR 0015 section 9) | the conversation facts | yes |
| `conversation.ticket_created` | section 9, R23 | the conversation facts, `ticket_id`, `origin` | yes |
| `conversation.rated` | section 10 | the conversation facts | yes |
| `conversation.agent_joined` | an accept (ADR 0015) | `conversation_id`, `agent_id`, `offer_id` (nullable) | never |
| `conversation.message_created` | section 5 | `conversation_id`, `message_id`, `staff_seq`, `seq` (nullable), `public` | never |
| `conversation.requeued`, `conversation.offered`, `conversation.offer_closed` | ADR 0015 section 12 | there | never |
| `conversation.transcript_requested` | `requestTranscript` (ADR 0016 section 6) | `conversation_id` | never |
| `conversation.changed` | changes that have no event of their own: details or tags edited, a link or unlink (ADR 0016), a new page | `conversation_id`, `what` (`details`, `link`, `page`) | never |

- **The conversation facts** are one schema, `conversationFacts`, a snapshot taken in the
  transaction that raises the event: `conversation_id`, `number`, `started_at`,
  `first_accepted_at`, `ended_at`, `agent_id`, `group_id`, `customer_id`, `end_reason`,
  `rating_choice`, `ticket_ids`; each is null or empty until it is known (INT-01b).
- **R30.** No conversation payload has a key that can hold message text, a rating comment, a
  visitor's name, an email address or a URL. `WEBHOOK_EXCLUDED_EVENT_TYPES` lists every row
  marked "never", and `access.revoked` and `user.presence_changed`.

**Socket payloads** (`packages/realtime/src/protocol/`; one object argument each):

| Event | `/staff`, room `...:staff` | `/visitor`, room `...:visitor` |
| --- | --- | --- |
| `chat:send` (client to server) | `conversation_id`, `client_msg_id`, `body`, `attachment_ids` | the same; the ID must be the JWT's conversation |
| `chat:message` | `conversation_id`, `message` (the staff `ConversationMessage`: `id`, `staff_seq`, `seq`, `public: true`, `sender`, `author_id`, `client_msg_id`, `body`, `attachments`, `created_at`) | `conversation_id`, `message` (the visitor `ChatMessage`: `id`, `seq`, `sender`, `agent` (`id`, `name` as the widget shows it) or null, `client_msg_id` for its own messages only, `body`, `attachments`, `created_at`) |
| `chat:sync` | `conversation_id`, `last_seq`, `last_staff_seq` | `conversation_id`, `last_seq` |
| `chat:changed` (from `conversation.changed`, `conversation.ticket_created` and `conversation.rated`) | `conversation_id`, `what` (`details`, `link`, `page`, `ticket`, `rating`); the client then reads the conversation, its events after its last `staff_seq` and the customer panel | never sent |
| `chat:agent_joined`, `chat:requeued`, `chat:ended`, `chat:offer`, `chat:offer_closed`, `inbox:changed` | ADR 0015 section 12 | there |
| `chat:typing` (direct, volatile, never stored: ADR 0010 section 7) | client to server: `conversation_id`, `typing`. Server to the room: `conversation_id`, `sender` (`visitor` or `agent`), `agent_id` or null, `typing` | client to server: `conversation_id`, `typing`. Server to the room: `conversation_id`, `agent_id`, `typing` |
| `chat:seen` (direct, after its one-row update of `visitor_seen_seq` or `staff_seen_seq`: ADR 0010 section 7) | client to server: `conversation_id`, `seq`. Server to the room: `conversation_id`, `side` (`visitor` or `staff`), `seq` | the same |

- **R31.** Every `chat:message` is a public message: both mappers throw on `public = false`.
  **No socket event carries a note's body or ID**, in either namespace (ADR 0010's M1 rule,
  kept). A note reaches staff as `chat:sync` with a higher `last_staff_seq`, then the read of
  section 12, which applies scope.
- **R32.** The two rooms of one conversation have different names (section 1), so a name valid
  in one namespace is never emitted to in the other.
- **R33.** `chat:typing` and `chat:seen` from a staff socket whose user is not
  `conversation.agent_id` are dropped: nothing is stored and nothing is emitted, so a colleague
  who is only reading is shown to nobody (ADR 0011 D6). The typing of the agent who has the
  chat goes to the visitor room and to the staff room. A visitor's typing and `chat:seen` go
  to the staff room, so a colleague who is watching sees them.

### 14. REST operations

Staff operations take the session cookie; visitor operations the visitor JWT.

| Operation | Who | Notes |
| --- | --- | --- |
| `GET /conversations`, `GET /conversations/{id}`, `GET /conversations/{id}/messages` | staff, `conversation.read`, in scope | **The PRD's read-only resource.** List: cursor pages of 50, filters `state` (`open`, `ended`), `visitor_id`, `customer_id`, `related_to` (a conversation ID: the set of ADR 0016 R10a), and `visitor_email` for holders of `conversation.delete` only (exact match, audited: ADR 0016 section 7). Order: `state=ended` is newest `ended_at` first, then `id`; every other list, `related_to` included, is newest `started_at` first, then `id`. One conversation: the row's facts, `tickets` (`id`, `number`, `subject`), `visitor_connected`, `visitor_disconnected_since`, `ends_at` (ADR 0011 amendment), and `permissions` (`reply`, `note`, `create_ticket`, `end`, `transfer`, `link`, `delete`, `take`), worked out by the same pure functions the use cases call. Messages: public messages and notes, by `staff_seq`. |
| `GET /conversations/{id}/events`, `GET /conversations/{id}/customer_panel`, `GET /inbox/chats`, `GET /conversation_offers`, `PUT /conversations/{id}/read` | staff | First-party reads the agent app needs (ADR 0015 section 11, ADR 0016 section 4). |
| `POST /conversations/{id}/notes`, `PATCH /conversations/{id}` (name, email, tags), `PUT /conversations/{id}/customer`, `POST /conversations/{id}/tickets`, `POST /conversations/{id}/end`, `POST /conversations/{id}/transfer`, `POST /conversation_offers/{id}/accept`, `/decline`, `DELETE /conversations/{id}` | staff | First-party writes. |
| `POST /widget/conversations`, `GET /widget/conversations/{id}`, `GET` and `POST /widget/conversations/{id}/messages`, `POST .../leave`, `POST .../rating`, `POST .../transcript`, `POST .../uploads`, `GET .../attachments/{attachment_id}/download` | the visitor | The ID in the path must be the JWT's conversation. An upload is marked `uploaded_by_visitor`; a send accepts only the visitor's own uploads (section 5 step 7); a download serves only files of public messages (R22). |
| `POST /widget/sessions` (`bootstrapWidget`) | public, protection `widget_key_and_rate_limit` (ADR 0008 section 14) | Not a `visitor_token` operation: it issues the credentials. Its body gains `page_url`; its answer names `conversation` or null. |

- **R34.** No operation under `/conversations/**`, `/conversation_offers/**` or `/inbox/**`
  accepts a visitor credential, and none under `/widget/**` accepts a session cookie.
- **R35.** When API keys arrive (V1), the ADR that adds them lists the operations a key may
  call by name. Of the rows above only the first is on that list; the PRD's "read-only" is kept
  for every caller outside the agent app.

### 15. Failure modes

| Failure | Handling |
| --- | --- |
| `COMMIT` fails after the client waited | `unavailable`; nothing emitted; both counters unchanged (R7); the client retries with the same `client_msg_id` |
| The direct emit is lost, or Valkey is down | `chat:sync` through the outbox, then a read by number; with Valkey down, `realtime:degraded` and a read every 5 seconds (ADR 0010 section 5) |
| A retry arrives after the chat ended | step 3 runs before step 5: the stored message comes back, `duplicate: true` |
| A transfer commits between an agent's send and its lock | step 2 runs under the lock: `forbidden`, `not_assigned`; nothing stored |
| A colleague's app shows a reply box by mistake | the use case refuses (R16); the `permissions` object is advice, never the control |
| A visitor learns the ID of a note's file, or of a file an agent uploaded and has not sent | R22: the download is 404 unless the file is on a public message; step 7: a send naming a file the caller did not upload is `invalid`, so a visitor cannot make an agent's file public |
| Two conversions at once | they queue on the conversation lock; both succeed (R19); the `Idempotency-Key` stops a double click |
| The conversation is deleted while a ticket shows its file | R21: the file keeps its share and stays |
| A file is still being scanned at conversion | it is shared like any other; it downloads only once `scan_status = 'clean'` (CHT-06) |
| An ID of another workspace anywhere above | RLS shows no row: `not_found` or 404, nothing written, nothing emitted to that workspace's rooms |

### 16. Where the code goes

| What | Where | Lane |
| --- | --- | --- |
| `startConversation`, `sendConversationMessage`, `insertConversationMessage` (**the only code that inserts `conversation_message` or raises either counter**), `appendConversationEvent` (the only writer of `conversation_event`), `createTicketFromConversation`, `rateConversation`, the read-position upsert, the two message mappers | `packages/services/src/chat/` | realtime-dev (security review by path) |
| `releaseAttachments` (the only code that sets the delete mark on an `attachment`), `deleteStoredObjects` (the only call of the object store's delete), `deleteReleasedAttachments` (the only delete of an `attachment` row) (R21, ADR 0006 J5; the last two added 17 Dec 2026) | `packages/services/src/storage/` | backend-dev |
| Migrations, `schema/conversations.ts`, the constraint tests | `packages/db/` | backend-dev (security review) |
| `conversations.schema.ts`, `widget.schema.ts`, the event schemas | `packages/api-spec/` | backend-dev (`security` label) |
| Routes | `apps/api/src/routes/conversations/`, `routes/widget/`, `routes/inbox/` | backend-dev |
| Protocol types, validators, the client | `packages/realtime/` | realtime-dev |

### 17. The merged groundwork, and what replaces it

Nothing merged is edited. Each line is follow-up work for the named story:

| Merged | Change | Story |
| --- | --- | --- |
| `0005_chat.sql` (`chat_session`), `schema/chat.ts` | A new expand migration creates the tables of section 2 and the `tenant_settings` columns; a contract migration drops `chat_session` once no code names it (none does today). `schema/chat.ts` is replaced by `schema/conversations.ts` | a new enabler story before CHT-02a (recommended), security review |
| `0004_tickets.sql`: `comment.chat_seq`, `comment.client_msg_id` and their two unique keys | Dropped by the same contract migration; `comment.kind`, the `attachment` columns and check, `attachment_share`, `transcript_note` are added by the expand migration | the same story; CHT-11 for `transcript_note` if it is split |
| `chat.schema.ts`: ten operations under `/chat/sessions/**`; `setAgentPresence` | Replaced by `conversations.schema.ts` and the visitor operations in `widget.schema.ts`; `openapi.json` regenerated; `setAgentPresence` moves unchanged to its own file | the same enabler story |
| `widget.schema.ts`: `bootstrapWidget` answers `chat_session` | Answers `conversation`; body gains `page_url` | CHT-01 |
| `event-payloads.ts`: four `chat.*` events, `chatSession` keys | The events of section 13; `ticket_event` step 1 gains `created_from` | the enabler story (`security` label) |

### 18. Time and enforcement: one clock passed as a parameter, and single-writer rules as lint rules

- **T1 (time is a parameter).** Every use case, job and tick reads the time once per
  transaction from `context.clock.now()` and binds that value, written `$now` in these ADRs,
  wherever a rule writes or compares a time. `Clock` is `{ now(): Date }`, a member of the
  use-case context that `packages/services` passes to every use case; the API and the worker
  build it from the system clock. Wherever ADR 0011, 0014, 0015 or 0016 says `now` in a rule,
  it is this value. SQL `now()`, `CURRENT_TIMESTAMP`, `clock_timestamp()` and a column's
  `DEFAULT now()` decide no rule: chat and privacy code always passes `$now`, and the defaults
  remain for seeds only. Client code (the reminder, the read throttle, typing) takes its time
  from an injected function in the same way.
- **T2 (how tests control time).** Tests set a `FakeClock` (`set`, `advance`) from
  `packages/testing`. They never wait for a deadline and never backdate a column. "Fake clock"
  in every fitness table of ADR 0011, 0014, 0015, 0016 and the ARCH-05 amendments means this.
  A time rule is asserted where its deciding code runs in the test's own process: a use case
  (`*.integration.test.ts`); a job, the tick or the routing pass called as a function with its
  scheduler off; the socket re-validation function; a client reducer. For `*.realtime.test.ts`
  the harness in `packages/testing` starts the API instances and the worker's jobs **in the
  test's process**, each API instance with its own port, Socket.IO server and adapter
  connection, all built with the one `FakeClock`; "two API processes" in these fitness tables
  means two such instances. Valkey leases are written with scores from the same clock.
  Cost: two instances in one process would not show state kept in a module-level variable
  (which is also what would block G4), so the k6 run of QA-04 and the Playwright suite run
  against `docker compose` with real processes and the system clock, and assert no deadline.
  I could not verify the harness: `packages/testing` does not exist on this branch yet.
- **E1 (single-writer rules are lint rules).** Where these ADRs say "the only code that
  writes", "one caller" or "appears nowhere", the check is a custom ESLint rule in
  `packages/eslint-config` that reads the syntax tree, never a text search (the code is
  Drizzle, so `DELETE FROM x` appears in no source file). `single-writer` takes a Drizzle table
  object and optional columns and reports every `insert(table)`, `update(table).set({ column })`
  and `delete(table)`, and every `sql` template that names the table in an INSERT, UPDATE or
  DELETE, outside the allowed folder or function; given a function name it reports every call
  outside the allowed files. Imports use `no-restricted-imports`. One table in the ESLint
  config lists every such rule of ADR 0014 to 0016. `no-database-clock` reports `now()`,
  `current_timestamp` and `clock_timestamp()` inside a `sql` template, and `Date.now()` or
  `new Date()` with no argument, in `packages/services/src/{chat,privacy}/**`,
  `apps/worker/src/jobs/{chat-routing,retention}/**` and the copy job (T1). Each rule has a
  unit test with a violating fixture, so a rule that matches nothing fails its own test.

### 19. Latency bounds

No code exists, so every figure here is a budget the design is built to meet, **not a
measurement: I could not verify any of them.** A p95 is measured by the k6 script of QA-04 at
the PERF-03 profile (50 messages a second, on the Mac mini) and is never asserted by a
functional test. A functional test asserts **the path** that makes the bound possible.

| | What | Path | Bound | Measured by | Functional check of the path |
| --- | --- | --- | --- | --- | --- |
| L1 | A public message: from `chat:send` leaving the sender to `chat:message` arriving at the other side, a watching colleague included | the commit, then the direct emit through the adapter (ADR 0010 section 5) | **500 ms p95** (PRD CHT-05a; design need S11) | QA-04: k6 stamps the send and the arrival on one host clock, for 10 minutes | with the outbox relay paused, the other side still receives `chat:message` (CHT-05a) |
| L2 | An internal note: from its commit to the note drawn for staff in the room | the outbox doorbell, the relay, the `realtime` job, `chat:sync`, one read | **2 s p95.** Not 500 ms: a note never rides a socket (R31) | QA-04, with one note in every 20 messages: commit to the end of the read | with the direct emit switched off, the note arrives through `chat:sync` and a read (CHT-09) |
| L3 | A lifecycle change (start, accept, transfer, end, an offer opening or closing, a link, details, a ticket made) to the inbox, the offer bar or the panel redrawn | the same outbox path, then `inbox:changed`, `chat:offer` or `chat:changed`, then one scoped read | **2 s p95** with 20 agents online (WS-09; design needs S9, S17, S18), which includes up to 1 s of the client's read throttle (ADR 0015 R25) | the WS-09 performance check: commit to the end of the read | each event reaches only the rooms of ADR 0015 section 12, and the read returns the change (WS-09, CHT-04a) |
| L4 | L2 and L3 when the doorbell is lost | the relay's sweep (ADR 0006 section 4) | 30 s, plus the read | not load-tested | the sweep, called as a function with the `NOTIFY` dropped, delivers the event (the enabler story) |
| L5 | Any of them with the realtime Valkey down | `realtime:degraded`, then a read every 5 seconds (ADR 0010 section 5) | 5 s, plus the read | not load-tested | ADR 0010's row, kept (CHT-05a) |
| L6 | A deadline: offer time-out, missed, silence, visitor gone, agent gone | the 10-second tick | at most 10 s late | none needed | the fake clock (T2) |

- Design need S12 (unread on one of my chats that is not open) is L1 for a public message,
  because my sockets are in my chats' rooms, and L2 for a colleague's note.
- **The one target not met as asked.** Design need S11 asks for notes inside 500 ms, together
  with public messages. This design gives L2: 2 s. 500 ms is possible without putting a note on
  a socket: the note route would also emit `chat:sync` (IDs and numbers only) directly after
  its commit, as the gateway does for a message. That is one more emit site under security
  review and about half a day in CHT-09. It is question 12; this ADR does not decide it.
- If QA-04 shows L2 or L3 missed: shorten `INBOX_READ_MIN_INTERVAL_MS` first, then add the
  direct `chat:sync`, before changing the outbox.

### Differences from the PRD

- PRD section 14 lists `chat_session` and chat columns on `comment`; sections 15 and 16 list
  `/chat/sessions/**` and the message flow through `comment`. Proposed replacement text is in
  the PR description.
- CHT-11 says "the whole transcript" and "every message of the conversation". Here that is
  every **public** message (R20), because PRV-01 puts transcript notes into the customer's
  export and CHT-13 already excludes internal notes (question 3).
- CHT-11 gives a conversation tags; no scenario says how a tag gets there. `PATCH
  /conversations/{id}` accepts `tags`; the PRD needs a line (gap).
- PRD section 15 calls conversations "read-only". The agent app still has to end, transfer,
  note and convert, so those operations exist for the session cookie (R35, question 2).
- **Conflict, not settled here:** CHT-09 "Colleagues' chats are not in my panel" against WS-09
  "A colleague can read a chat". The design specification reads "panel" as the agent's own
  pinned tabs (its C6). Both are buildable on this ADR.

## Consequences

- A 200-message chat writes 200 `conversation_message` rows and no history rows; a ticket's
  history shows one step for a ticket made from it.
- Rules, SLAs and automations cannot see a conversation: they read tables a chat never writes.
- Message text now lives in two more places than a ticket's does: `conversation_message.body`
  and `transcript_note.entries`. Both are in the erasure and export lists (ADR 0016).
- The transcript note is not in the ticket search index in the MVP: its text is not in
  `comment.body_md`. A follow-up for TKT-08 if agents ask.
- Cost: nine new or changed tables, one enabler story (about the size of ARCH-01a's chat
  part), no new dependency, no new container. Storage: a chat file is stored once.
- **G4:** nothing here blocks the move. No local path, no process memory: both counters are
  columns, and the advisory locks are transaction-scoped (pooler-safe).

## How it is tested (fitness checks)

Socket tests are `*.realtime.test.ts` (two API processes and the worker, Testcontainers) unless
marked. Time is controlled as section 18 says (T1, T2): a `FakeClock`, never a wait, never a
backdated column. "The two-tenant helper" is in `packages/testing`. "The object store" in a test
is the SeaweedFS container that Testcontainers starts from the image `docker compose` uses,
reached through the S3 API only (ADR 0004 rule 8); "one stored object" is one key under the
tenant's prefix in a bucket listing.

| Check | Story | Fails when |
| --- | --- | --- |
| **Cross-tenant, every table.** `tenant-isolation.integration.test.ts` gains a row for `conversation`, `conversation_message`, `conversation_event`, `conversation_ticket`, `transcript_note`, `conversation_read`, `conversation_counter` and `attachment_share`: A, acting as A, first reads and updates its own row (the positive control, so an empty seed cannot pass); then, acting as workspace B, a SELECT returns none of A's rows, an INSERT with A's `tenant_id` is refused, an UPDATE and a DELETE change 0 rows; with no tenant set every statement sees and writes nothing. The schema lint that refuses a table without `tenant_id`, forced RLS and both policy clauses covers them | the enabler story of section 17 | a new table is missing from the list, or its policy lacks `WITH CHECK` or `FORCE` |
| **Cross-workspace send** (`conversation-leak.realtime.test.ts`). B's agent and B's visitor each send `chat:send` naming A's `conversation_id`: `not_found`; no message, event or outbox row; A's counters unchanged; nothing emitted to A's rooms. A's agent, in the room throughout, then receives A's visitor's message (the positive control). No B socket receives `chat:sync` for it | CHT-05a | a send or a `chat:sync` crosses workspaces |
| **No ticket is touched.** After a start, 20 messages, a transfer, an end and a rating: `ticket`, `comment`, `ticket_event`, `ticket_sla_timer` and `automation_fire` hold no new row, and no `ticket.*` or `sla.*` outbox row exists (R2, R10, R14) | CHT-05a (messages), CHT-07 (transfer, end), CHT-12 (rating) | failure 1 |
| **Acknowledgement after commit.** ADR 0010's first two rows, with the conversation row lock held from a second connection | CHT-05a | anything is acknowledged or emitted before `COMMIT` |
| The same `client_msg_id` twice in a row and twice at once: one row, both counters up by one, the second `duplicate: true`; from another sender: `conflict` (R9) | CHT-05a | a retry stores twice or an ID can be taken over |
| 8 senders, 25 messages each, with notes and a transfer in between: `seq` is 1 to n and `staff_seq` 1 to m with no gap and no repeat across `conversation_message` and `conversation_event`; no `40P01` | CHT-05a; CHT-07 adds the transfer and end | a gap, a repeat or a deadlock (R5 to R7, R12) |
| A note during a chat: `seq` NULL, `last_seq` unchanged, nothing on `/visitor`, the visitor's numbers stay 1, 2, 3; a `/staff` socket in the room records no event holding the note's body or ID; both mappers throw on a note (unit); the three CHECK constraints refuse a public row without `seq`, a note with one, and a visitor note | CHT-05a | R8, R31 |
| **The read-only colleague.** Aisha watches Lee's chat: her `chat:send` gets `forbidden` and stores nothing; her note is stored; she receives Tom's messages. After a transfer to her commits, Lee's next send is `forbidden` (R16) | WS-09 | a colleague can reply, or a send crosses a transfer |
| **Conversion** (`create-ticket-from-conversation.integration.test.ts`). A conversation with 3 public messages, 1 note, 1 clean file and the tag "returns": the ticket has `channel = 'chat'`, the tag, the caller as assignee, one `ticket_event` with source `agent` and `created_from`; one comment of kind `transcript`, not public, whose entries are the 3 public messages and not the note; one `attachment_share` and still one `attachment` row and one stored object; the conversation is unchanged and open (R18, R20). A second conversion makes a second ticket and note (R19). As workspace B: 404 and nothing created. With the visitor JWT: 403 | CHT-11 | failure 5 |
| The transcript note is absent from `GET /requests/{id}/comments`, from outbound mail on the ticket and from the portal page; `PATCH` or `DELETE` on it is refused (R20) | CHT-11 | the customer sees or receives the note |
| **Files.** Delete the conversation: the shared file's object and row remain, with no owner; purge the ticket: its files are marked in that transaction, and object and rows are gone once the two jobs of ADR 0006 J5 have run. Delete a conversation whose file has no share: from that commit the file's row carries the mark and has no owner and its download is 404, and the object and then the row are gone once the two jobs have run (corrected 17 Dec 2026, ARCH-08: this said "gone at once"). The `single-writer` lint rule (E1) allows a write of the mark only in `releaseAttachments`, a call of the object store's delete only in `deleteStoredObjects`, and a delete of `attachment` only in `deleteReleasedAttachments` (R21; corrected 17 Dec 2026: it allowed both deletes in `releaseAttachments`). The visitor of conversation 8 and B's agent get 404 for a file of A's conversation 7 (R22) | CHT-06 (download), CHT-11 (share), PRV-06 (delete) | a file is stored twice, lost early or kept for ever |
| **A note's file never reaches the visitor.** Lee adds a note with file F, and uploads G without sending it. With the conversation's own visitor JWT: the download of F and of G is 404 with the same body as an unknown ID; `chat:send` naming G is `invalid`, stores no message, and G still has no message; the visitor's message list and every `/visitor` event name neither ID. Aisha naming Lee's G in her own send or note is `invalid`. The visitor downloads a file of a public message, and Lee downloads F through the conversation (the positive controls): 200. The CHECK refuses a row with `uploaded_by_visitor` and an `uploader_id` (step 7, R22) | CHT-06 | a visitor reads a note's file, or makes someone else's upload public |
| **Rating.** Fake clock. Accepted and ended by the agent: a rating is stored once; a second is 409; at 15 minutes and 1 second: 422; for `visitor_left` and `missed`: 422; from another conversation's JWT: 403; B's agent reading it: 404; the comment appears in no log line, outbox row or webhook body (R24 to R27) | CHT-12 | a chat is rated twice, late, by a stranger, or the comment leaks |
| Unread: 3 visitor messages and 1 colleague's note after my position give 4; my own note gives 0 more; after `PUT .../read` the count is 0 and survives a new session; B's agent cannot write a position for A's conversation (R28, R29) | CHT-09 | counts are per browser, or cross workspaces |
| A spec lint in `@helpdesk/api-spec/rules`: no `/widget/**` operation has cookie security and no staff conversation operation has `visitor_token` (R34); a type test: no conversation outbox schema has a free string key (R30) | the enabler story | a credential reaches the wrong surface, or text can enter a payload |
| A lint rule on identifiers and string literals (E1), in snake_case and camelCase (`chat_session` and `chatSession`, `chat_seq`, `chat_offer`, `/chat/sessions`, `chat.started` and the rest of the left column of section 1): none appears under `apps/` and `packages/`; the same list is searched in the SQL of every migration added after the contract migration (R1) | the last P2 chat story | a second truth remains in code |
| **Lint rules** (E1, T1). `single-writer` and `no-database-clock` each fail on their violating fixture and pass on the allowed file; the config table lists every single-writer rule of ADR 0014 section 16, ADR 0015 section 15 and ADR 0016 section 10 | the enabler story of section 17 (the rules live in `packages/eslint-config`, devops-engineer's lane: a lane agreement in the story) | a rule matches nothing, a second writer appears, or the database clock decides a deadline |
| A ticket made from a conversation is read with a statement recorder: no statement names `conversation`; its `conversation` field has `id` and `number`. An agent whose scope hides the conversation reads the ticket with the field and gets 404 on `GET /conversations/{id}`; after the conversation is deleted the field is null (R13, R13a) | CHT-11 | a ticket read locks or reads a conversation, or the link leaks more than the note does |
| **Typing and seen.** The visitor types: the agent who has the chat and a watching colleague both receive `chat:typing`. The colleague types or sends `chat:seen`: no socket in either room receives anything and `staff_seen_seq` is unchanged. The agent types: the visitor receives it. A payload with a key outside section 13 is refused by the validator (R33) | CHT-05b | a reading colleague is shown to someone, or typing does not reach a reader |
| **`chat:changed`.** Each source once: a `PATCH` of the name, a link, a new page on a resuming bootstrap, a ticket made, a rating. The staff room receives one `chat:changed` with `what` `details`, `link`, `page`, `ticket`, `rating` in turn and no other key but `conversation_id`; a recording `/visitor` socket receives none of them. A resuming bootstrap with the same page raises nothing; a `page_url` on another origin, with userinfo or with a `javascript:` scheme is stored as NULL | CHT-09 (CHT-01 for the page) | a panel goes stale, a poke carries data, or a hostile URL is stored |
| **`connected` and `caught_up`** (unit, the client library with a fake transport). After a connect `connected` is true at once and `caught_up` is false until the reads of section 12 have all returned; a failed read keeps it false and retries; a disconnect sets both false; a message that arrives before `caught_up` is kept and shown in number order after it | CHT-05a (visitor client), WS-09 (agent client) | the screen says "up to date" before the reads finish |
| **The fast path and the guarantee path** (L1, L2). With the outbox relay paused, a visitor's message still reaches the agent and a watching colleague as `chat:message`. With the direct emit switched off and the relay running, the same message, and a note, arrive through `chat:sync` and a read. Neither asserts a time | CHT-05a (message), CHT-09 (note) | L1 rests on the outbox, or the guarantee path is missing |
| The sweep, called as a function with the `NOTIFY` dropped, delivers a note's `chat:sync` and an `inbox:changed` (L4) | the enabler story of section 17 | a lost doorbell loses an event |
| **Latency, measured** (L1 to L3). k6 at the PERF-03 profile for 10 minutes, with one note in every 20 messages and 20 agents on the inbox: p95 of L1 under 500 ms; p95 of L2 and of L3 under 2 s, each from the commit (L1: from the send) to the event or the end of the read, on one host clock | QA-04 (P6); WS-09 adds the inbox profile | a bound of section 19 is missed |
| ADR 0010's rows for the stream, the emitter, `maxHttpBufferSize`, the realtime Valkey, the send limit, sockets per chat, reconnects and k6 stand with the names of section 1 | as named there | as stated there |

**Verified and inferred.** Read in the repository: F1 to F3 and the `attachment` constraints
(`uploader_id` exists in migration `0004`; `ticket_counter.last_number` is `integer`). Inferred,
not measured: every bound of section 19. Not verified: the test harness of T2
(`packages/testing` does not exist on this branch).
Read in ADR 0010 and its security review: F4. Not run: every rule above; the first test of each
row proves it. `ON DELETE SET NULL (column)` on a composite foreign key is used by merged
migration `0004` (read there, not re-tested).

## Follow-ups this decision causes

| What | Story |
| --- | --- |
| The enabler story of section 17: migrations, schema file, contract, events, the isolation test rows | new, before CHT-02a (orchestrator files it) |
| `startConversation`, the pre-chat settings and their admin screen | CHT-02a; ADM for the settings |
| `sendConversationMessage`, both mappers, the client's `staff_seq` handling | CHT-05a |
| Uploads set `attachment.conversation_id`; `releaseAttachments`, with the two delete functions and the two jobs of ADR 0006 J5 unless an earlier story (TKT-04, PRV-02a) has added them | CHT-06 |
| Notes, read position, `chat:changed`, the `permissions` object | CHT-09, WS-09 |
| Conversion, `transcript_note`, `attachment_share`, `created_from` | CHT-11 |
| Rating and its setting | CHT-12 |
| The ESLint rules `single-writer` and `no-database-clock` (`packages/eslint-config`); `Clock` in the use-case context; `FakeClock` and the in-process realtime harness (`packages/testing`) (section 18) | the enabler story, with devops-engineer and test-engineer for their lanes (orchestrator records the lane agreement) |
| Column grants on `conversation_message` and `transcript_note` plus an erase-only trigger, so that "never editable" (R20) is a control and not a convention (security review of PR #219, low 6) | the enabler story (a new scenario) |
| A workspace setting for path patterns to cut from `current_page_url`, for sites that put tokens in paths (security review of PR #219, low 8, second half) | CHT-01 (a new scenario) |
| The note mix in the k6 script and the L1 to L3 measurements (section 19) | QA-04 |
| PRD: sections 14 to 16 (text in the PR), a line on conversation tags, CHT-11 "public messages", CHT-09 "panel" | orchestrator (PRD PR) |
| CLAUDE.md still says ticket changes only; `packages/db` schema list says `chat` | orchestrator (meta PR) |

## Revisit when

- p95 of a send shows waits on the conversation row lock.
- QA-04 measures L1, L2 or L3 of section 19 above its bound.
- A conversation regularly passes a few thousand messages (the transcript copy grows with it).
- Agents ask to search transcript notes, or to choose which part of a chat a ticket copies.
- A second product (email threads, social) wants the same message table.

## Questions Mohsin checks at G0

**Accept together (a sensible default exists):**

1. **Names.** The record is a "conversation" in the database, the API and webhooks; the screens
   say "chat". Accept?
2. **"Read-only" means for outsiders.** The agent app can end, transfer, note and convert a
   chat; anything outside it (API keys, in V1) can only read. Accept?
3. **A ticket's transcript note holds what the visitor and the agents said to each other, not
   the agents' private notes.** Otherwise private notes would go into a customer's data export.
   Accept, and the one-line PRD change?
4. **Tickets from the offline form or from an email reply are linked to the chat but get no
   transcript note** (only a ticket an agent makes by hand gets one). Recommended: accept. The
   other choice is a note on all three, at the cost of more copies for erasure to cover.
5. **Notes can be added while a chat is waiting or with an agent, not after it has ended.**
   This is the designer's default (Q4). Accept?
6. **Any agent who can see a chat can make a ticket from it, including a colleague's chat and
   an ended chat** (the designer's Q3). Accept?
7. **Unread counts are remembered per agent on the server,** so they survive a reload and a
   second device. Accept?

8. **Carried from ADR 0010, unchanged by the redesign.** Each message travels two ways (a
   direct send for speed, and a small "you are behind" signal through the outbox as the
   guarantee); a new internal event, `access.revoked`, disconnects a revoked session; agents
   send chat messages only while connected; the size of Socket.IO's stream rests on an estimate
   until the load test in P6. Accept all four as recommended before?

**Real choices** (carried from ADR 0009 and ADR 0010; the redesign does not change them, and
the security reviewer's positions of 10 Dec 2026 stand):

9. **A separate Valkey for live chat, with nothing written to disk** (ADR 0010 section 9).
   (A) Separate: one more small container and about 256 MB of memory; message text never
   reaches disk or a backup, and a flood of chat cannot stop email, SLA or webhook jobs.
   (B) One shared Valkey that rewrites its file daily: nothing to add, but message text sits
   on disk and in backups for up to a day, and the job queue is exposed. **Recommended: A.**
   The security reviewer does not accept B.
10. **Switch Socket.IO's "recovery" off for the MVP** (ADR 0009 section 8). Recovery replays
    events a browser missed during a short drop. (A) Off: every client already reads what it
    missed by number after each connect, so nothing is lost; less code and no replay risk.
    (B) On, with three extra protections and their tests. **Recommended: A.** What would change
    it: the load test showing reconnect reads are too slow.
11. **The widget's short pass lasts 15 minutes** and is renewed with the 24-hour visitor token
    (ADR 0009 section 4). (A) 15 minutes: a copied pass is useful for 15 minutes at most.
    (B) One 24-hour pass: simpler, but a copied pass works all day. **Recommended: A.**

12. **How fast must an internal note appear on the other agents' screens?** The designer asked
    for half a second, the same as a message to the visitor. (A) Within 2 seconds: what this
    design does, at no extra cost. A note is a remark between agents, not part of the live talk
    with the visitor. (B) Within half a second: the server also sends agents a small "you are
    behind" signal the moment a note is saved; the note's text still never travels on the live
    connection. Cost: about half a day more in CHT-09 and one more piece of code for the
    security reviewer. Neither figure is proven until the load test in P6 (section 19).
    **Recommended: A.** What would change it: agents who hand chats over by note and find the
    wait awkward.

The other real choices are in ADR 0015 (how a chat gets its group, taking a chat by hand,
"assigned to me", the inbox order) and ADR 0016 (linking during a chat, how long a browser is
remembered, erasing chats that typed a customer's address).
