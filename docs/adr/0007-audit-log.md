# ADR 0007: The audit log is an append-only table per tenant, written with the action it records and emptied only by a fixed 400-day function

- Status: Proposed. Accepted when Mohsin signs gate G0.
- Deciders: Mohsin, on the architect's recommendation. Needs security review (CLAUDE.md rule 5).
- Story: ARCH-01b (#113). Designs PRV-04, which is built in P6. Builds on ADR 0002 (tenancy),
  ADR 0003 (IDs) and ADR 0006 (append-only by grants, the `helpdesk_maintenance` role).
- **Amended on 11 Dec 2026 (ARCH-06) to record the G0 decisions of 10 Dec 2026:** no IP hash;
  the IP and the user agent are blanked at 30 days. See "Amendment" below. Lines it replaces are
  marked **Superseded (G0, 10 Dec 2026)** where they stand. The amendment also lists the audit
  actions the step 2 stories add or change (13 Dec 2026).
- Longer than one page on purpose: it carries the columns the build run follows literally.

## Amendment (G0 decisions of 10 Dec 2026, recorded by ARCH-06 on 11 Dec 2026): no IP hash

Mohsin decided at gate G0 on 10 Dec 2026 (question 1, option C): the real IP address is kept for
30 days and then deleted, and **no hash of it is kept** in the audit log (it matches PRIV-01).
The same day he decided question 2 (option B): the user agent is blanked at 30 days with the IP,
by the same purge. Both are in the gate file and in PRD section 14 (the `audit_event` row); this
ADR's text was never changed. This amendment changes it; effective when it merges. Not taken:
this ADR as first written (in clear for 30 days, then a keyed hash until day 400) and the PRD's
earlier row (a hash only).

| # | Where | Said | Now |
| --- | --- | --- | --- |
| 1 | Section 1, the `ip_hash` row | the column, and the key `AUDIT_IP_HASH_KEY` | **Dropped.** The column exists from migration `0014` and is removed by INFRA-12's migration. No code writes it. There is no `AUDIT_IP_HASH_KEY` |
| 2 | Section 1, the `user_agent` row | "Kept for the row's life" | Blanked at 30 days with `ip` (G0 question 2, option B) |
| 3 | Section 3 | the helper "computes `ip_hash`, cuts the user agent" | The helper cuts the user agent and writes `ip` and `user_agent` only. INFRA-12 builds `recordAuditEvent` and the helper that records a failed action in its own transaction; TEN-01 is the first caller |
| 4 | Section 4 | `UPDATE (ip, ip_hash, user_agent)`; the purge "sets `ip = NULL`"; erasure "blanks `ip`, `ip_hash` and `user_agent`" | `UPDATE (ip, user_agent)`; the purge sets `ip = NULL` and `user_agent = NULL` on rows older than 30 days; erasure blanks `ip` and `user_agent` |
| 5 | Section 5 | the IP filter "reads that row's `ip_hash` and matches it exactly" | It reads that row's `ip` and matches it exactly inside the date range. It works for the 30 days the address exists; after that an address cannot be searched, and the PRV-04 screen says so |
| 6 | "Differences from PRD section 14" | `ip` "in clear for 30 days; the PRD lists only `ip_hash`" | No difference is left on these columns: the PRD row now lists `ip` and `user_agent`, cleared after 30 days, and no hash |
| 7 | Consequences | "inside Better Auth's request transaction (ADR 0005)" | Inside the use case's own tenant transaction, with the same `tx` as the change. There is no transaction per request (ADR 0005 K6) |
| 8 | Consequences, G4 | "`AUDIT_IP_HASH_KEY` moves to the secrets manager" | No such key exists. Nothing in this ADR blocks the G4 move |
| 9 | Questions 1, 2 and 4 | open | Answered: 1 is C, 2 is B (both above); 4 is yes, without the hash |

**Forecast.** Prevents an identifier that links a person's sessions being kept for 400 days.
Cheap to change today: nothing writes the column yet. After real rows exist, bringing a hash
back cannot cover the rows already written. Cost: "same address as this entry" finds nothing
older than 30 days.

| Check | Story | Fails when |
| --- | --- | --- |
| `audit_event` has no `ip_hash` column after the migration; the down file restores it; the up, down, up round trip passes | INFRA-12 | the column remains, or the down fails |
| `recordAuditEvent` keeps only the allowlisted keys and throws on an unlisted action; workspace A's rows are invisible to B; UPDATE and DELETE are refused (`42501`) | INFRA-12 | an unlisted key is stored, or a row crosses |
| With rows backdated through the fixture's migrator connection to 31 and 29 days: the purge blanks `ip` and `user_agent` on the 31-day row only, and leaves B's 31-day row alone | PRV-04 | the user agent survives, or a row of B changes |
| `same_ip_as` returns A's rows with that address inside 30 days, none older, and never a row of B | PRV-04 | an older row or a foreign row is returned |

Follow-ups: the G0 gate file's G4 line still names `AUDIT_IP_HASH_KEY` (orchestrator); the gate
note gave the column drop to IAM-01, and the step 2 plan moved it to INFRA-12 with the helper.
The audit action for a change of role is `user.role_changed` (section 1, and `auditActions` in
the contract): IAM-07 renames it from `membership.role_changed` in its security PR, because ADR
0005 as amended has no `membership` table (corrected 13 Dec 2026, when IAM-07's refinement took
the rename; until IAM-07 merges the contract still carries the old name).

**Audit actions the step 2 stories add or change** (added 13 Dec 2026, code review of PR #258,
finding 2). `recordAuditEvent` throws on an unlisted action and drops an unlisted key (section
3), so each row below must be in `auditActions`
(`packages/api-spec/src/events/event-payloads.ts`) before its first caller runs. On `main`
today `session.revoked` allows `details: ['reason']` only, the role change is still
`membership.role_changed`, and none of the new actions exists (read in the file at commit
`1705700`). Each story makes its change in its own contract change, in a `security` PR.

| Action | Area | Keys allowed | Change | Story |
| --- | --- | --- | --- | --- |
| `session.revoked` | `sign_in` | details `reason`, `sessions_revoked` | gains `sessions_revoked` (ADR 0005 K8) | IAM-01a |
| `password.reset` | `sign_in` | details `sessions_revoked` | new | IAM-01b |
| `email.verified` | `sign_in` | none | new | TEN-01 |
| `sign_in.locked` | `sign_in` | none | new (added 17 Dec 2026, D69; ADR 0005 K6 item 4) | IAM-01b |
| `sign_in.unlocked` | `sign_in` | none | new (added 17 Dec 2026, D69) | IAM-01b |
| `verification_link.reissued` | `sign_in` | details `address_changed` | new (added 17 Dec 2026, D70; ADR 0005 K14.6) | INFRA-33 |
| `signup_email.changed` | `sign_in` | details `change_number` | new (added 17 Dec 2026, D79; ADR 0005 K14.6) | TEN-01 |
| `workspace.created` | `settings` | after `subdomain`, `timezone` | new | TEN-01 |
| `user.role_changed` | `team` | before `role`; after `role`; details `sessions_revoked` | renamed from `membership.role_changed`, keys unchanged | IAM-07 |
| `user.deactivated` | `team` | details `sessions_revoked` | new | IAM-07 |
| `invitation.created` | `team` | after `role`, `group_id` | new | IAM-07 |
| `invitation.accepted` | `team` | details `existing_account`, `sessions_revoked` | new | IAM-07 |
| `invitation.revoked` | `team` | details `reason` (corrected 15 Dec 2026; it read "none") | new | IAM-07 |

- Already listed and used unchanged by step 2: `session.created`, `session.failed`,
  `two_factor.enabled`, `two_factor.reset`, `recovery_codes.regenerated`.
- **What the sign-up rule changes here** (rewritten 17 Dec 2026, D74 and D77; ADR 0005
  K14.11). `email.verified` is written by `markEmailVerified`, in the transaction that
  verifies. It no longer stands for a first password: that is set at sign-up and has no
  row of its own, `workspace.created` covers it. `session.created` gains three `method`
  values: `sign_up` (the hand-over, which gives a held session), `email_verification`
  (`verifyEmail`) and `email_change` (`changeSignUpEmail`, which replaces the browser's
  held session; D79); a sign-in that carries the link's token is `password`. The key is not
  limited to a list in code: the comment above `auditActions` names the values
  (`password`, `google`, `apple`; read in `event-payloads.ts`, 17 Dec 2026), and TEN-01
  adds all three to that comment in the contract change that adds `email.verified`.
  `workspace.created` keeps its area and keys; its actor is `anonymous` (section 1, the
  `actor_type` row). A portal sign-up, a reset request, a resend of the verification email
  and a refused link (ADR 0005 K14.11) write no audit row. A sign-in by a person
  who has not verified yet is a `session.created` or a `session.failed` row like any
  other, with no reason code of its own.
- **What D69, D70 and D79 add** (added 17 Dec 2026; ADR 0005 K6 item 4 and K14.6).
  - `sign_in.locked` is written by the transaction that sets `"user".sign_in_locked_at`,
    with `recordAuditEvent(tx, ...)` (section 3, a refusal that commits). Its actor is
    `anonymous`: the third wrong password proves nobody (corrected 17 Dec 2026, D71: the
    tenth). Its target is the person, and its IP address and user agent are those of the
    request that brought the third. One row per lock, also for a person who has not
    verified, who gets the row and no email.
  - `sign_in.unlocked` is written by `setPersonPassword` when it clears the column, in
    the transaction that sets the new password, beside that use case's own row
    (`password.reset`, `invitation.accepted`, or the row WEB-04 adds for a changed
    password). Its actor and request are the `audit` argument's, as for `revokeSessions`:
    for a reset, the person, as `user` (D29).
  - Neither has a key. A `session.failed` row for a locked person has no reason code of
    its own, like the row for an unverified person: the `sign_in.locked` row before it
    says why.
  - `verification_link.reissued` is written by INFRA-33's command when support sends its
    link, which lets the person set a new password (ADR 0005 K14.6); the command's
    `session.revoked` row, reason `verification_reissued`, stands beside it. Its actor is `system` and its `ip` and `user_agent` are NULL
    (`request: null`, which only code under `apps/worker/**` may write, section 3): the
    command runs by hand in the worker, and the MVP has no operator identity inside a
    workspace (section 6). `address_changed` is `true` or `false`; the row holds no
    address, old or new. Not taken: a fourth `actor_type` for support, which is a
    change to the column's CHECK and to PRD section 14, and belongs to the staff
    console's ADR (section 6).
  - `signup_email.changed` (added 17 Dec 2026, D79) is written by `changeSignUpEmail`,
    in the transaction that changes the address of a sign-up that is not yet verified
    (ADR 0005 K14.6), with `recordAuditEvent(tx, ...)`. Its actor is `user`: the person
    of the held session that asked, with that request's IP address and user agent. That
    person has proven the sign-up password in that browser and no mailbox, and the
    action's name records it: no row of this action is written for a verified person.
    `change_number` is 1, 2 or 3; the row holds no address, old or new. The
    `session.revoked` row beside it has the reason `signup_email_changed`.
- The area of `user.deactivated` and the three `invitation.*` actions is `team` (confirmed
  15 Dec 2026; corrected 15 Dec 2026: no longer inferred): who is on the staff, and with what
  role. `session.revoked` stays `sign_in` whatever its reason.
- `invitation.revoked` is written for every way an invitation ends before it is used (added
  15 Dec 2026): an admin's cancel, a refused acceptance, and the deactivation or role change
  of the person it was sent to (ADR 0005 K9, K10). Its `reason` says which (corrected
  15 Dec 2026, security review: the action kept no key, so the row did not say). It is one of
  four fixed codes, never text: `revoked_by_admin` (an admin's cancel), `acceptance_refused`
  (ADR 0005 K10, steps 4 and 5), `person_deactivated` and `role_changed` (ADR 0005 K9). A
  fifth is added by the story that adds its caller, in the comment above `auditActions`.
- `reason` on `session.revoked` is one of twelve fixed codes, never text: `signed_out`,
  `password_reset`, `two_factor_enabled`, `recovery_codes_regenerated`, `two_factor_reset`,
  `role_changed`, `deactivated`, `admin`, `invitation_accepted` (ADR 0005 K8), and, added
  17 Dec 2026, `email_verified` (TEN-01: verification ends every held session, ADR 0005
  K14.4), `verification_reissued` (INFRA-33, ADR 0005 K14.6) and `signup_email_changed`
  (TEN-01: a change of address on the holding page ends every session of the person,
  ADR 0005 K14.6; D79). A thirteenth is added by the story that adds its caller, in the
  comment above `auditActions`.
- The row's actor, IP address and user agent come from the `audit` argument of
  `revokeSessions` (ADR 0005 K8); its target is the person whose sessions ended.
- No row holds an email address, a name, a token or a link (section 1). An invitation is
  named by its ID as the row's target, never by the invitee's address.

| Check | Story | Fails when |
| --- | --- | --- |
| Each action in the table above is in `auditActions` with exactly that area and those keys (a contract test), and an integration test reads the row back after the action with every listed key present and no other; the same action at workspace B writes nothing into A's log | the story named in the table | an action is unlisted (the helper throws), a listed key is dropped, an unlisted key is stored, or a row crosses |
| A refusal that commits is audited in the transaction that refuses (added 17 Dec 2026, section 3; a fake clock for the sign-in backoff, never a real wait). (a) Three wrong passwords for one verified person at workspace A leave three `session.failed` rows (corrected 17 Dec 2026, D71: the numbers in (a) to (c) were ten and nine). In IAM-01a they leave no `outbox_event` row: the lock is not built yet. From IAM-01b the third also leaves one `sign_in.locked` row and one `outbox_event` row of type `auth.sign_in_failures_noticed`, and a person who has not verified gets the three rows, the `sign_in.locked` row and no `outbox_event` row (ADR 0005 K6 item 4 and K14.5). (b) With two failures already recorded and `INSERT` on `audit_event` then revoked from the API role in the test's own database, the third wrong password and then the right one both answer 500, `session.failed` still counts two, and no `auth_session` row exists afterwards; from IAM-01b the person is also not locked and no `outbox_event` row exists (corrected 17 Dec 2026, code review of PR #326, finding 2, and D69: the outbox half belongs to the story that writes the row). (c) From IAM-01b: with `INSERT` on `outbox_event` revoked instead, the third wrong password answers 500, `session.failed` still counts two, and the person is not locked and `failed_sign_in_count` is still 2. (d) Read as workspace B, `audit_event` and `outbox_event` show none of A's rows, and a wrong password at B adds no row at A. (e) A source test: the `signIn` use case's file does not name `recordFailedAuditEvent`. (f) A sign-in answered 429 leaves no `session.failed` row, whether the IP address's waiting places were full or another sign-in for the same address was in progress (added 17 Dec 2026, section 3 item 5; the second case with D71) | IAM-01a: (a), (b), (d), (e) and (f). IAM-01b (#322): (c), and the lock halves of (a) and (b) | the row is written in a second transaction, a lock commits without its audit row or its email or the other way round, an audit failure answers a wrong password and a right one differently, or a row crosses |
| A call to `recordAuditEvent`, to the failed-action helper or to `revokeSessions` without `request` fails to compile (a type test); `request: null` stores NULL in `ip` and `user_agent` (added 15 Dec 2026, section 3) | INFRA-12 (the two helpers), IAM-01a (`revokeSessions`) | the field is optional anywhere |
| A source test over `apps/**` and `packages/**`, test files excepted: the literal `request: null` stands only under `apps/worker/**`, and in `apps/api` only `plugins/audit-request.ts` names the type `AuditRequest`, and that file reads neither `request.ip` nor a header whose name starts with `x-forwarded`. An audited action sent through a real route stores the address and user agent of that request, and the same action at workspace B stores B's request only. The stored address is the one the client-address resolution gave for that request (ADR 0008 E9, INFRA-11), also when the caller sends an `X-Forwarded-For` of their own (added 15 Dec 2026, section 3; the client-address clauses corrected 15 Dec 2026) | INFRA-12, after INFRA-11 | an API or services file passes a literal `null`, a second API file builds the value, a row written inside a request has no address, or the stored address is the socket peer's or one the caller wrote into a forwarded header |

## Context

Owners must be able to show who did what and when for 400 days (PRV-04, OBS-04, journey J5), and
nobody holding the app's database login may edit or remove an entry. Yet two things must still
leave the table: rows older than 400 days, and IP addresses, which PRIV-01 allows in clear for
30 days only. The PRD also decided that an action whose audit entry cannot be written is rolled
back.

**Forecast.** Prevents an attacker or a bug covering its tracks, and prevents us keeping IP
addresses longer than we said. Cost to change later: the column set and the append-only rule are
expensive (rows cannot be rewritten to a new shape); indexes, the area list and retention numbers
are cheap. Revisit on the signals under "Revisit when".

## Options

**Tamper resistance**

1. **No UPDATE, DELETE or TRUNCATE privilege for the app roles (chosen).** As ADR 0006: the
   statement is refused with `42501`.
2. **A hash chain** (each row stores a hash of the one before). It would also expose tampering by
   a database administrator, but every audited action in a workspace would queue behind the
   previous one, and the 400-day purge cuts off the start of the chain. Rejected for the MVP.
3. **Copy every event to a write-once store outside Postgres.** Strongest, but it is a second
   copy of personal data and a new service, and it cannot roll back with the action. Rejected for
   the MVP; a sensible extra at G4.

**Removing rows after 400 days when nobody may DELETE**

1. **A fixed function with the 400 days written inside it, run with the rights of
   `helpdesk_maintenance` (chosen).** The worker may call it; it cannot choose what is deleted.
2. **Monthly partitions dropped by the migrator.** Instant, but the partition key would have to
   join the primary key (against ADR 0003), partitions appear as extra tables to the RLS lint and
   the table-list test, a nightly job would need the migrator's login, and the table is small.
3. **Grant DELETE to the worker.** Then the worker's login can delete yesterday's entries too.
   Rejected.

**IP addresses**

1. **The address in clear for 30 days, a keyed hash for the row's whole life (chosen).** An admin
   looking into a suspicious sign-in can see the address while it matters, and can still match
   "same address" afterwards.
2. **Hash only** (the PRD table). Nothing to blank later, but the admin never sees an address.
3. **In clear for 400 days.** Breaks PRIV-01. Rejected.

**Events that belong to no workspace**

1. **Leave them out of `audit_event` (chosen).** See Decision 6.
2. **Allow `tenant_id` to be NULL.** Breaks ADR 0002 and its lint, and the policy would hide such
   rows from everyone anyway. Rejected.
3. **A second, global table.** Needs an entry in `GLOBAL_TABLES` with no RLS, and nothing would
   write to it yet. Deferred to the ADR that designs a staff console.

## Decision

### 1. `audit_event` columns

Migration `0014_audit.sql`.

| Column | Type and rule | Meaning |
| --- | --- | --- |
| `tenant_id` | `uuid NOT NULL DEFAULT nullif(current_setting('app.tenant_id', true), '')::uuid REFERENCES tenant (id) ON DELETE CASCADE` | ADR 0002. |
| `id` | `uuid NOT NULL DEFAULT uuidv7()` | ADR 0003. |
| `area` | `text NOT NULL CHECK (area IN ('sign_in', 'team', 'rules', 'settings', 'data'))` | The screen's first filter. Fixed when the row is written. |
| `action` | `text NOT NULL CHECK (action ~ '^[a-z][a-z_]*\.[a-z][a-z_]*$')` | What happened, as `thing.verb`: `session.created`, `session.failed`, `two_factor.enabled`, `identity.linked`, `session.revoked`, `user.role_changed` (**amended, ARCH-06:** renamed from `membership.role_changed` by IAM-07), `trigger.updated`, `export.requested`, `user.erased`. |
| `actor_type` | `text NOT NULL CHECK (actor_type IN ('user', 'system', 'anonymous'))` | `system` = a worker job (retention, the erasure job). `anonymous` = nobody signed in and nobody proven (a failed sign-in). `user` also covers a person who is not signed in but presents a single-use token sent to their own email address: they are the actor of what the token does, with their user ID (D29, 14 Dec 2026, for `password.reset` and the `session.revoked` row written with it; the same rule gives `email.verified`, the `session.created` row written with it, and `invitation.accepted`, where the actor is the person verified or the person the acceptance created or updated). Corrected 15 Dec 2026. **`workspace.created` is `anonymous`** (added 17 Dec 2026, D63): at signup nobody has presented a token or a password, so nobody is proven; the row keeps the request's IP address and user agent, and the owner is first named as an actor by `email.verified` (ADR 0005 K14.11). |
| `actor_id` | `uuid`, `CHECK ((actor_type = 'user') = (actor_id IS NOT NULL))` | Who did it. No foreign key, on purpose: nothing that happens to a user row may touch the log. |
| `target_type` | `text CHECK (target_type ~ '^[a-z][a-z_]*$')` | The object: `user`, `trigger`, `sla_policy`, `tenant_settings`, `session`. |
| `target_id` | `uuid`, `CHECK (target_id IS NULL OR target_type IS NOT NULL)` | Its ID. No foreign key: the log outlives a deleted rule. |
| `before`, `after` | `jsonb` (nullable) | The object before and after, for changes to roles, rules, settings and identities. NULL for sign-ins. |
| `details` | `jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(details) = 'object')` | Facts about the action with no personal data: counts for an erasure or a retention run, the reason a sign-in failed, how the person signed in. A linked or unlinked provider is in `after` or `before`. |
| `ip` | `inet` (nullable) | The caller's address. Personal data: blanked after 30 days. NULL for worker jobs. |
| `ip_hash` | `text CHECK (ip_hash ~ '^[0-9a-f]{64}$')` | **Superseded (G0, 10 Dec 2026; amendment row 1: dropped).** HMAC-SHA-256 of the tenant ID and the address, hex, with the key `AUDIT_IP_HASH_KEY` from the environment (a secrets manager at G4). Differs per workspace. Kept for the row's life. |
| `user_agent` | `text CHECK (char_length(user_agent) <= 512)` | The browser string, cut to 512 characters by the helper. Kept for the row's life. **Superseded (G0, 10 Dec 2026; amendment row 2: blanked at 30 days).** |
| `created_at` | `timestamptz NOT NULL DEFAULT now()` | The time. A `BEFORE INSERT` trigger, `audit_event_stamp()`, always sets it to `now()`: an entry cannot be backdated. |

`PRIMARY KEY (tenant_id, id)`. RLS enabled and forced with the exact ADR 0002 policy.

**What `before`, `after` and `details` may hold.** Configuration, not people: rule JSON, setting
values, role names, a provider's name. A person is always an ID. Never a password hash, TOTP
secret, recovery code, session or visitor token, webhook or Slack secret, and never a customer's
name, email address or message text. A webhook URL is stored as its origin only (`url_origin`:
scheme and host), never the full URL: a path or query often carries a secret (Slack, Zapier). A
failed sign-in for an unknown address stores no address at all, only `details.reason`.

### 2. Append-only by grants

```sql
REVOKE ALL ON audit_event FROM PUBLIC, helpdesk_api, helpdesk_worker;
GRANT SELECT, INSERT ON audit_event TO helpdesk_api, helpdesk_worker;
```

Exactly as ADR 0006 section 2: UPDATE, DELETE and TRUNCATE raise `42501` for both app roles. Who
may read the log (admins and the owner, never agents) is a capability check in the API; the
database seals the workspace, not the role within it.

### 3. Written in the same transaction as the action

> **Superseded in part (G0, 10 Dec 2026; amendment row 3):** the helper does not compute `ip_hash`; it writes `ip` and `user_agent` only. INFRA-12 builds it.

`recordAuditEvent(tx, { action, actor, target?, before?, after?, details?, request })` lives in
`packages/services/src/privacy/record-audit-event.ts` (security-reviewed lane). The list of
actions, each with its area and the keys it may keep in `before`, `after` and `details`, is pure
data: `auditActions` in `@helpdesk/api-spec/events` (ARCH-02a, ADR 0008 section 11; first planned
for `packages/domain/src/audit/`). The helper looks up the area, computes `ip_hash`, cuts the
user agent, and **keeps only the allowed keys** of that action: an allowlist, never a denylist, so
a field nobody classified (a credential column a later story adds) is dropped by default. Full
webhook URLs, secrets, tokens and password-reset links are never on any action's list.
`request` is `AuditRequest | null` and is required (corrected 15 Dec 2026): `{ ip, userAgent }`
built from the HTTP request, or an explicit `null` from a caller with no HTTP request (a worker
job). A call that leaves it out does not compile, so a handler cannot silently lose the address
and user agent. The same holds for the helper that records a failed action.

**One builder in the API, and `null` only in the worker** (added 15 Dec 2026, security review:
the type alone let an API handler pass `null`).

1. In `apps/api` the value is built in one place: `auditRequestFrom(request)` in
   `apps/api/src/plugins/audit-request.ts` (INFRA-12; a security-reviewed lane). It returns
   `{ ip, userAgent }` for the Fastify request, the user agent taken from the `User-Agent`
   header. It takes `ip` from the API's one client-address resolution, the same one the `ip`
   rate limits use, which trusts the edge's client-address header only from the edge's own address
   (ADR 0008 E9, which ARCH-08 adds; INFRA-11 builds it), never from raw `request.ip` and
   never from an `X-Forwarded-*` header (corrected 15 Dec 2026, security review: this read
   `{ ip: request.ip, userAgent }`). Handlers pass its result and never write the object by
   hand.
2. The literal `request: null` is written only under `apps/worker/**`. `packages/services`
   passes on the value it was given and writes neither form.
3. A source test (INFRA-12) holds both: it fails when `request: null` stands in a source file
   outside `apps/worker/**`, test files excepted, and when a file in `apps/api` other than
   `audit-request.ts` names the type `AuditRequest`. It also fails when `audit-request.ts`
   reads `request.ip` or a header whose name starts with `x-forwarded` (added 15 Dec 2026).
   A handler that builds the object by hand
   without naming the type is not caught by the test; that is left to review, in a lane that
   is always security-reviewed.

Cost: one small file and one source test. Cheap to change. Follow-up: `repo-structure.md`
names `audit-request` in its `plugins/` line (the file is under revision by ARCH-08, so it is
not changed here).

- The use case calls it with the same `tx` as the change. If the insert fails, the change rolls
  back (PRV-04 "Failed audit write blocks the action"). The audit log does **not** go through the
  outbox, although PRD section 14 says the outbox "feeds the audit trail".
- An action that fails and rolls back (a refusal that a use case reports by throwing, such
  as a refused erasure; corrected 17 Dec 2026, code review of PR #326, finding 1: it read
  "any use case that throws", which item 4 below rules out) is
  recorded in a second, separate `withTenant` after the first has ended, or the entry would
  roll back with it: `recordFailedAuditEvent` (INFRA-12). If that second write fails, the
  helper throws and the request ends in a 500 (added 15 Dec 2026).
- **A refusal that commits is written with `recordAuditEvent(tx, ...)`, in the transaction
  that refuses** (corrected 17 Dec 2026, IAM-01a: the bullet above named "a failed sign-in"
  as an action that rolls back, and a wrong password does not roll back). One question
  decides which helper writes a row: does the use case's transaction commit? Whether the
  person got what they asked for decides nothing.
  1. The use case returns the refusal as a result and its `withTenant` commits: the row is
     written with `recordAuditEvent(tx, ...)` in that transaction, with everything else the
     refusal writes. A wrong password at `signIn` is this case, for a known and an unknown
     address alike: the use case returns the generic failure, never throws for it, and its
     transaction may hold the lock, its `sign_in.locked` row and the
     `auth.sign_in_failures_noticed` outbox row (from IAM-01b; ADR 0005 K6 item 4). So
     `session.failed` and that outbox row commit together or not at all. The same question
     decides a wrong code at the second step, whose counter commits (ADR 0005 K7).
  2. The use case reports the refusal by throwing and its `withTenant` rolls back: the caller of the use case records
     the row with `recordFailedAuditEvent` after that transaction has ended, as the bullet
     above says.
  3. No use case does both for one refusal, and `recordFailedAuditEvent` is never called
     inside a `withTenant`: it opens its own, and `withTenant` refuses nesting.
  4. **An unexpected error is not a refusal** (added 17 Dec 2026, code review of PR #326,
     finding 1). Which refusals are audited is decided by the story and by `auditActions`.
     A use case that throws for any other reason (a lost connection, a failed insert, a
     bug) answers 500, is logged, and leaves no audit row; nothing calls
     `recordFailedAuditEvent` for it. Check (c) in the table above depends on this
     (corrected 17 Dec 2026, code review of PR #326: it said "below").
  5. **Where no use-case transaction was opened** (a hook, a socket join, a check made
     before the transaction), the question of item 1 has no answer. An audited refusal
     there is written with `recordFailedAuditEvent`, which opens its own transaction.
     **The two 429 answers of ADR 0005 K6 item 3 are not audited** (the IP address's
     waiting places are full, or another sign-in for the same address is in progress;
     the second added 17 Dec 2026, D71): no password was checked for
     either, and a flood of requests must not be able to fill an append-only log. So
     `session.failed` is written for every sign-in refused after the password check, not
     for every refused sign-in.

  Either way an audit write that fails ends the request in a 500. In case 1 the insert fails
  inside the transaction, which rolls back. A wrong password and a right one, whose
  `session.created` row is written the same way, both answer 500 during an audit outage, so
  the answer says nothing about the password. Cost: none in code; a failed sign-in takes one
  transaction and one pooled connection, not two, which matters most during a guessing
  flood. Cheap to change: one call in one use case.

### 4. The 400 days and the 30 days

> **Superseded in part (G0, 10 Dec 2026; amendment row 4):** read `UPDATE (ip, ip_hash, user_agent)` as `UPDATE (ip, user_agent)`; the purge blanks `ip` and `user_agent` at 30 days; erasure blanks `ip` and `user_agent`.

Arrives with PRV-04 as its own migration (next free number), not in this story's build. It
follows the pattern of ADR 0006 section 3 and extends the grants of `helpdesk_maintenance` with
`SELECT` and `DELETE` on `audit_event` and `UPDATE (ip, ip_hash, user_agent)` on `audit_event`.
Whichever of PRV-02a and PRV-04 is built first creates the role.

- `purge_audit_event() RETURNS integer`: `SECURITY DEFINER`, `SET search_path = pg_catalog,
  pg_temp`, owned by `helpdesk_maintenance`, `EXECUTE` for `helpdesk_worker` only. No arguments:
  the numbers are written in the function, so a caller cannot ask for 0 days. It raises `42501`
  when `app.tenant_id` is unset. In the current tenant it sets `ip = NULL` on rows older than 30
  days, deletes rows older than 400 days, and returns how many it deleted.
- The nightly retention job (`apps/worker/src/jobs/retention/`) loops over the tenants and calls
  it once per tenant inside `withTenant`. RLS applies inside the function, so one call can only
  ever reach one workspace.
- **Erasure (PRV-02).** `erase_audit_event_actor(p_actor_id uuid) RETURNS integer`, same pattern,
  blanks `ip`, `ip_hash` and `user_agent` on the rows where the erased person was the actor. Who,
  what, object and time stay, and `actor_id` points at the user row that erasure has turned into
  "Erased user". Rows about the person written by others (an admin's export of their data) are
  not changed: they hold the person's ID only.
- A test that needs an old row backdates it through the fixture's migrator connection, because
  the trigger stamps `created_at` and the app roles cannot update.

### 5. Indexes for the filters (#110 question 1)

Every list is `ORDER BY created_at DESC, id DESC` with a cursor on `(created_at, id)`.

| Index | Serves |
| --- | --- |
| `audit_event_time_idx (tenant_id, created_at DESC, id DESC)` | The default list, a date range, the nightly purge |
| `audit_event_area_idx (tenant_id, area, created_at DESC, id DESC)` | Area, and action type (the API adds the action's area, then filters `action` inside it) |
| `audit_event_actor_idx (tenant_id, actor_id, created_at DESC, id DESC)` | "Everything Marco did" |
| `audit_event_target_idx (tenant_id, target_type, target_id, created_at DESC, id DESC)` | "Who changed this rule" (RUL-07, journey J5) |

> **Superseded in part (G0, 10 Dec 2026; amendment row 5):** the filter matches the row's `ip`, not `ip_hash`, so it works only for the 30 days the address exists.

Filtering by IP is "same address as this row": the API takes an audit event ID (`same_ip_as`,
ADR 0008), reads that row's `ip_hash` and matches it exactly inside the date range. An address is
never typed into a URL, where it would reach access logs. It has no index of its own: a workspace's log is small (a few hundred rows a day at most).
There is no search inside `before`, `after` or `details`. Equality and ordering on `text`, `uuid`
and `timestamptz` are leakproof, so these indexes are used under RLS (ADR 0002).

### 6. Events with no workspace are not in this table

The MVP has no staff console, so no person acts across workspaces. What remains is logged, not
audited: a request for an unknown subdomain, an inbound email that fails its signature before a
tenant is known, a migration, an operator's own database session (structured logs and Postgres
logs, OBS-01). Creating a workspace is the first `audit_event` of that workspace. A worker job
acting for a workspace (retention, erasure) writes to that workspace's log as `system`. When a
staff console is designed, its ADR adds the global table, and staff actions on a workspace's data
also go into that workspace's own log.

### Differences from PRD section 14

> **Superseded in part (G0, 10 Dec 2026; amendment row 6):** the PRD row now lists `ip` and `user_agent`, cleared after 30 days, and no hash.

`audit_event` gains `area`, `actor_type`, `details`, `ip` (in clear for 30 days; the PRD lists
only `ip_hash`) and `user_agent` (the PRV-04 scenario stores it; the table omitted it).

## Consequences

- Every audited use case costs one extra insert, and fails if that insert fails. Deliberate.
- The area is stored, so regrouping areas in a later design changes new rows only.
- Like `ticket_event`, this table makes the ARCH-01a leak test's UPDATE and DELETE raise `42501`
  where it expects zero rows; test-engineer must adapt that test (ADR 0006, Consequences).
- No protection against someone with the migrator's or a superuser's login; the grants stop the
  application, not the database administrator. The nightly encrypted backup (SEC-09) is the
  second copy until G4.
- **Superseded (ARCH-06; amendment row 7: the use case's own transaction).** IAM stories must call `recordAuditEvent` inside Better Auth's request transaction (ADR 0005)
  for sign-in, two-factor, identity and session events.
- G4: nothing blocks the move. **Superseded (G0, 10 Dec 2026; amendment row 8: no such key).** `AUDIT_IP_HASH_KEY` moves to the secrets manager; changing the key
  stops old and new hashes of one address matching.

## How it is tested (fitness checks)

- `packages/db/src/append-only.integration.test.ts` (this story): UPDATE and DELETE on
  `audit_event` raise `42501` as each app role and the row is unchanged; INSERT works.
- `lintRls()`, the leak test and the table-list test, once the table is in `TENANT_TABLES` and
  the seed (leak test change above). The CHECK constraints are in the migration.
- **Checked by hand, not yet by a committed test** (throwaway script, Postgres 18.7, migrator
  without superuser, 9 Dec 2026): an insert with `created_at` 500 days in the past was stored
  with the current time; with rows backdated to 401, 399, 31 and 29 days, the purge deleted only
  the 401-day row, blanked `ip` on the 399 and 31-day rows, and left the other tenant's 401-day
  row alone; the API role was refused `EXECUTE`. `erase_audit_event_actor` was not run; it is the
  same pattern as the erasure function checked for ADR 0006. The script is thrown away.
- **Tests PRV-04 must add** (P6): its eight scenarios, including "399 kept, 401 removed", "agents
  get 403", "failed audit write rolls the action back" and "another workspace's events are never
  returned"; a unit test that the helper keeps only each action's allowed keys (and one that fails
  when an action has no list), stores a webhook URL as its origin only, and stores no address for
  an unknown sign-in; the catalog privilege test named in ADR 0006.

## Revisit when

A customer contract or regulator asks for proof against tampering by our own operators (then
option 2 or 3 above); one workspace's log passes 5 million rows; a staff console is planned; or
the design needs a filter this table has no index for.

## Questions Mohsin checks at G0

> **Answered at G0 (10 Dec 2026; amendment row 9):** question 1 is C (30 days in clear, then deleted, no hash); question 2 is B (blanked at 30 days with the IP); question 4 is yes, without the hash. The questions below are kept as they were asked.

1. IP addresses: in clear for 30 days, then only a keyed hash until day 400. The PRD table says
   hash only; the PRV-04 scenario says "IP". Is this the right reading?
2. The user agent is kept for the full 400 days. Acceptable, or blank it at 30 days with the IP?
3. Areas are `sign_in`, `team`, `rules`, `settings`, `data`. Do they match the design's Area
   filter, and is the list complete?
4. Erasing a person blanks the IP, hash and user agent on their own audit entries and keeps who,
   what and when. Is that the right line?
5. Events with no workspace are logged, not audited, until a staff console exists. Acceptable?
6. A failed sign-in for an unknown email address stores no address. Acceptable?
7. The log is safe from the application but not from a database administrator (no hash chain,
   no outside copy) in the MVP. Acceptable until G4?
8. The audit entry is written in the same transaction as the action, not through the outbox as
   PRD section 14 words it. Agreed?
9. Is every difference from PRD section 14 listed above acceptable?
