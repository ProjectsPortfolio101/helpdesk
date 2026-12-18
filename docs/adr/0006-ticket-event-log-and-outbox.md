# ADR 0006: Ticket history is an append-only log sealed by grants; side effects leave through a transactional outbox

- Status: Proposed. Accepted when Mohsin signs gate G0.
- **Amended by ARCH-05 (#212, 10 Dec 2026)** for conversations: see "Amendment" below.
- **Amended by ARCH-06 (11 Dec 2026):** system emails go through the outbox as internal `auth.*`
  events that are never sent to webhooks, and a job is a tenant job or a system job. Accepted by
  Mohsin on 11 Dec 2026; effective when the amendment merges. See the second "Amendment" below.
- **Corrected 15 Dec 2026 (ARCH-08):** J5 only. A tenant job may have an `afterCommit` step that
  runs after the commit with no database handle, and the wrapper returns nothing to BullMQ and
  replaces an error from the handler, the transaction or `afterCommit` with a fixed one; four
  check rows were added. The stories named INFRA-09 in the ARCH-06 amendment now read
  INFRA-09a or INFRA-09b (the split of 15 Dec 2026).
  Added 17 Dec 2026, after the reviews of ARCH-08: a stored file is deleted in one way, a
  mark and then two jobs, object first (J5, with one check row; ADR 0014 R21 was corrected
  with it), and J5.4 records where else a query's parameters sit in Drizzle's error.
- Deciders: Mohsin, on the architect's recommendation. Needs security review (CLAUDE.md rule 5).
- Story: ARCH-01b (#113). Builds on ADR 0001 (BullMQ fed by the outbox), ADR 0002 (tenancy) and
  ADR 0003 (IDs). ADR 0007 covers the audit log.
- Longer than one page on purpose: it carries the columns and rules that the build run and later
  stories follow literally.

## Amendment (ARCH-05, #212, 10 Dec 2026): conversations

A conversation is its own record and never a ticket (ADR 0014). This ADR's design of
`ticket_event` and `outbox_event` stands. Four statements in it assumed a chat was a ticket;
they are replaced, and the outbox gains conversation events.

**How to read every section below that carries no banner.** The old names are history, not a second
truth: read `chat_session` and `chat_session_id` as `conversation` and `conversation_id`,
`/chat/sessions/**` as `/widget/conversations/**` (visitor) or `/conversations/**` (staff),
`chat_offer` as `conversation_offer`, `queue:changed` as `inbox:changed`, outbox events `chat.*` as
`conversation.*`, "ADR 0012" as ADR 0015 and "ADR 0013" as ADR 0016. Where a sentence says a chat
is, has or creates a ticket, it is superseded by ADR 0014 section 1. If the two readings still
differ, ADR 0014 to 0016 and this amendment win.

| This ADR said | Now |
| --- | --- |
| Section 1: a chat message is a ticket change with source `end_user` | A chat message writes a `conversation_message` row and **no `ticket_event`** (ADR 0014 R10) |
| Section 1: "a chat visitor always has a user row because `ticket.requester_id` is NOT NULL" | A visitor has no `user` row (ADR 0016 R1). A ticket gets its requester when an agent makes the ticket (ADR 0014 section 9) |
| Section 1, lock order: "the ticket row before any `chat_session` row" | **The conversation row first; no use case holds a ticket lock and then takes a conversation lock** (ADR 0014 R12, R13). `lockTicket` and the `seq` trigger are unchanged for tickets |
| Section 4: the event ID is "the webhook `X-Helpdesk-Event-Id`" | It is the `webhook-id` header (ADR 0008 amendment) |

Rules added (A1 to A5):

- **A1.** Every change to a conversation is written with its events **in the same transaction
  as the change**: a `conversation_event` row through `appendConversationEvent(tx, ...)` where
  ADR 0014 section 2 lists a type for it, and its outbox rows through
  `enqueueOutboxEvent(tx, ...)`. A use case that changes a conversation and enqueues nothing is
  a defect; so is one that enqueues outside the transaction.
- **A2.** `conversation_event` is append-only, sealed by grants exactly as section 2 seals
  `ticket_event`, and is in `APPEND_ONLY_TABLES`. Its `source` uses this ADR's vocabulary; a
  visitor's step is `end_user` with `actor_id` NULL, so its check is
  `CHECK (source <> 'agent' OR actor_id IS NOT NULL)`. Its payload is a closed schema of IDs,
  enum values and timestamps, so the erasure function of section 3 has nothing to do there.
- **A3.** The conversation outbox events are those of ADR 0014 section 13 and ADR 0015
  section 12. `outbox_event.payload` stays thin: for the four events webhooks receive it is the
  conversation facts (IDs, enum values, timestamps), never text, a name, an address or a URL.
- **A4.** The relay (section 4) hands `conversation.*` events to the `realtime` queue, to
  `chat-routing` (`started`, `ended`, `requeued`, `offered`), to the webhook queue (`started`,
  `ended`, `ticket_created`, `rated` only) and to the email queue (`ended` and `transcript_requested`, for the
  emailed copy of ADR 0016 section 6; the job data holds IDs only, never an address or text).
- **A5.** A ticket made from a conversation is an ordinary ticket: its step 1 has source
  `agent` (ADR 0014 section 9) or `end_user` (the offline form, an email reply), and its closed
  payload gains `created_from: { conversation_id }`.

| Check | Story | Fails when |
| --- | --- | --- |
| A failure injected after the conversation change and before `COMMIT`: no conversation change, no `conversation_event`, no outbox row. After a commit: all three exist with one transaction ID (`xmin`) | CHT-05a (message), CHT-07 (end), CHT-11 (conversion) | A1: an event exists without its change, or a change without its event |
| The app roles cannot UPDATE, DELETE or TRUNCATE `conversation_event` (`42501`); deleting its conversation removes its rows; the two-tenant helper: B reads and writes none of A's rows | the enabler story of ADR 0014 section 17 | A2 |
| A type test: no conversation outbox schema has a free string key; the relay dead-letters an unknown `conversation.*` type | the enabler story | A3 |
| The lock-order test of ADR 0014 (8 senders, a transfer, a conversion, a ticket update on the new ticket): no `40P01` | CHT-11 | the order of this amendment is broken |

## Amendment (ARCH-06, 11 Dec 2026): system emails through the outbox, tenant jobs and system jobs

Accepted by Mohsin on 11 Dec 2026 with the step 2 plan; effective when this amendment merges.
It records the step 2 answers the architect's plan of 11 Dec 2026 numbers A3 (system emails)
and A6 (jobs and tenants); the decision log is `docs/planning/step2-decisions.md` on `plan/P0`. Those are the plan's numbers, **not** rules A3 and A5 of the ARCH-05
amendment above; the rules here are J1 to J6. Nothing in this ADR is superseded: section 4 gains
the rules below, and section 6 gains an owner (INFRA-09a builds `enqueueOutboxEvent`,
`drainOutbox` and the relay, INFRA-09b `sendEmail`). INFRA-09 was split on 15 Dec 2026: 09a is
the outbox, the relay and the `email` queue's definition, 09b the email adapter and the email
job. Every INFRA-09 in this amendment now names the half that owns the line, as each story's
own traceability table has it (corrected 15 Dec 2026).

Failures to prevent: a webhook subscriber receiving sign-in events; a secret resting in an outbox
row; a job running with no tenant, or with every tenant at once.

| Decision | Option | For | Against |
| --- | --- | --- | --- |
| System emails | An internal `auth.*` event family through the outbox; the worker makes the token (chosen) | One delivery path; nothing is sent for a change that rolled back; no secret at rest | A retry sends a second email with a new link |
| | The API sends the email inline | Simplest | Breaks "side effects go through the outbox, never inline"; a mail can go out for a rolled-back signup |
| | The token travels in the outbox payload | The link survives a retry | A usable secret in a table kept 14 days |
| Jobs | Two declared kinds: tenant job and system job (chosen) | A job cannot start without a tenant; the all-tenant jobs are a short reviewed list | One wrapper and one list to maintain |
| | A sentinel tenant ID for all-tenant jobs | No second kind | A magic value that a policy or a bug could match |
| | A role that bypasses RLS for all-tenant jobs | Simple queries | ADR 0002 forbids it: no `BYPASSRLS` role exists |

- **J1. System emails are outbox events of one internal family, `auth.*`.** Four types, added to
  `OUTBOX_EVENT_TYPES` and to `WEBHOOK_EXCLUDED_EVENT_TYPES` by INFRA-09a:
  `auth.email_verification_requested { user_id, address_version }`,
  `auth.password_reset_requested { user_id }`,
  `auth.sign_in_failures_noticed { user_id }`, `auth.invitation_requested { invitation_id }`.
  The payload holds IDs only, with one exception: `address_version`, a whole number from 0
  to 3. It is the person's `signup_email_changes` when the row was written, and the email job
  sends nothing when it no longer matches (ADR 0005 K14.6; added 17 Dec 2026, D79, built by
  TEN-01). It is not personal data. They are written with `enqueueOutboxEvent(tx, ...)` in the use
  case's transaction, like every other event. They are internal: not in PRD section 15's event
  list, and never a webhook event.
- **J2. No `auth.*` event ever reaches a webhook.** A spec-lint rule fails any type that starts
  with `auth.` and is not in `WEBHOOK_EXCLUDED_EVENT_TYPES`. It works by prefix, so a later type
  cannot be forgotten (ADR 0008 E6).
- **J3. The worker makes the token; no secret is ever in an outbox row.** One job,
  `apps/worker/src/jobs/email/send-auth-email.job.ts`, on the queue `email`. Inside
  `withTenant` it loads the outbox row and the person, issues the token where the email carries
  a link (ADR 0005 K5; an invitation's hash is stored on its `invitation` row), commits, then
  calls `sendEmail`. Delivery is at least once (section 4): a retry issues a new token and the
  older link stops working. The message ID is the outbox event ID. For an unknown email address
  the API writes no outbox row; equal response time is IAM-01b's rule, not the outbox's.
- **J4. Who builds what.** INFRA-09a: the relay, `enqueueOutboxEvent`, `drainOutbox`, the
  event-to-queue routing, the `email` queue (its name, payload and job options, no processor)
  and the four types with the lint. INFRA-09b: `sendEmail` with the SMTP provider that talks to
  Mailpit, and the job with one real branch, the verification email. (Corrected 15 Dec 2026:
  one story, INFRA-09, had all of it.) IAM-01b adds the lock email
  (`auth.sign_in_failures_noticed`; corrected 17 Dec 2026, ADR 0005 K6 item 4: this said
  IAM-01a) and the reset,
  IAM-07 the invitation. Email
  wording lives in `packages/email/src/templates/`, because `email` may not import `i18n`
  (`repo-structure.md`, dependency table).

  Two routing rules (corrected 13 Dec 2026 with decision D13; this ADR was silent on an event
  no queue consumes):
  1. **A listed type with no route is done, never dead.** When the relay drains an event whose
     type is in `OUTBOX_EVENT_TYPES` and no queue is interested in it, it marks the row done on
     that first pass (`status = 'sent'`, `published_at` set, `attempts + 1`, as for a
     handed-over row) and adds no job. The row never becomes `dead` and is never retried. A
     route added later does not replay rows already marked done.
  2. **A type outside the list is refused at enqueue.** `enqueueOutboxEvent` throws before it
     inserts anything, so the caller's transaction rolls back. Section 4's hand-over rule
     (unknown `type`: retried, then `dead`) stands as the backstop for a row that reached the
     table another way.

  So from step 2 every use case that inserts a person, or changes a listed `UserChangedField`,
  enqueues `user.created` or `user.updated` in its transaction (TEN-01 signup and
  verification, IAM-07), before any webhook consumer exists (INT-01a). Cost: a few outbox rows
  nobody reads, kept 14 days (section 5).
- **J5. A tenant job cannot run without a tenant.** A job is declared in code as a tenant job
  or a system job. A tenant job is a handler `(tx, data) => Promise<R>` and an optional
  `afterCommit(result: R, data) => Promise<void>`. The wrapper checks that `data.tenantId` is a
  UUID, opens `withTenant` and passes only `tx` to the handler. A missing, empty or malformed
  tenant ID throws BullMQ's `UnrecoverableError` before the handler, so the job goes to the
  failed set with the reason `missing_tenant_id`, without running and without a retry. The
  failed set and the `dead` outbox rows stay the dead-letter queue of section 4. There is no
  sentinel tenant ID and no separate dead-letter queue. This is "the consumer sets the tenant"
  of section 4, done once in the wrapper instead of in each job. (Corrected 15 Dec 2026: a
  tenant job was `(tx, data)` with no place for the network call that J3 puts after the
  commit; TEN-02 builds the wrapper with `afterCommit`.)

  After the commit the wrapper calls `afterCommit`, which gets no `tx`, no pool and no other
  database handle: it is where a job talks to the network (J3: commit, then `sendEmail`).
  `afterCommit` never runs if the handler threw. If `afterCommit` throws, the job fails and the
  whole job is retried, so the handler must be safe to run twice. A handler that issues a
  token first deletes that person's unused tokens of the same purpose, in the same transaction
  (ADR 0005 K5.3), so a rerun leaves one working link, not one per attempt (added
  15 Dec 2026). The wrapper returns nothing to BullMQ and never logs `result`, because BullMQ
  keeps a job's return value in Valkey and a result may hold a raw token. A failure is kept
  out of Valkey in the same way (added 15 Dec 2026), because BullMQ also stores a failed job's
  error message and stack trace there:
  1. The wrapper catches whatever `afterCommit` throws and throws a new error in its place. The
     new error's message is exactly `after_commit_failed:<class>`, where `<class>` is the
     caught value's constructor name if it matches `^[A-Za-z0-9_$]{1,64}$` and `Error`
     otherwise. It copies no message, no stack, no `cause` and no other property. If the caught
     value is BullMQ's `UnrecoverableError`, the new error is one too, so a job that asked for
     no retry still gets none.
  2. The wrapper does not log the caught error and does not send it to Sentry. A job that needs
     more for diagnosis logs fields it chose itself inside `afterCommit`, under the logging
     rule (no body, no token, no link).
  3. Every `Sentry.init` in `apps/worker` sets `includeLocalVariables: false`, so a captured
     event cannot carry `result` as a local variable.
  4. **An error from inside the transaction is replaced too** (added 15 Dec 2026). What the
     handler, `withTenant` or the commit throws can hold data as well: Drizzle's query error
     has the message `Failed query: <sql>` followed by `params:` and the query's parameters
     (read in `drizzle-orm` 1.0.0-rc.6, `errors.js`), and a Postgres message can quote a
     value. (Run on 17 Dec 2026 with that version: the parameters are also in the error's
     `params` and on several lines of its `stack`, not only the first. So the wrapper builds
     a new error and copies nothing, and never edits the caught error in place. An error
     that is logged instead of rethrown is under ADR 0008 N3, which logs an allow-list.) Left alone, that message would rest in Valkey as the job's `failedReason`. So the
     wrapper replaces it as in rule 1, and rule 2 holds for it too. The new message is exactly
     `handler_failed:<class>`, or `handler_failed:<class>:<code>` when the caught error or
     its `cause` has a `code` that matches `^[0-9A-Z]{5}$` (Postgres's five-character error
     code, which holds no data). One exception keeps a job's own refusals readable: a tenant
     job may declare a fixed list, `failureReasons`, each entry a literal that matches
     `^[a-z][a-z0-9_]{0,63}$`, and an error thrown by the handler whose whole message equals
     one of the entries is passed on unchanged (the email job's `event_not_found` and
     `email_not_built`, INFRA-09b). The list does not apply to `afterCommit` (rule 1). The
     wrapper's own `missing_tenant_id` is not replaced.

  **A stored file is deleted in one way: a mark, then two jobs** (added 17 Dec 2026, security
  review of ARCH-08; corrected that day after the delta reviews, so that this rule and ADR
  0014 R21 name the same functions; it was headed "A job that deletes a stored file is two
  jobs" and had the first job set the mark). ADR 0004 rule 7 stands: the object goes first,
  then the row, so a file never outlives the only record of it. The wrapper's order is the
  reverse, transaction and then network. Code that deleted the row in a transaction and the
  object after it would, after one failed call to the store, find no row on its next run and
  leave the file for good. So the delete is three steps, each in one function of
  `packages/services/src/storage/`, and no other code does any of them (ADR 0014 R21 and its
  lint rule):

  | Step | Function | Called from | What it does |
  | --- | --- | --- | --- |
  | 1. The mark | `releaseAttachments(tx, ...)` | a use case, in the api or in a job's handler, inside its own transaction | Decides which files nothing needs any more (ADR 0014 R21), sets the mark and its time on each of those rows, and raises one outbox event that names them by ID. It deletes nothing. From that commit a marked file can be neither downloaded nor attached |
  | 2. The object | `deleteStoredObjects(keys)` | the first job's `afterCommit` | The only call of the store's delete. An object that is already gone counts as done |
  | 3. The row | `deleteReleasedAttachments(tx, ids)` | the second job's handler | The only delete of an `attachment` row, and only of a row that carries the mark. A row that is already gone is done |

  The relay routes the outbox event to the first job. Its handler deletes nothing: it reads
  the marked rows and returns their keys, on every run, because a handler returns the work
  still to be done, not the work this run did. Its `afterCommit` runs step 2 and only then
  adds the second job to its queue. If anything fails between the steps, the row and its
  mark are still there and the first job runs again. Two cases wait (added after the delta
  reviews):

  - **A file younger than 15 minutes.** An upload link lives 5 minutes (ADR 0004 rule 9),
    an upload begun inside them may still be arriving later, and a key that step 2 emptied
    can be written once more by that link. So when the handler reports a row created less
    than 15 minutes ago, `afterCommit` runs step 2 and then adds the first job again,
    delayed until the row is 15 minutes old, instead of the second job. The mark stops every
    download in the meantime. An upload that is still arriving after the 15 minutes leaves
    an object with no row: it is never served, and it goes when the workspace's prefix is
    deleted.
  - **A second job that is lost.** A daily system job (J6) adds the first job again for
    every row whose mark is more than a day old.

  The mark with its time is a column on the file's row, and the event is internal: a type in
  `OUTBOX_EVENT_TYPES` and in `WEBHOOK_EXCLUDED_EVENT_TYPES`, with IDs only in its payload.
  The column, the event type, the three functions and the jobs are added by the first story
  that deletes a stored file: TKT-04's clean-up of unattached files, PRV-02a or CHT-06,
  whichever is built first. This ADR adds no column, and no story of step 2 deletes a file.
  The scan job is not a caller of step 1: it deletes the object and keeps the row (ADR 0004
  rules 5 and 9), through step 2's function. Deleting a whole workspace's files (ADR 0004
  rule 7, by prefix) follows the same order, the objects under the prefix first and the rows
  after, and empties the prefix once more when the workspace's last upload link can no longer
  write. Cost: two jobs and an outbox event where one job would do, and up to 15 minutes
  more in the store for a file deleted just after its upload. Changing it later is cheap.
  Revisit if the store ever offers a delete inside our transaction, which S3 does not.

- **J6. A system job reaches data only through `forEachTenant(fn)`**, which runs one
  `withTenant` per workspace (ADR 0002 decision 3). It gets no pool and no other database
  handle. One workspace failing is logged with the tenant ID only, and the loop continues. System
  jobs are a frozen list, `SYSTEM_JOBS`, compared by a test with what is registered. TEN-02
  ships it empty; INFRA-09a adds `outbox-sweep`, the 30-second sweep of section 4. Each later one
  (retention, SLA tick, chat tick, key rotation, and `auth-cleanup`, ADR 0005 K13) is added by
  its own story in a `security` PR.
  The tenant list is read from the global `tenant` table until TEN-01 replaces that read with a
  definer function (`list_tenants()`), with the host lookup decided at G0.

**Forecast.** Prevents the three failures above. Cheap to change: the event names and the list
are ours, and nothing outside the worker depends on the wrapper. Cost now: one more email on a
retried job; one list to keep in step, with a test that fails when it is not. G4: unchanged from
this ADR; the relay's `LISTEN` needs a direct connection, not a transaction-mode pooler. Revisit
when a system job needs a query across workspaces that `forEachTenant` cannot express.

| Check | Story | Fails when |
| --- | --- | --- |
| Spec lint: every `auth.*` type is in `WEBHOOK_EXCLUDED_EVENT_TYPES`; `WebhookEventType` refuses each of them | INFRA-09a | an `auth.*` type can be subscribed to |
| No raw token in `outbox_event`, `audit_event` or a captured log line after each system email | INFRA-09b, IAM-01b, IAM-07 | the raw value is found |
| The job run twice for one event leaves at most one working link | INFRA-09b | both links work |
| A job for workspace A carrying an event ID of workspace B finds no row and sends nothing | INFRA-09b | a mail is sent |
| The verification mail reaches Mailpit; the test polls and fails once 60 s have passed (the PRD's deadline for TEN-01, not a wait) | INFRA-09b, TEN-01 | no mail within one minute |
| A tenant job with no, an empty or a non-UUID tenant ID is in the failed set, and a spy shows its handler never ran | TEN-02 | the handler runs, or the job retries |
| A job for A reads none of B's rows by ID, and an insert labelled B is refused (`42501`) | TEN-02 | either succeeds |
| `SYSTEM_JOBS` equals the registered system jobs | TEN-02, INFRA-09a | a system job exists outside the list |
| In a sweep, A's drain throws and B is still drained | INFRA-09a | B's events wait |
| An event of a listed type with no route is `sent` after one drain, with no job in any queue, and is not `dead` after any number of sweeps (fake clock); `enqueueOutboxEvent` with a type outside `OUTBOX_EVENT_TYPES` throws and no row is inserted; A's drain leaves B's unrouted event untouched | INFRA-09a | the row is retried or becomes `dead`, a job is added, an unlisted type is stored, or B's row changes |
| `afterCommit` runs only after a second connection can read the handler's row; it does not run when the handler throws; when it throws the row stays and the job is retried; it is called with no database handle (added 15 Dec 2026, J5) | TEN-02 | it runs before the commit or after a rollback |
| An `afterCommit` that throws an error whose message, `cause` and an extra property each hold a marker string: the failed job's `failedReason` is exactly `after_commit_failed:<class>`, and neither `failedReason`, `stacktrace` nor a captured log line holds the marker; an `UnrecoverableError` thrown there is not retried (added 15 Dec 2026, J5.1 and J5.2) | TEN-02 | the marker is found, or the message is anything else |
| A handler whose own error holds a marker string, and a real query inside the handler that Postgres refuses and whose parameters hold the marker, in a value with a line break in it (clause added 17 Dec 2026): the failed job's `failedReason` is exactly `handler_failed:<class>` for the first and `handler_failed:<class>:<code>` for the second, and neither `failedReason`, `stacktrace` nor a captured log line holds the marker or the text `params:`. A job that declares `failureReasons: ['known_reason']`: an error whose message is `known_reason` keeps it, and one whose message is `known_reason` with anything added is replaced; the same message thrown from `afterCommit` is replaced; a job whose list holds an entry with a space or an upper-case letter is refused when it is registered. An `UnrecoverableError` from the handler is not retried. The wrapper's `missing_tenant_id` is unchanged (added 15 Dec 2026, J5.4) | TEN-02 | the marker or a query parameter is found, or a message outside the job's list reaches BullMQ |
| A file delete with a fake store that fails its first delete call and records the order of calls, and a fake clock (added 17 Dec 2026, J5, "A stored file is deleted in one way"; the first sentence and the two clock clauses added that day after the delta reviews). `releaseAttachments` in a transaction that then commits: the row carries the mark, one outbox event names it, the store was not called, a download of the file is refused and it cannot be attached. After the failed store call the row is still there and carries the mark. After the retry the object is gone and then the row is gone, and the store's delete was called before the row's `DELETE` every time. The first job run a third time, and the second job run twice, change nothing and do not fail. The second job given a row without the mark deletes nothing. A file released 2 minutes after its row was created: the first run deletes the object and adds no second job; an object written to the same key after that run is deleted, and only then the row, once the clock has passed 15 minutes. A marked row whose second job was dropped: nothing changes for a day, and after the daily job's next run the row is gone. Two tenants: A's delete leaves B's row and B's object untouched, and a job for A that carries B's row ID finds no row and deletes no object | the first story that deletes a stored file: TKT-04 (the clean-up of unattached files), PRV-02a or CHT-06, whichever is built first. The lint half is ADR 0014's "Files" row | a row is deleted while its object remains, a failed store call or an upload link still alive leaves a file with no row, a marked row stays for good, or A's job reaches B's file |
| After the email job completes, no key or value in Valkey (job data, return value) holds the raw token. After a forced failure, with a fake mail transport throwing an error whose message holds the link, neither the job's `failedReason`, its `stacktrace` nor an event captured by a test Sentry transport holds the token; a source test finds no `Sentry.init` under `apps/worker` without `includeLocalVariables: false` (added 15 Dec 2026, J5; the failure half and J5.3 corrected 15 Dec 2026) | INFRA-09b (INFRA-09 was split on 15 Dec 2026: 09a is the relay, 09b the email adapter and this job; the rows above that named INFRA-09 were re-labelled on 15 Dec 2026, each from its story's traceability table) | the token is found, or local variables can be captured |

**Questions Mohsin checks at G0 (added, answered 11 Dec 2026 with the step 2 plan).** Sign-in
emails (verify your address, reset your password, the failed sign-in notice, an invitation) are
sent by the background worker a moment after the action, and are never offered to webhooks:
**accepted.** A retried email carries a fresh link and the earlier one stops working:
**accepted.**

## Context

Every ticket change must leave a record nobody can rewrite (TKT-02), and every side effect of a
change (webhook, email, Slack, chat routing) must happen if the change commits and never if it
rolls back (PRD sections 14 and 15, OPS-03). Erasure (PRV-02) must still be able to remove a
person's words from history. Three failures to prevent: history edited by a bug or an attacker
holding the app's database login; a side effect lost or sent for a change that never happened; a
worker acting on one tenant's event with another tenant's data.

**Forecast.** Prevents rewritten history and lost or phantom side effects. Cost to change later:
the append-only rule and the `(ticket_id, seq)` order are a one-way door once reports and
webhooks depend on them; outbox columns, retry numbers and retention are cheap. Revisit on the
signals under "Revisit when".

## Options

**Keeping history unchangeable**

1. **No UPDATE, DELETE or TRUNCATE privilege for the app roles (chosen).** Postgres refuses the
   statement itself with error `42501`, before it looks at any row. Nothing in application code
   can switch it off.
2. **A trigger that raises on UPDATE and DELETE.** The table owner can disable a trigger,
   TRUNCATE skips row triggers, and it raises a different error. Rejected.
3. **A rule in application code only.** One bug or one stolen login rewrites history. Rejected.

**Letting erasure change history anyway**

1. **One fixed SQL function, run with the rights of a dedicated role that cannot log in and may
   change two columns only (chosen).** The caller picks the ticket, never the statement.
2. **The same function owned by the migrator.** It would run with owner rights over every table,
   and in tests the migrator is a superuser, which skips RLS, so tests would not exercise what
   production runs. Rejected.
3. **A separate login role for the erasure job.** A third password and connection pool, and its
   holder can run any UPDATE the grant allows, not one fixed statement. Rejected.
4. **A role with `BYPASSRLS`.** Banned by ADR 0002.

**Making side effects reliable**

1. **Transactional outbox in Postgres, relayed to BullMQ (chosen).** The event row commits or
   rolls back with the change. A relay hands it to BullMQ, which already does per-consumer
   retries, schedules and dashboards.
2. **Add the BullMQ job straight after COMMIT.** A crash between the two loses the side effect;
   adding it before COMMIT sends effects for changes that roll back. Rejected.
3. **Postgres as the only queue.** No hand-over step, but we would rebuild per-consumer retry
   schedules that BullMQ has. ADR 0001 already chose BullMQ. Rejected.

**Waking the relay.** RLS hides `outbox_event` until a tenant is set, so the relay cannot ask
"which tenants have work?" in one query. (a) Poll every tenant every second: idle load grows with
the tenant count. (b) **A `NOTIFY` doorbell carrying the tenant ID, plus a slow sweep (chosen):**
load follows activity, and the sweep catches a missed doorbell. (c) A BullMQ hint from the API
after COMMIT: can be lost like option 2, and jobs are never enqueued from a request.

## Decision

### 1. `ticket_event`: one row per step

> **Amended by ARCH-05 (see the amendment at the top of this file):** a chat message writes no `ticket_event`, a visitor has no `user` row, and the lock-order sentence that names `chat_session` is replaced.

A row is everything one source changed on one ticket in one go. An agent's submit that sets the
status and adds a reply is one row. Each trigger, automation or macro that then changes the
ticket writes its own row with its own `source`. `ticket` stays the source of truth; the log
explains it. Migration `0012_ticket-events.sql`.

| Column | Type and rule | Meaning |
| --- | --- | --- |
| `tenant_id` | `uuid NOT NULL DEFAULT nullif(current_setting('app.tenant_id', true), '')::uuid REFERENCES tenant (id) ON DELETE CASCADE` | ADR 0002. The default lets helpers omit it; the policy still refuses a wrong value. |
| `id` | `uuid NOT NULL DEFAULT uuidv7()` | ADR 0003. Always made by the database for this table. |
| `ticket_id` | `uuid NOT NULL` | The ticket. |
| `seq` | `integer NOT NULL DEFAULT 0 CHECK (seq >= 1)` | Position in the ticket's history: 1, 2, 3, no gaps. Set by the database (below); a supplied value is ignored. The default is a placeholder: if the trigger is ever missing, the CHECK fails the insert. |
| `source` | `text NOT NULL`, CHECK below | What made the change. |
| `actor_id` | `uuid` (nullable) | The person whose action it was. NULL when no person acted. |
| `comment_id` | `uuid` (nullable) | The comment this step added, if any. Bodies stay in `comment`. |
| `payload` | `jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(payload) = 'object')` | `{"changes":[{"field","from","to"}]}`. IDs, enum values, numbers, booleans and timestamps only. A text field appears as `{"field":"subject"}`, with no value. Never changed after insert, by anyone. |
| `free_text` | `jsonb`, NULL or an object | Text a person typed, keyed by field: `{"subject":{"from":"..","to":".."},"tags":{"from":[..],"to":[..]},"custom_fields":{"<ticket_field id>":{"from":..,"to":..}}}`. The only content erasure removes. |
| `redacted_at` | `timestamptz`, `CHECK (redacted_at IS NULL OR free_text IS NULL)` | When erasure blanked `free_text`. |
| `created_at` | `timestamptz NOT NULL DEFAULT now()` | When it happened. |

- **Payload rule.** `ticket_event.payload` holds only IDs and enum values (plus numbers, booleans
  and timestamps) under a closed Zod allowlist (ARCH-02a, #12); anything personal (subject, tags,
  every custom field value, filenames) goes in `free_text`, which erasure can reach. People copied
  in are recorded as user IDs, never as addresses. The schemas are `ticketEventPayloadSchema` and
  `freeTextSchema` in `@helpdesk/api-spec/events` (ADR 0008 section 11); `appendTicketEvent`
  parses both and refuses a row that fails.
- **Keys.** `PRIMARY KEY (tenant_id, id)`; `UNIQUE (tenant_id, ticket_id, seq)`;
  `FOREIGN KEY (tenant_id, ticket_id) REFERENCES ticket ON DELETE CASCADE`;
  `FOREIGN KEY (tenant_id, actor_id) REFERENCES "user"` and
  `FOREIGN KEY (tenant_id, comment_id) REFERENCES comment`, both with no action (never
  `SET NULL`: that would be an update path into history). Indexes:
  `(tenant_id, actor_id, created_at)` and `(tenant_id, comment_id) WHERE comment_id IS NOT NULL`,
  so deleting tickets in bulk (PRV-03) does not scan the log once per comment.
- **`source`.** Exactly the CLAUDE.md values: `agent`, `end_user`, `ai`, `api`, `system`,
  `rule:trigger:<id>`, `automation:<id>`, `macro:<id>`. Enforced by:
  `CHECK (source ~ '^(agent|end_user|ai|api|system|(rule:trigger|automation|macro):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$')`
  where the ID is the rule's lower-case UUID, and
  `CHECK (source NOT IN ('agent', 'end_user') OR actor_id IS NOT NULL)`.
  `macro:<id>` rows carry the agent who applied the macro as `actor_id`. There is no foreign key
  to the rule: history must outlive a deleted rule. The API shows the rule's current name, or
  "Deleted trigger" (macro, automation) when it is gone.
- **Changes made by a customer** (an email reply, a reopen from the portal, a chat message, a
  web form submission) are `end_user`, with the customer's user ID as `actor_id` (Mohsin, G0,
  9 Dec 2026; question 1). Never `system` and never `agent`. `system` is only for steps no
  person took (a worker job, a merge side effect).
- **The source says what kind of thing acted, never the person's role.** An admin or owner who
  changes a ticket by hand is `agent` with their user ID as `actor_id`; that includes the tickets
  moved when an admin deletes a group (ADM-01, Mohsin, 9 Dec 2026). There is no `admin` or
  `owner` source.
- **Who picks `agent` or `end_user`.** The caller of the use case (a handler, a worker job)
  passes the source. It is never read from a body field, header or query parameter. A staff-only
  operation (ADR 0008 section 5) passes `agent`, as `templates/api-route.md` does. An operation
  a customer can call passes `end_user` when the actor's role is end user and `agent` when it is
  owner, admin or agent. An email reply, a web form submission and a chat message are `end_user`
  with the person who wrote as actor; a chat visitor always has a user row because
  `ticket.requester_id` is NOT NULL. The use case refuses `agent` with an end-user actor and
  `end_user` with a staff actor (tested by TKT-01a).
- **Not yet in the database.** `0012_ticket-events.sql` as merged has the list without
  `end_user` and the actor rule for `agent` only, so an `end_user` insert fails the CHECK today.
  A new migration (the next free number; never edit `0012`) replaces both CHECKs with the two
  above and updates the two comments on `source` and `actorId` in
  `packages/db/src/schema/tickets.ts`. Rules for it:
  - The two CHECKs in `0012` have no name, so Postgres named them. Read the real names from
    `pg_constraint` first (expected `ticket_event_source_check` and `ticket_event_check1`; do
    not assume). Give the replacements names: `ticket_event_source_values` and
    `ticket_event_person_has_actor`.
  - Drop and add in one transaction. The down migration restores the two old rules and fails,
    on purpose, if an `end_user` row exists.
  - No row has to change: both new rules accept every row the old ones did.
  - Tests, in `packages/db`: `end_user` with an actor inserts; `end_user` without an actor is
    refused; `admin` is refused.
  - Security review applies (`packages/db/migrations/**`).
  - **Carried by TKT-01a (#27)**, not by ARCH-02a: TKT-01a writes `appendTicketEvent`, the only
    writer of this table, so the helper's source type and the CHECK land together, and it merges
    before every story that records a customer's change (EML-01, WEB-01, CHT-02, the portal
    reply). Until then the contract (`EventSource`, ADR 0008) is one value ahead of the database.
- **Order.** `seq` is assigned by a `BEFORE INSERT` trigger, `ticket_event_assign_seq()`, the same
  idea as `next_ticket_number()` in ADR 0003: it locks the ticket row (`FOR NO KEY UPDATE`), then
  sets `seq` to the ticket's highest `seq` plus 1. Writers to one ticket therefore queue, and the
  unique key refuses a duplicate whatever the code does. History reads are
  `ORDER BY seq`. It relies on the default isolation level (READ COMMITTED), which `withTenant`
  uses. **Lock order:** a transaction that will write a `ticket_event` locks the ticket row
  before any `chat_session` row (`lockTicket(tx, ticketId)` first in the use case), or two chat
  flows can deadlock. The function runs as the caller (not `SECURITY DEFINER`), so RLS and the
  caller's grants apply; its body, as checked by hand:

```sql
CREATE FUNCTION ticket_event_assign_seq() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  PERFORM 1 FROM public.ticket
    WHERE tenant_id = NEW.tenant_id AND id = NEW.ticket_id
    FOR NO KEY UPDATE;
  SELECT coalesce(max(seq), 0) + 1 INTO NEW.seq
    FROM public.ticket_event
    WHERE tenant_id = NEW.tenant_id AND ticket_id = NEW.ticket_id;
  RETURN NEW;
END $$;
CREATE TRIGGER ticket_event_assign_seq BEFORE INSERT ON ticket_event
  FOR EACH ROW EXECUTE FUNCTION ticket_event_assign_seq();
```

### 2. Append-only by grants

```sql
REVOKE ALL ON ticket_event FROM PUBLIC, helpdesk_api, helpdesk_worker;
GRANT SELECT, INSERT ON ticket_event TO helpdesk_api, helpdesk_worker;
```

UPDATE, DELETE, TRUNCATE, `SELECT ... FOR UPDATE` and `INSERT ... ON CONFLICT DO UPDATE` all raise
`42501` for both roles, even when they match no row. No trigger is involved. RLS is enabled and
forced with the exact ADR 0002 policy. No later migration may use `GRANT ... ON ALL TABLES`.

**What append-only does not mean.** Deleting a whole ticket (retention, PRV-03) deletes its
events through the foreign key, which needs no DELETE grant on `ticket_event`. A ticket's history
goes only with the ticket, and that deletion is counted in the audit log (ADR 0007). A ticket an
agent deletes is only marked deleted and keeps its history; the purge function removes it 30 days
later, or earlier when an admin asks (TKT-09, question 2).

### 3. Erasure (PRV-02) without UPDATE grants

Arrives with PRV-02a as its own migration (next free number), not in this story's build:

- Role `helpdesk_maintenance`: `NOLOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT NOCREATEDB NOCREATEROLE`,
  owns no table. Grants: `USAGE` on the schema, `SELECT` on `ticket_event`,
  `UPDATE (free_text, redacted_at)` on `ticket_event`. Nothing else here (ADR 0007 adds its own).
- Function `erase_ticket_event_free_text(p_ticket_id uuid) RETURNS integer`: `SECURITY DEFINER`,
  `SET search_path = pg_catalog, pg_temp`, every table written as `public.<name>`, owned by
  `helpdesk_maintenance`. It raises `42501` when `app.tenant_id` is unset, then sets
  `free_text = NULL, redacted_at = now()` on that ticket's rows in the current tenant and returns
  the count (for the audit record). `REVOKE ALL ... FROM PUBLIC`; `GRANT EXECUTE` to
  `helpdesk_worker` only.
- Because the owner is an ordinary role, RLS applies inside the function: it can only reach the
  tenant in `app.tenant_id`. Because of the column grant, even a wrong function body could not
  change `payload`, `source`, `actor_id`, `seq` or `created_at`. Statuses, times and who did what
  survive erasure, which is what "tickets keep their statistics" needs. `actor_id` keeps
  pointing at the user row, which erasure turns into "Erased user".
- To hand the function to the role, a migrator that is not a superuser (managed Postgres, G4)
  runs, in the same migration: `GRANT helpdesk_maintenance TO CURRENT_USER WITH SET TRUE, INHERIT
  FALSE`; `GRANT CREATE ON SCHEMA public TO helpdesk_maintenance`; `ALTER FUNCTION ... OWNER TO
  helpdesk_maintenance`; then revokes both grants.

### 4. `outbox_event`

> **Amended by ARCH-05 (see the amendment at the top of this file):** the outbox also carries `conversation.*` events (A1, A3, A4), and the event ID is sent as `webhook-id`.
>
> **Amended by ARCH-06 (see the second amendment at the top of this file):** the outbox also carries the internal `auth.*` events, which are never sent to webhooks (J1 to J4); "the consumer sets the tenant" is done by the tenant-job wrapper (J5); the 30-second sweep is the system job `outbox-sweep` (J6).

Migration `0013_outbox.sql`. Not append-only: the worker marks rows.

| Column | Type and rule | Meaning |
| --- | --- | --- |
| `tenant_id` | as `ticket_event.tenant_id` | Every row has it; the worker sets `app.tenant_id` from it before acting. |
| `id` | `uuid NOT NULL DEFAULT uuidv7()` | The event ID. It is the consumer idempotency key and the webhook `X-Helpdesk-Event-Id`. |
| `type` | `text NOT NULL CHECK (type ~ '^[a-z][a-z_]*\.[a-z][a-z_]*$')` | `resource.action` from PRD section 15, for example `ticket.status_changed`. |
| `payload` | `jsonb NOT NULL DEFAULT '{}'`, an object | Thin: IDs, enum values and `ticket_event_seq`. No names, email addresses or message text. |
| `status` | `text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'dead'))` | `sent` = handed to BullMQ. `dead` = the dead-letter state. |
| `attempts` | `integer NOT NULL DEFAULT 0 CHECK (attempts >= 0)` | Hand-over attempts so far. |
| `available_at` | `timestamptz NOT NULL DEFAULT now()` | Not claimed before this time (backoff). |
| `last_error` | `text CHECK (char_length(last_error) <= 200)` | An error code, never payload content. |
| `created_at` | `timestamptz NOT NULL DEFAULT now()` | |
| `published_at` | `timestamptz`, `CHECK ((status = 'sent') = (published_at IS NOT NULL))` | When it was handed over. |

- `PRIMARY KEY (tenant_id, id)`. Indexes: `(tenant_id, available_at, id) WHERE status = 'pending'`
  and `(tenant_id, id) WHERE status = 'dead'`. RLS enabled and forced, ADR 0002 policy.
  `GRANT SELECT, INSERT, UPDATE, DELETE` to both roles, like every other table.
- The same migration adds the foreign key that `0009` left open:
  `webhook_delivery (tenant_id, event_id) REFERENCES outbox_event (tenant_id, id) ON DELETE CASCADE`,
  added `NOT VALID`, then `VALIDATE`d, with the index `webhook_delivery_event_idx` on
  `(tenant_id, event_id)` so the cascade from retention deletes does not scan `webhook_delivery`.
  Both run in the one migration transaction, so the pair gives no locking benefit; it must not be
  copied for a large populated table (there, `VALIDATE` goes in a later migration). Checked by
  hand (Postgres 18.7): a migrator that is the owner but not a superuser validates a foreign key
  under the table's forced RLS, so with `app.tenant_id` unset it sees no row and accepts orphans.
  Here that is harmless (demo data only before G4, and the down empties the table); for any later
  foreign key it is not: the rule is ADR 0002, section "Migrations under forced RLS". The two-tenant
  seed must insert an `outbox_event` row first and use its ID.
- **Down loses the delivery log.** `0013_outbox.down.sql` empties `webhook_delivery` (with
  `TRUNCATE`, which RLS does not filter) as well as dropping `outbox_event`: every delivery attempt
  points at an outbox event, and orphans would fail the `VALIDATE` when `0013` is applied again.
  Header: `Reversible: yes, loses the webhook delivery log`. Keeping the rows was rejected: the
  only way back up would be to leave the key `NOT VALID` or to invent outbox rows.
- **Written in the same transaction.** A use case does all of this inside one `withTenant`: lock
  and change the ticket, update `ticket_metrics`, `appendTicketEvent(tx, ...)`, then
  `enqueueOutboxEvent(tx, ...)` once per event name. One COMMIT or one ROLLBACK covers them all.
  No use case calls BullMQ, sends email or makes an HTTP request.
- **Doorbell.** An `AFTER INSERT` row trigger runs `pg_notify('outbox_event', NEW.tenant_id::text)`.
  Postgres delivers it only at COMMIT, once per tenant per transaction, and not at all on
  ROLLBACK.
- **Claim.** The relay (`apps/worker/src/outbox/`) holds one direct connection that runs
  `LISTEN outbox_event`. For each tenant ID it hears, and for every tenant in a sweep every
  30 seconds (a BullMQ Job Scheduler, which also serves as the retry timer), it runs
  `drainOutbox(tenantId)`: inside `withTenant(tenantId)`,
  `SELECT ... FROM outbox_event WHERE status = 'pending' AND available_at <= now() ORDER BY
  available_at, id LIMIT 100 FOR UPDATE SKIP LOCKED`, so two relays never take the same row and
  RLS shows only that tenant's rows. For each row it validates `type` and `payload` against
  `@helpdesk/api-spec/events`, adds one BullMQ job per interested queue with
  `jobId = outbox_event.id` and data `{ tenantId, eventId }`, then sets `status = 'sent'`,
  `published_at = now()`, `attempts = attempts + 1`, and commits. It repeats until no row is left.
- **Delivery is at least once.** If the relay dies after adding jobs and before COMMIT, the rows
  stay `pending` and are handed over again. So every consumer must be safe to run twice for the
  same key, **`outbox_event.id` plus the consumer's name**: BullMQ drops a second job with the
  same `jobId` while the first exists, and the consumer either upserts by event ID, or records
  `(tenant_id, event_id, target)` under a unique key in the same transaction as its effect, or
  (for a send it cannot undo) passes the ID to the receiver. Each consumer story names which.
  Order is best effort: a consumer that needs order compares `ticket_event_seq`.
- **The consumer sets the tenant.** A job runs `withTenant(job.data.tenantId)` and loads the
  outbox row by `eventId`. A wrong pair finds no row under RLS and the job fails closed.
  Consumers read current rows for names and text, so an erased person's data is never re-sent.
- **Retries and dead letters, two levels.**
  1. _Hand-over._ A row the relay cannot hand over (unknown `type`, payload fails its schema)
     gets `attempts + 1`, `last_error`, and a new `available_at`: now plus
     `least(3600, 10 * 4^(attempts - 1))` seconds, that is 10 s, 40 s, 160 s, 640 s, 2560 s, then
     hourly. After the 8th failure it becomes `dead`. If Valkey or Postgres is down, the whole
     batch rolls back and no attempt is counted: an outage never dead-letters events.
  2. _Side effect._ A failing consumer job is retried by BullMQ with that queue's own backoff
     (webhooks: the INT-01 schedule) and then stays in the queue's failed set.
     `dead` rows and failed jobs together are the dead-letter queue of OPS-03; an admin can
     requeue either, keeping the event ID.

### 5. Retention, growth and partitioning

- **No partitioning now.** `ticket_event` is read by ticket and deleted by ticket, never by age,
  so time partitions would not help, and a time partition key would have to join every unique
  key, which breaks `UNIQUE (tenant_id, ticket_id, seq)`. The PRD's largest tenant (100,000
  tickets, 1 million comments) is about 3 million rows, around 1 GB with indexes. Partitions also
  appear as tables to the table-list test and the RLS lint. If it is ever needed, partition by
  `HASH (tenant_id)`: every key already starts with `tenant_id`.
- `ticket_event` rows live as long as their ticket. `outbox_event`: the nightly retention job
  deletes `sent` rows after 14 days (the webhook delivery-log window, so redelivery still finds
  the event) and `dead` rows after 30 days, per tenant.

### 6. Where the code goes

> **Amended by ARCH-06 (see the second amendment at the top of this file):** INFRA-09a builds `enqueueOutboxEvent`, `drainOutbox` and the relay; INFRA-09b builds `sendEmail` and the system email job (J4; the two story names corrected 15 Dec 2026).

| What | Where | Built by |
| --- | --- | --- |
| `appendTicketEvent(tx, { ticketId, source, actorId, commentId?, payload, freeText? })`, returning `{ id, seq }`; `lockTicket(tx, ticketId)` | `packages/services/src/events/` | backend-dev, with TKT-01 and TKT-02 |
| `enqueueOutboxEvent(tx, { type, payload })`, `drainOutbox(tenantId, publish)` | `packages/services/src/outbox/` | backend-dev |
| The relay: listener, sweep scheduler, event-to-queue routing | `apps/worker/src/outbox/`, `apps/worker/src/schedulers/` | backend-dev |
| Zod schemas: `ticket_event` payload and free text, each outbox event | `packages/api-spec/src/events/` | ARCH-02a (#12) |
| Typed mirror | `packages/db/src/schema/tickets.ts` (`ticket_event`), `outbox.ts` | this story's build run |

Helpers take `tx` and never a tenant ID. Only these helpers insert into the two tables.

**Build run for this story.** Three expand migrations, each with a `.down.sql` that drops what it
added (data lost) and the header `Phase: expand. Reversible: yes` (`0013` adds "loses the webhook
delivery log", above): `0012_ticket-events.sql`,
`0013_outbox.sql`, `0014_audit.sql` (ADR 0007). `0001` to `0011` are not edited. In
`TENANT_TABLES`: `ticket_event` after `ticket_metrics`; `outbox_event` in a new group before
`webhook` (its seed row must exist before `webhook_delivery`); `audit_event` in a new last group.
`seedTwoTenants()` inserts one row per tenant in each. Every table and policy gets its comment.

### Differences from PRD section 14

`ticket_event.changes` is `payload` plus `free_text` and `redacted_at`; `seq` is added. "The
erasure role" is the owner of one function, not a login. `outbox_event` gains `status`,
`attempts`, `available_at` and `last_error`.

## Consequences

- No story writes ordering, retry or "did it commit?" logic: the database and the relay own it.
- The ARCH-01a leak test runs `UPDATE` and `DELETE` on every table in `TENANT_TABLES` and expects
  zero rows. On `ticket_event` and `audit_event` those statements now raise `42501`, which is a
  stronger refusal, but that test fails until test-engineer lets it accept `42501` for
  append-only tables. The story's "no change to those tests" cannot hold for that one test;
  reported to the orchestrator before the build run.
- `UNIQUE (tenant_id, ticket_id, seq)` exists, but because the trigger replaces any supplied
  `seq`, copying a row with a new `id` still works (the positive control in the story's test).
- Webhooks and emails show a record as it is when delivered, not as it was when the event
  happened. A worker outage delays side effects; it does not lose them.
- G4: the relay's `LISTEN` needs one direct connection, not a transaction-mode pooler. The
  migrator needs `CREATEROLE`, as today. Nothing else blocks the move.

## How it is tested (fitness checks)

- `packages/db/src/append-only.integration.test.ts` (this story): UPDATE and DELETE on
  `ticket_event` raise `42501` as each app role and the row is unchanged; INSERT works.
- `lintRls()`, the leak test and the table-list test cover both tables once they are in
  `TENANT_TABLES` and the seed (leak test change above).
- The constraints (`source` CHECK, the unique `seq`, the `status` and `published_at` CHECK) are
  in the migrations: the database refuses whatever the code does.
- **Checked by hand, not yet by a committed test** (throwaway script, Postgres 18.7, migrator
  without superuser, 9 Dec 2026): every statement in section 2 raises `42501`; 200 inserts from 8
  parallel writers on one ticket gave `seq` 1 to 201 with no gap and no error; an insert that
  supplies a duplicate `seq`, or none, gets the next one, and with the trigger dropped the insert
  fails the CHECK; the erasure function changed 1 row in its own tenant and none for a ticket of
  the other tenant, a variant with no tenant filter of its own still could not reach the other
  tenant (RLS), and a variant that tried to update `source` got `42501`; the owner hand-over in
  section 3 worked as written; deleting a ticket removed its events; the doorbell fired once
  after COMMIT and not after ROLLBACK; the claim query returned one tenant's rows. The script is
  thrown away; these become the committed tests listed next.
- **Round trip, checked by hand** (fix round 1, Postgres 18.7, migrator both superuser and
  non-superuser owner): migrate, `seedTwoTenants()`, run the `0014`, `0013`, `0012` downs, migrate
  again. It succeeds, `webhook_delivery` is empty, and the key is valid with its index. With the
  old down (rows kept), the superuser migrator fails the `VALIDATE` and the non-superuser one
  accepts the 2 orphan rows (above).
- **Tests later stories must add:** a catalog test that the app roles hold no UPDATE, DELETE,
  TRUNCATE, REFERENCES or TRIGGER privilege and no column-level UPDATE on `ticket_event` and
  `audit_event` (test-engineer, with the build run); parallel writers stay gapless (TKT-02); a
  relay killed between enqueue and COMMIT produces one effect, two relays never claim one row,
  and a rolled-back change leaves no outbox row (the outbox helper story); erasure in tenant A
  leaves tenant B unchanged (PRV-02a); a boundary rule that `apps/api` does not import `bullmq`.

## Revisit when

`ticket_event` passes 500 million rows or its vacuum time hurts; the oldest `pending` outbox row
is regularly older than 60 seconds; there are more than about 5,000 tenants (sweep cost); p95 of
a ticket write shows waits on the ticket row lock; or a consumer needs strict ordering.

## Questions Mohsin checks at G0

1. **Answered (Mohsin, 9 Dec 2026): add `end_user`.** Changes made by a customer get the
   source `end_user` with the customer as actor (section 1; CLAUDE.md list updated by meta PR
   #168). The question was: changes made by a customer have no `source` value; add `end_user`
   to the CLAUDE.md list (recommended), or keep recording them as `system` with the customer as
   actor?
2. **Answered (Mohsin, 10 Dec 2026): yes, and an agent's delete is a soft delete.** Agents
   only soft-delete. A deleted ticket sits in a recoverable "Deleted tickets" view, as in
   Zendesk, hidden from every other view and from search. It is removed for good 30 days after
   it was deleted, or earlier by an admin, through the same purge function as retention
   (PRV-03): one path removes a ticket and its history, and it writes the count to the audit
   log. New P1 story TKT-09 (PRD PR #173). What this ADR fixes for TKT-09: a soft-deleted
   ticket keeps every `ticket_event`; the delete and the restore are each a `ticket_event`;
   no role gains a DELETE grant on `ticket_event` (section 2 stands). The question was: is it
   acceptable that deleting a ticket under retention (PRV-03) deletes its history too, with
   only the count kept in the audit log?
3. Erasure removes typed text (old and new subjects, text fields) from history and keeps
   statuses, times and who acted. Is that the right line?
4. Webhooks and emails carry the record as it is at delivery time, because outbox events hold IDs
   only. Acceptable, including for redelivery?
5. Is the role name `helpdesk_maintenance` final? Role names are hard to change later.
6. Keep handed-over outbox rows 14 days and dead ones 30 days? The two numbers are linked: the
   foreign key cascades, so the webhook delivery log shown to admins is also kept 14 days.
   Changing one changes the other.
7. History shows a rule's current name, or "Deleted trigger" once it is gone. Acceptable, or
   should each event keep the name as it was?
8. Build the erasure role and function with PRV-02a in P6 (recommended, with their own tests), or
   earlier so they are proven under CI before G0?
9. Is every difference from PRD section 14 listed above acceptable?
