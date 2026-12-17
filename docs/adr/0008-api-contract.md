# ADR 0008: The API contract is a list of Zod operations; the OpenAPI document, the Fastify routes and the client are all built from it

- Status: Proposed. Accepted when Mohsin signs gate G0.
- **Amended by ARCH-05 (#212, 10 Dec 2026):** conversation resources, `conversation.*` events and
  the Standard Webhooks format. See "Amendment" below.
- **Amended by ARCH-06 (11 Dec 2026):** auth operations go through a use case and one port; the
  order of refusals (401 for another workspace's cookie, 404 for another workspace's record);
  auth hooks run before body validation. Accepted by Mohsin on 11 Dec 2026; effective when the
  amendment merges. See the second "Amendment" below.
- **Corrected 15 Dec 2026 (ARCH-08), inside the ARCH-06 amendment:** where 429 and the origin
  refusal sit, nine named hook slots, the CSRF token (E8) and how a request on a workspace host
  reaches the api (E9). Corrected twice more the same day, after each round of the code
  review and the security review. One question in it waits for Mohsin (what runs as the
  edge). Corrected 17 Dec 2026: E2 row 6 says when 428 answers (at validation, the same for
  every ID) and when 412 does (only after the record was found).
- **Corrected 17 Dec 2026 (ARCH-09):** E4.1, E4.2, E5, E8.2, E8.4 and section 5 follow
  ADR 0005 K8 rule 2 and K14 as it stands after D74, D77 and D79: the password is typed at
  sign-up, `verifyEmail` is a session operation, `startSignUpSession` is the public one, and
  the two actions of the holding page (`resendVerificationEmail` and `changeSignUpEmail`)
  are session operations (ADR 0005 K14.3, K14.4 and K14.6).
- Deciders: Mohsin, on the architect's recommendation. Needs security review (CLAUDE.md rule 5).
- Story: ARCH-02a (#12). Builds on ADR 0001 (Zod is the source, `openapi.json` is generated),
  ADR 0003 (IDs and ticket numbers), ADR 0005 (Better Auth), ADR 0006 and 0007 (events, audit).
- Longer than one page on purpose: section 9 is backend-dev's brief for every other resource,
  and sections 12 to 15 settle streams, the web form, the widget bootstrap and
  the conventions the full resource set fixed for every later story (139 operations once the
  two from section 15 rule 18 are written).

## Amendment (ARCH-05, #212, 10 Dec 2026): conversation resources, event names, Standard Webhooks

Three things changed in the PRD after this ADR merged: a conversation is its own resource
(PRD section 15, CHT-11), the outbox events are `conversation.*`, and webhooks follow the
Standard Webhooks specification (INT-01, Mohsin's decision 11). Everything else here stands.

**How to read every section below that carries no banner.** The old names are history, not a second
truth: read `chat_session` and `chat_session_id` as `conversation` and `conversation_id`,
`/chat/sessions/**` as `/widget/conversations/**` (visitor) or `/conversations/**` (staff),
`chat_offer` as `conversation_offer`, `queue:changed` as `inbox:changed`, outbox events `chat.*` as
`conversation.*`, "ADR 0012" as ADR 0015 and "ADR 0013" as ADR 0016. Where a sentence says a chat
is, has or creates a ticket, it is superseded by ADR 0014 section 1. If the two readings still
differ, ADR 0014 to 0016 and this amendment win.

**B1. Resources.** The ten operations of `chat.schema.ts` under `/chat/sessions/**` and the
`/chat/offers` and `/chat/queue` reads that ADR 0012 added are replaced by the operations of
ADR 0014 section 14. `setAgentPresence` (`PUT /agents/me/presence`) is unchanged.

| Rule | |
| --- | --- |
| B1.1 | `GET /conversations`, `GET /conversations/{id}` and `GET /conversations/{id}/messages` are the PRD's read-only resource: staff only, `conversation.read`, scoped (ADR 0015 section 11). Section 3's conventions apply: cursor pages, `snake_case`, RFC 9457 |
| B1.2 | Every other staff operation on a conversation is first-party: session cookie, CSRF token, `Idempotency-Key` on unsafe methods. No `If-Match`: a conversation has no optimistic lock, its use cases decide under the row lock |
| B1.3 | Every visitor operation is under `/widget/**` with `visitor_token` security, and the ID in its path must be the JWT's conversation. The visitor's send is made safe to repeat by `client_msg_id`, not by the idempotency store |
| B1.4 | No operation under `/conversations/**`, `/conversation_offers/**` or `/inbox/**` accepts a visitor credential; none under `/widget/**` accepts a cookie (a spec lint) |
| B1.5 | Records: `Conversation`, `ConversationMessage` (staff: public messages and notes, with `staff_seq` and `seq`), `ChatMessage` (visitor: public messages, `seq` only), `ConversationEvent`, `ConversationOffer`, `InboxChats`, `CustomerPanel`. `Ticket` gains read-only `conversation` (`id`, `number`) or null, read from `conversation_ticket` alone and returned to every staff reader of the ticket (ADR 0014 R13, R13a); `Comment` gains `kind` and, when `kind` is `transcript`, the staff-only `transcript` entries. `/requests` never returns a `transcript` comment |

**B2. Section 10, the event catalogue.** The four `chat.*` rows are replaced:

| Event | Webhook | Payload |
| --- | --- | --- |
| `conversation.started`, `conversation.ended`, `conversation.ticket_created`, `conversation.rated` | yes | the conversation facts (ADR 0014 section 13) |
| `conversation.agent_joined`, `conversation.message_created`, `conversation.requeued`, `conversation.offered`, `conversation.offer_closed`, `conversation.changed`, `conversation.transcript_requested`, `access.revoked`, `user.presence_changed` | **never** | ADR 0014 section 13, ADR 0015 section 12, ADR 0010 section 8, ADR 0011 |

`WEBHOOK_EXCLUDED_EVENT_TYPES` is the second row (**amended, ARCH-06 E6:** and every `auth.*` type). `WebhookEventType` is every other name;
subscribing to an excluded name is a 400, and the delivery job skips it as well. No
conversation payload can hold message text, a rating comment, a visitor's name, an email
address or a URL: no key accepts a free string (section 11's rule, kept).

**B3. Section 10, the delivery format.** `X-Helpdesk-Event-Id` and `X-Helpdesk-Signature` are
replaced. Read in the specification (github.com/standard-webhooks/standard-webhooks,
`spec/standard-webhooks.md`, 10 Dec 2026):

| Rule | |
| --- | --- |
| B3.1 | Headers on every delivery: `webhook-id` (the `outbox_event.id`; the same on every retry and on a redelivery), `webhook-timestamp` (Unix seconds of this attempt), `webhook-signature`, and `helpdesk-attempt` (1 for the first try) |
| B3.2 | The signature is `v1,` followed by the base64 of HMAC-SHA256 over `<webhook-id>.<webhook-timestamp>.<raw body>`, keyed with the secret's decoded bytes. The header is a space-separated list of such values |
| B3.3 | A signing secret is 32 random bytes, shown once as `whsec_` plus their base64; stored encrypted (`secret_enc`) |
| B3.4 | Rotation: the new secret is shown once; for 24 hours every delivery carries two signatures, the new secret's and the old one's; afterwards one. `webhook` gains `previous_secret_enc` and `previous_secret_expires_at` (INT-01a migration) |
| B3.5 | A `410 Gone` answer disables the webhook at once, with no retry, and raises `webhook.disabled` with `reason: 'gone'`. Every other failure follows INT-01b's schedule |
| B3.6 | The body is unchanged unless W1 is accepted (W1 adds `timestamp`): `{ id, type, created_at, tenant_id, data }`, `data` being the stored payload. The receiver's guide says: verify the signature on the raw body, refuse a timestamp more than 5 minutes off, de-duplicate by `webhook-id`, and expect deliveries out of order |

- **Difference, not settled here.** The specification *recommends* the body keys `type`,
  `timestamp` and `data`. INT-01b's scenario names `created_at`. Signature checking does not
  depend on it. Question W1 below.
- **Section 14, the widget.** `chat_session` in the bootstrap answer is `conversation`;
  `POST /chat/sessions` is `POST /widget/conversations`; the bootstrap body gains `page_url`
  (origin and path, ADR 0014 section 2); once a browser has started a conversation its credentials carry the
  claims `vid` and `vid_iat`, with a fixed life from that first chat; a page view alone gets
  neither (ADR 0016 R3, R4). "Who the chat belongs to (option B)" is replaced by ADR 0016: a typed address
  still never links by itself, but there is no unverified requester and no merge; an agent
  confirms a suggested match.
- **Section 11.** The `ticket_event` payload gains `created_from` (ADR 0006 amendment, A5).
  `auditActions` gains `conversation.linked`, `conversation.unlinked`, `conversation.deleted`
  and `conversation.retention_ran` (ADR 0016).
- The operation count in the header of this ADR is no longer exact; the generated
  `openapi.json` is the count.

| Check | Story | Fails when |
| --- | --- | --- |
| Spec lint: B1.3 and B1.4; no operation path starts with `/chat/`; every conversation operation that returns rows of a workspace is in the two-tenant contract test (B's cookie on A's host: 404) (**superseded, ARCH-06 E2:** that request is 401; the 404 case is B's session on B's host with A's record ID) | the enabler story of ADR 0014 section 17 | a credential reaches the wrong surface, or an old path survives |
| A delivery is verified by an independent Standard Webhooks verifier (the specification's reference library, the npm package `standardwebhooks` (MIT, from github.com/standard-webhooks/standard-webhooks), as a dev dependency of `apps/worker` used by this test only and named in INT-01a's PR as CLAUDE.md rule 9 asks; our signer stays our own code): the signature matches; a body changed by one byte fails; a timestamp 301 seconds old is refused by the verifier (fake clock) | INT-01a (unit) | B3.1 to B3.3 |
| Rotation with a fake clock: at 23 h 59 min a delivery verifies with S1 and with S2; at 24 h 1 min only with S2; S1 is not stored after that | INT-01a | B3.4 |
| The endpoint answers 410: one attempt, the webhook is disabled, `webhook.disabled` is raised; workspace B's webhook is untouched | INT-01b | B3.5 |
| Subscribing to each name in `WEBHOOK_EXCLUDED_EVENT_TYPES` is a 400; a workspace-B webhook subscribed to `conversation.started` receives nothing when A's visitor starts a chat; a recorded delivery of each of the four events contains no key outside the conversation facts and no free string | INT-01b | B2 |

**Questions Mohsin checks at G0 (added):**

- **W1 (accept together).** Webhook bodies keep our keys (`id`, `type`, `created_at`,
  `tenant_id`, `data`), as the PRD says, and gain nothing. The standard's ready-made verifiers
  work either way; only its *suggested* name for the time (`timestamp`) differs.
  Recommended: add `timestamp` with the same value so both names are there. It needs one PRD
  line in INT-01b.
- **W2 (accept together).** A chat's webhook tells a receiver that it started, ended, became a
  ticket or was rated, with IDs and times only, and never message text: INT-01 says so with no end date, so adding text would need a PRD change.

## Amendment (ARCH-06, 11 Dec 2026): auth routes, the order of refusals, the hook order

Accepted by Mohsin on 11 Dec 2026 with the step 2 plan and decisions D1 (a), D2 and D4 (a)
(replaced by D30 on 14 Dec 2026; E4 is unchanged by it; the hold rule is PRD TEN-01, held from
the first sign-in with no grace period, and ADR 0005 K11 and K12 follow it once ARCH-09
merges; corrected 15 Dec 2026, and on 17 Dec 2026, when this pointed at K11 and K12 alone,
where K12 on `main` still gave the owner 24 hours);
effective when this amendment merges. It records the step 2 answers the architect's plan of
11 Dec 2026 numbers A2 and A8 (the contract side), A5 (401 or 404) and A9 (hook order); the
decision log is `docs/planning/step2-decisions.md` on `plan/P0`. The rules
here are E1 to E9 (E8 and E9 added 15 Dec 2026); the sign-in rules they point to are K1 to K13
in ADR 0005.

**Corrected on 13 Dec 2026, before this amendment merged,** after the architect's review of the
twelve refined step 2 stories: the two-factor gate has a slot in E3, a place in E2 row 3 and its
mark in E4 (the answer to the orchestrator's question on the gate slot), with one fitness row;
E2 gains row 7, for a refusal that needs the body or the target record; the admin reset in E5
is a POST (decision D10); the check that `/api/auth/*` answers 404 belongs to IAM-01a, the story
that mounts the auth routes, not IAM-05.

**Corrected again on 13 Dec 2026, before this amendment merged,** after the code review and the
security review of PR #258: E4 gains item 3, so the verification hold and the two-factor gate
also cover optional-session operations and the `/staff` socket, with one fitness row; E2 row 1
names the refusal for a workspace not yet active (ADR 0005 K12); E2 says who places the
origin-check refusal.

**Corrected on 15 Dec 2026 (ARCH-08),** from the architect's two answer sets of that day on the
step 2 stories: E2 places the origin refusal and the rate-limit refusals and names the CSRF
refusal; E3 has nine slots, with one fitness row; E8 (the CSRF token) and E9 (how a request
reaches the api) are new, with their fitness rows; N3 and N4 name the stories that own them;
the check that no route exists outside the contract moves from TEN-01 to IAM-05. N4 is a
lint rule with no exception, and `/readyz` names failing dependencies in `errors[].code`.

**Corrected again on 15 Dec 2026 (ARCH-08), before these corrections merged,** after the code
review and the security review of that day. E2: when a `subject` rule is checked, and the two
answers slot 1 may give before row 1. E3: the nine hook names as identifiers, and "Slot 1 and
the database" (a cache, one lookup at a time, a limit per address). E8: the cookie is set and
cleared on named responses only and is never weakened; the header is matched against a
pattern before the comparison; the client retries only as the same person. E9: the tunnel
hands everything to the one edge; the api believes the client-address header only from the
edge; no forwarded header reaches the api; `/readyz` reuses a result for 5 seconds.
Each has its fitness row.

**Corrected a third time on 15 Dec 2026 (ARCH-08), before these corrections merged,** after the
second review of that day. E3, "Slot 1 and the database": the count per address is taken
before the query and given back for a found host; the cache is keyed on the normalised host;
a lookup has a statement timeout of 2 seconds. E9.5 and E9.6: the edge has a fixed address
and the api believes the client-address header from that one address only; `cloudflared` has
a network of its own, shared only with the edge; who on the machine can still call the edge
is stated, with what it is worth before G4. Each has its fitness row.

**Corrected on 17 Dec 2026 (ARCH-08), before these corrections merged,** after the code and QA
review and the security review of the branch at `989ddbb`. E2: row 5 also covers a record the
caller may not see, and a 412 is answered only after that check; the origin rule is written
out (another workspace's subdomain is refused); a `subject` rule's 429 sits after row 4 and
before row 5. E3, "Slot 1 and the database": operations with no workspace cost no lookup; the
"one lookup at a time" check can now fail; what is not prevented names page loads. E7: the
PRD already says 400. E8: how it relates to the PRD's "double-submit token", and a minimum
length for the cookie-signing key. E9.1 and E9.3: the web server takes the workspace host
from `Host` only, and the edge removes a caller's forwarded headers towards the web app too.
N3: an allow-list, not a list of fields to drop; after the delta reviews of `87dbe3e` it also
says when an error keeps its message, and adds a hook for the line's own text. Each new rule has its fitness row, or a
clause in an existing one.

Failures to prevent: an auth handler that owns no transaction, so the account, its audit row
and its email event can part company; a refusal that tells one workspace about another; a 400
that describes a schema to a caller who has no right to the operation.

| Decision | Option | For | Against |
| --- | --- | --- | --- |
| Another workspace's cookie on this host | 401, the same as no cookie (chosen) | RLS hides the session row, so the server cannot tell the two apart, and says nothing it could not know. It is the PRD's answer (IAM-01) | None found |
| | 404 | Matches the wording slip in the ARCH-05 fitness row | A session operation with no session would then answer two ways |
| Where the auth checks run | `onRequest`, before the body is parsed (chosen) | A caller without the right never receives a 400 that describes the schema; no body is parsed for a refused request | A check that needs the body cannot be one of these hooks |
| | `preHandler`, after validation | Checks may read the body | An unauthenticated caller can map every schema from the 400s |
| A request naming another workspace's ID (PRD TEN-02) | 400, as every unknown key (chosen, D2) | One rule everywhere, no code | The PRD row changes from 422 |
| | 422 with a special check on the key `tenant_id` | The PRD row stays | One field name with its own rule, before validation |

**Superseded in this ADR.** Each line is also marked where it stands.

| Where | Said | Now |
| --- | --- | --- |
| Section 6 | "`apps/api/src/auth/` implements each handler by calling Better Auth's server API (`auth.api.*`) inside the tenant transaction and passing its cookies through" | E1 |
| The ARCH-05 amendment, first fitness row | "(B's cookie on A's host: 404)" | E2: that request is 401. The 404 case is B's session on B's host with A's record ID |
| Section 5 | "The list has 26 entries" | 26 today; three more join when their stories add them (E5; corrected 17 Dec 2026: D63 made it four and D70 three again). The list file is the count |
| Section 10 and the ARCH-05 amendment (B2) | webhooks receive every event except the names listed | and except every `auth.*` type (E6) |
| "Follow-up checks owned by later stories" | "the outbox helper story"; "the first IAM story with `recordAuditEvent`" | INFRA-09a (INFRA-09 until its split of 15 Dec 2026; corrected 17 Dec 2026); INFRA-12 (ADR 0007 amendment) |
| Question 2 | every auth route "calls Better Auth's server API" | through its use case and the port (E1). `/api/auth/*` is still never mounted |

- **E1. Auth operations (section 6).** An operation marked `servedBy: 'better-auth'` follows
  route, handler, use case, port, like every other operation. The use case in
  `packages/services` owns the transaction, the audit row and the outbox row, and reaches Better
  Auth only through `AuthPort` (ADR 0005 K6). The handler sets the cookie the use case returns.
  The marker keeps its name. Better Auth's own HTTP handler (`/api/auth/*`) is still never
  mounted.
- **E2. The order of refusals is fixed.**

  | # | Case | Answer |
  | --- | --- | --- |
  | 1 | Unknown host. Also a public or visitor operation of a workspace whose owner has not verified, unless its public-list entry is marked `allowed_before_activation` (ADR 0005 K12, "Nothing public before activation") | 404, before any auth code; the two bodies are identical |
  | 2 | A session operation with no session visible in this workspace. This includes **another workspace's cookie sent to this host** (RLS hides the row) and a deactivated person (ADR 0005 K9) | 401, the body identical to "no cookie" |
  | 3 | A held session (E4: email verification required, then two-factor enrolment required), the wrong audience, a missing capability | 403. When more than one applies, the first hook in E3's order answers |
  | 4 | Params, query, headers or body fail the schema | 400. It can only come after 3, because of E3 |
  | 5 | **A record that is not in this workspace**, asked for by a valid session on its own host. Also a record in this workspace that this caller may not see: for example a ticket or a conversation outside an agent's ticket-access scope (PRD IAM-06 and section 17, "Scoped"), and a record that is not a customer's own (PRD section 17, "Own") (added 17 Dec 2026) | 404, identical to an unknown ID. The use case finds the record and checks that the caller may see it before it compares `If-Match` (row 6) and before any row 7 rule, so nothing it answers about a record the caller may not see differs from the answer for an unknown ID |
  | 6 | `If-Match` missing, or stale | Missing is 428 `precondition_required`. It is a validation answer, part of row 4: the request is refused before the handler runs and before any record is read, so the answer is the same for every ID, whether the record exists or not. It is 428 only when the missing `If-Match` is the one thing wrong with the request: when the path, the body, the query or another header also fails its schema, the answer is row 4's 400 (Fastify checks them in that order, headers last, and stops at the first part that fails). Stale is 412 `precondition_failed`, only after the record was found, so after row 5 (corrected 17 Dec 2026: this row said 428 came "only after the record was found"). A 412 carries the current ticket (`StaleTicketProblem`), so it is answered only to a caller who has passed row 5's check for that ticket, the scope check included (added 17 Dec 2026) |
  | 7 | A rule that needs the body or the target record (an admin changing retention, resetting an admin's second factor, the owner rule, "already in this workspace") | 403, 409 or 422 from the use case, only after rows 4 and 5 |

  A failed CSRF check is refused at step 3 as well, before the body is parsed: 403
  `csrf_failed` (E8; corrected 15 Dec 2026, the status and code were left to IAM-05b's story).

  Where 429 and the origin refusal sit (corrected 15 Dec 2026; INFRA-11 builds both; this
  replaces "is not fixed here"): both come after row 1 and before row 2. A request to an
  unsafe public auth operation whose origin is not the allowed one (the origin rule below)
  is 403 `origin_not_allowed` first. Then an exceeded `ip`
  rule is 429 `rate_limited`, or 503 `unavailable` when the counter store does not answer.
  Both come before the session lookup, so before any 401. An exceeded `workspace` rule is 429
  after row 3 and before row 4. A `subject` rule (a value from the body or the signed-in
  person) is the handler's, after row 4 and before row 5: the handler checks it before it
  calls the use case, so before a transaction is opened, before a record is read and before
  a password or a token is hashed (added 15 Dec 2026; corrected 17 Dec 2026: this said "at
  row 7's place", which is after the 404). So a 429 from an `ip` or a `workspace` rule always
  comes before 400; only a `subject` rule's 429 comes after it, and before any 404. One refusal can come
  before row 1 itself: for a host the api has not looked up lately, slot 1 may answer 429
  `rate_limited` or 503 `unavailable` without asking the database (E3, "Slot 1 and the
  database"; added 15 Dec 2026). The same 503 answers a host lookup that times out or fails
  (added 15 Dec 2026).

  **The origin rule** (corrected 17 Dec 2026: this said only "a cross-site request", and a
  page on another workspace's subdomain is same-site; the rule is the architect's answer of
  15 Dec 2026 to INFRA-11, recorded here). INFRA-11 builds it in slot 2.
  1. **The allowed origin** of an operation with `base: 'api'` is
     `<scheme>://<subdomain>.<APP_BASE_DOMAIN>`: the subdomain is the stored one of the
     workspace slot 1 resolved, never text from `Host`, a forwarded header or `Origin`. For
     an operation with `base: 'apex'` it is `<scheme>://<APP_BASE_DOMAIN>`. There is no port
     unless `APP_BASE_DOMAIN` carries one. `<scheme>` is `https`; it is `http` only when
     `APP_SCHEME=http`, which `config/env.ts` refuses when `NODE_ENV=production`
     (`APP_BASE_DOMAIN` is the setting ADR 0005 names; INFRA-11 adds `APP_SCHEME`).
  2. **With an `Origin` header** it alone decides. The value is parsed with
     `new URL(value).origin` and compared as a string with the allowed origin. A repeated,
     unparsable or `null` value, another scheme, port or host, and a look-alike suffix are
     all refused. **A sibling subdomain is another workspace and is refused**, although a
     browser calls it same-site.
  3. **With no `Origin` header**, a request that carries `Sec-Fetch-Site` is refused unless
     the value is `same-origin` (`same-site`, `cross-site` and `none` are refused). A
     request with neither header passes this check: a browser sends one of the two on every
     unsafe request, so the caller is a script of its own, which the `ip` rules and the
     credentials stop, not this check.

  Row 7 is the use case's, never a hook's (E3: no hook reads the body): it calls the pure
  rule (`canResetTwoFactor`, `canChangeTenantSettings` and the like) after validation and
  after the record is found, so such a 403 never comes before a 400 or a 404. Where a story
  has several row 7 checks it fixes their order. The order of row 7 against row 6's 412 is
  not fixed here; the first story whose operation has both states it. (Corrected
  17 Dec 2026: this said "against row 6"; row 6's 428 is fixed, before the handler.)
- **E3. Auth hooks run before body validation.** Tenant context, origin check, rate limit (`ip`
  rules), session (or the visitor token: section 5 has one auth hook that reads `access.kind`),
  verification hold, two-factor gate, CSRF, capability and rate limit (`workspace` rules) run as
  `onRequest` hooks, in that order, before the body is parsed: nine slots. TEN-02 registers the
  nine names in order; the slots are filled by TEN-02 (tenant context), INFRA-11 (origin check
  and both rate-limit slots), IAM-01a (session), TEN-01 (verification hold), IAM-02a (two-factor
  gate), IAM-05b (CSRF) and IAM-05 (capability). (Corrected 15 Dec 2026: this list had six
  slots and did not place the origin check or the rate limits.)

  | Slot | Hook name | What it does | Filled by |
  | --- | --- | --- | --- |
  | 1 | `tenantContext` | tenant context | TEN-02 |
  | 2 | `originCheck` | origin check | INFRA-11 |
  | 3 | `rateLimitIp` | rate limit, `ip` rules | INFRA-11 |
  | 4 | `sessionOrVisitorToken` | session, or the visitor token | IAM-01a |
  | 5 | `verificationHold` | verification hold | TEN-01 |
  | 6 | `twoFactorGate` | two-factor gate | IAM-02a |
  | 7 | `csrfCheck` | CSRF (E8) | IAM-05b |
  | 8 | `capabilityCheck` | capability | IAM-05 |
  | 9 | `rateLimitWorkspace` | rate limit, `workspace` rules | INFRA-11 |

  The hook names are identifiers, not descriptions (added 15 Dec 2026). TEN-02 keeps the nine,
  in this order, in one frozen list, `ON_REQUEST_SLOTS`, in `apps/api`, and registers one
  named function per slot; the function's `name` is the hook name. A slot whose story has not
  merged is a function of that name that does nothing. A later story fills in its own slot
  and never adds, renames or moves one: a tenth slot is a change to this ADR.

  None of them reads the body. A provider webhook is not one of them: it is verified on the
  raw bytes in `preValidation` (finding M2, unchanged). **One transaction per use case, none
  per request** (ADR 0005 K6): `tenantContext` (slot 1; the name corrected 15 Dec 2026) only
  resolves the tenant ID; the session hook runs one short `withTenant` to load the principal;
  the use case opens its own.

  **Slot 1 and the database (added 15 Dec 2026).** Slot 1 runs before every limit, and
  finding the workspace from the host is a query (`resolve_tenant_by_subdomain`, ADR 0005).
  A flood of made-up workspace hosts must not be able to use up the connection pool that
  every workspace shares.

  **Operations with no workspace (added 17 Dec 2026).** An operation with `base: 'root'`
  (the health checks) or `base: 'apex'` (workspace signup and the inbound email webhook) has no workspace. For it slot 1
  runs no lookup, reads and writes no cache entry, takes nothing from the address's count,
  sets no tenant, and never answers 404, 429 or 503. Slot 1 reads the base from the contract
  operation of the matched route. The three rules below are for `base: 'api'` only.

  Three rules:
  1. **A cache.** Slot 1 looks a host up through a cache in the api process that remembers
     both a found workspace and "no such workspace". Its key is the normalised host: the
     `Host` header's host name in lower case, with no port and no trailing dot. Slot 1
     normalises once and uses that one string for the cache, for sharing a query (rule 2),
     for the subdomain it hands the query and for the entry a handler deletes, so two
     spellings of one host are one entry and one query (added 15 Dec 2026). The cache holds
     at most 10,000 entries and drops the least recently used one first. A found entry is
     used for at most 60 seconds and a not-found entry for at most 10 seconds, by an injected
     clock. So 60 seconds is the longest a suspended, renamed or newly activated workspace is
     served on its old answer. The handler of an operation that creates a workspace, or
     changes its subdomain or its activation, deletes that host's entry once its use case has
     returned (TEN-01: sign-up, `verifyEmail` and a `signIn` that verified an owner;
     IAM-01b: a `confirmPasswordReset` that did; ADR 0005 K14, corrected
     17 Dec 2026), so the signup journey never waits for
     the cache.
  2. **One lookup at a time.** Lookups the cache cannot answer run one after another, so host
     lookups hold at most one pooled connection per process. Requests for the same host
     share one query. When 100 lookups are already waiting, the next is answered 503
     `unavailable` at once. Each lookup runs under a Postgres statement timeout of 2 seconds,
     set for that lookup only (`SET LOCAL statement_timeout` in the lookup's own short
     transaction, never on the pool), so one stuck query cannot hold the line. A lookup that
     times out or fails is answered 503 `unavailable`, for every request that shares it, and
     nothing is cached (added 15 Dec 2026).
  3. **A limit per address.** The rule is `host_lookup_ip`, in INFRA-11's limiter: 30 per
     client address per minute. The address is `request.clientIp`, which INFRA-11 makes
     readable in slot 1. The order is cache, count, line, query. For a request the cache
     cannot answer, slot 1 first takes one from the address's count, in one atomic step in
     the counter store (add one and read the new total in a single operation, never a read
     followed by a write), before the request joins the line of rule 2. If the new total is
     over 30, the request is answered 429 `rate_limited` without a query. Otherwise the
     lookup goes ahead, and slot 1 gives the one back, again in one atomic step, only when
     the query finds a workspace. A not-found answer, a refusal and a failed lookup are not
     given back. So a burst is counted before its first query, and traffic to real
     workspaces holds a count only until its lookup returns. (Corrected 15 Dec 2026: the count
     rose only after a query had found no workspace, so requests sent together all passed
     the check before any of them was counted.) If the counter store does not answer, the
     lookup goes ahead, and a give-back that fails is dropped: this limit fails open, unlike
     the `ip` rules of slot 3, because failing closed here would take every workspace down
     with the counter store. The limit counts requests from browsers and other outside
     callers only: those whose socket peer is inside `TRUSTED_PROXY_CIDR`, or every request
     when `TRUSTED_PROXY` is off (E9.6). A call the web server makes while it builds a page is
     bounded by rules 1 and 2 alone, because all such calls come from one address and would
     share one count.

  TEN-02 builds rules 1 and 2, and INFRA-11 adds rule 3. Options: a limit with no cache
  (every request to a busy workspace still costs a query); the cache in Valkey (a network
  call on every request to save a query on an indexed column, and shared state to clear);
  the cache in the process (chosen). Forecast: prevents an anonymous flood from stalling
  every workspace. Cheap to change (one plugin). G4: the cache and the line are state inside
  one process, on purpose. Each api instance has its own, nothing has to be shared, and the
  cost is the 60 seconds above; it does not block the move. Not prevented: a flood from many
  addresses, or from one address through page loads (rule 3 does not count the web server's
  calls; corrected 17 Dec 2026, this named only many addresses), can fill the line of rule 2
  with made-up hosts, and real hosts that are not in
  the cache then wait or get 503 while cached ones are served. Revisit when that is seen,
  with a limit at the edge in front of the api; the G4 checklist carries the row "limit
  made-up hosts at the edge". Accepted with the count-first order of rule 3
  (added 15 Dec 2026): when more than 30 requests from one address are in flight at the same
  moment, all for hosts the cache cannot answer, the 31st gets 429 even if every host is
  real. Each count comes back when its lookup returns, within milliseconds. An office behind
  one address meets this only if 31 of its requests arrive in the instant its host's
  60-second entry has run out.
- **E4. Held sessions: two marks, both default deny.**
  1. **Unverified accounts.** `SessionUser` gains `email_verified`. A session operation may be
     marked `allowed_while_unverified`; every unmarked one answers 403
     `email_verification_required` to a held session (ADR 0005 K11 and K12). Marked,
     exactly five: `getSession`, `signOut`, `verifyEmail`, `resendVerificationEmail` and
     `changeSignUpEmail`. (Corrected 17 Dec 2026, ARCH-09. D77: `verifyEmail` is a session
     operation, and it needs the held session as its second proof, ADR 0005 K14.4. D79:
     the two actions of the holding page, which only a held session may call, ADR 0005
     K14.6.) A spec-lint rule keeps the mark to those five, so a sixth is a change to
     this ADR.
  2. **Two-factor enrolment (IAM-02a).** A session operation may be marked
     `allowed_without_two_factor`; every unmarked one answers 403
     `two_factor_enrolment_required` (a problem type IAM-02a adds) when the signed-in person is
     staff and has no confirmed second factor (`SessionUser.two_factor_enabled` is false).
     **The gate acts on the person's role, not on the operation's audience:** staff means
     `"user".role` is not `end_user`, so a staff person is gated on an operation of any
     audience, and a customer is never gated. Marked, exactly seven: `getSession`, `signOut`,
     `startTwoFactorEnrolment`, `confirmTwoFactor`, `verifyEmail`,
     `resendVerificationEmail` and `changeSignUpEmail` (corrected 17 Dec 2026, ARCH-09,
     D77 and D79: an owner who has not verified is staff with no second factor, so
     without this mark the gate would refuse the operation that verifies and the two
     actions of the holding page; ADR 0005 K14.4 and K14.6). A new
     operation is gated unless marked; a spec-lint rule keeps the mark to those seven, so an
     eighth is a change to this ADR. No flag, header or setting turns the gate off. The gate reads the
     principal the session hook loaded and opens no transaction.
  3. **Both holds apply wherever a principal is loaded, not only on session operations**
     (corrected 13 Dec 2026, security review of PR #258, finding 1). A person is *held* when
     `isHeldForVerification` is true (ADR 0005 K11) and *gated* when they are staff and
     `two_factor_enabled` is false (item 2). Three surfaces load a principal. Each uses those
     two rules and keeps no copy of its own:

     | Surface | What a held or gated person gets |
     | --- | --- |
     | A `session` operation | 403 (items 1 and 2), unless the operation carries the mark |
     | A public operation with `session: 'optional'` (section 5: help centre reads, search, feedback, web form suggestions) | **Counts as no session.** On such an operation the verification-hold hook and the two-factor-gate hook clear the principal instead of answering 403. The handler sees no user; the answer is the one a request with no cookie gets, headers included; the CSRF hook, which runs after both (E3), judges the request as signed out, as it does an expired cookie (D11). Never a 401 and never a 403 |
     | The `/staff` socket | Refused `unauthorized` at the handshake and disconnected at re-validation (ADR 0009 section 3 step 4 and section 7) |

     The two marks exist only on session operations; neither opens the other two surfaces. A
     fourth surface that loads a principal is a change to this ADR.
- **E5. New operations wait for their PRD section 15 row** (Mohsin's step 2 PRD pull request,
  decision D2); each is then added by the story that serves it. Fourteen are new (corrected
  17 Dec 2026, ARCH-09: D74 added `POST /auth/sign_up/session`, and D79 brought back
  `POST /auth/verify_email/resend` and added `POST /auth/sign_up/email`, both as session
  operations; ADR 0005 K14.3 and K14.6):
  `POST /auth/verify_email`, `POST /auth/verify_email/resend`, `POST /auth/sign_up/email`,
  `POST /auth/sign_up/session`, `POST /auth/sign_in/recovery_code`,
  `POST /users/me/two_factor`, `POST /users/me/two_factor/confirm`,
  `POST /users/me/recovery_codes`, `POST /users/{id}/two_factor/reset` (D10, 13 Dec 2026: the
  admin's password travels in the body, and a body on DELETE can be dropped on the way; it was
  listed as `DELETE /users/{id}/two_factor`), `POST /invitations`,
  `GET /invitations`, `DELETE /invitations/{id}`, `POST /invitations/inspect`,
  `DELETE /users/{id}/sessions`. Three are public and join the named public list, each with a
  protection named there: the sign-up hand-over (`startSignUpSession`, `rate_limit`),
  recovery-code sign-in and inspect invitation (corrected 17 Dec 2026, ARCH-09, D74 and
  D77: verify email was the first of the three and is now a session operation.
  `POST /auth/verify_email` takes `{ token }`, needs a held session and answers with a new
  session cookie; `SignInRequest` gains the optional `verification_token`; ADR 0005
  K14.4).
  **The three operations of a held session** (added 17 Dec 2026, ARCH-09, D79):
  `verifyEmail`, `resendVerificationEmail` (`POST /auth/verify_email/resend`, no body,
  202 with no body, which means an email was queued) and `changeSignUpEmail`
  (`POST /auth/sign_up/email`, body `{ email }`, 200 `SessionResponse` and a new session
  cookie). When the address has had its three emails, each of the two answers 422
  `unprocessable` with the code `verification_email_limit` and changes nothing, with no
  `Retry-After`, count or time (corrected 17 Dec 2026, D82 and D84: the answer was the
  same whether or not an email was queued). Both list 422 in `errors`, because the
  generator adds none for an operation served by Better Auth (section 2). `SessionResponse`
  gains `verification`, null for a verified person, otherwise
  `{ email_sent, resend_wait_seconds, email_changes_left }` (ADR 0005 K14.3). Each has
  `access: { kind: 'session', capability: 'user.update_self', audience: 'all' }`, the
  shape `getSession` and `signOut` have (read in `packages/api-spec/src/schemas/`,
  17 Dec 2026), carries both marks of E4, needs the CSRF header, and keeps
  `servedBy: 'better-auth'` (E1), so no answer that sets a session cookie is kept for
  a replay. None is on the public list, and with them twelve operations say
  `audience: 'all'` (section 5 counts the nine of today's file). What each answers when a limit is reached is
  ADR 0005 K14.6 and K14.12; the three rate-limit rules they use (`verification_mail`,
  `signup_email` and `holding_page_ip`) are defined there and built by TEN-01 on
  INFRA-11.
- **E6. No `auth.*` event is a webhook event.** `WEBHOOK_EXCLUDED_EVENT_TYPES` holds every type
  that starts with `auth.`, and the spec lint fails one that is missing (ADR 0006 J1 and J2).
- **E7. A request body naming another workspace's ID is a 400** (D2, 11 Dec 2026): `tenant_id`
  is an unknown key like any other (section 2). No special check is added. PRD TEN-02 says 400
  as well (read on `main`, 17 Dec 2026; this rule said the PRD still answered 422).
- **E8. The CSRF token is derived from the session, never stored, and never compared with a
  cookie** (added 15 Dec 2026; IAM-05b builds it).

  **How this relates to the PRD (added 17 Dec 2026).** PRD section 15, Conventions, says
  "CSRF double-submit token on unsafe methods". E8 is that pattern in its signed,
  session-bound form (OWASP's "signed double-submit cookie"): the token is submitted twice,
  in the cookie that carries it to our page and in `X-CSRF-Token`, but the server checks the
  header against the value it recomputes, never against the cookie. Every request E8 refuses
  that a plain cookie-against-header comparison would accept is one PRD IAM-05 already
  refuses ("the CSRF token of another session"). The PRD line is not changed here, and E8
  does not decide how it should read: whether it is reworded is Mohsin's (the question of 17 Dec 2026 after the fitness table).
  If he reads the line as requiring the cookie comparison itself, this rule stops and is
  redesigned, because the PRD outranks it.
  1. **Generation.**
     `token = base64url(HMAC-SHA-256(csrfKey, "csrf:v1:" + tenant_id + ":" + session_id))`,
     43 characters, no padding. `csrfKey` is 32 bytes from
     `crypto.hkdfSync('sha256', cookieSigningKey, '', 'helpdesk/csrf/v1', 32)`, computed once at
     start-up: no new secret, and the cookie-signing key is never used directly for a second
     purpose. `session_id` is `auth_session.id`, never the session token. The workspace is in
     the message because `auth_session`'s key is `(tenant_id, id)`. Both IDs go into the
     message as lower-case UUID text with hyphens, 36 characters, which is the form Postgres
     returns; the known-answer test depends on it.

     **The key has a minimum length** (added 17 Dec 2026). Every token rests on the
     cookie-signing key, so `config/env.ts` refuses to start when that key, as the bytes
     handed to `hkdfSync`, is shorter than 32 bytes. The placeholder for it in
     `.env.example` is shorter than 32 bytes, so a copied example file does not start
     either, and the code needs no list of forbidden values. A test cannot tell a long
     guessable key from a random one; the G4 checklist row for the secrets manager (ADR 0005)
     covers where the real key comes from.
  2. **Delivery.** The `csrf` plugin sets the cookie `__Host-helpdesk-csrf` (`Secure`, `Path=/`,
     `SameSite=Lax`, no `Domain`, not `HttpOnly`, no `Max-Age`) on two kinds of response and
     on no other (corrected 15 Dec 2026: it was set on any response to a request with a
     principal, which could put the token on a public read that a cache keeps and hands to
     someone else):
     - the 200 of `getSession`;
     - every response that sets the session cookie: the last step of sign-in, the replace of
       ADR 0005 K8.2, an accepted invitation, the sign-up hand-over and a verified email
       address (`startSignUpSession` and `verifyEmail`, ADR 0005 K14.3 and K14.4; corrected
       17 Dec 2026, D74 and D77, ARCH-09), a changed sign-up address (`changeSignUpEmail`,
       ADR 0005 K14.6; D79), and any later operation that creates a session.
       The 201 of `createWorkspace` sets neither cookie: it answers on the apex host. It
       sets the five-minute sign-up cookie of ADR 0005 K14.3, which is half of a
       hand-over token and not a session; only `startSignUpSession` reads it.

     It clears the cookie on the response of `signOut` and on every 401 answered to a
     `session` operation (E2 row 2). The plugin never reads the cookie. It sets and clears
     without looking at what the request carried, so no answer depends on a cookie a
     neighbouring workspace's page could have planted. Every response that sets or clears the
     cookie carries `Cache-Control: no-store`. No other response carries it. In particular
     an optional-session operation never sets or clears it, so a held or gated person there
     (E4.3) gets exactly the headers of a request with no cookie. The cookie only carries the
     value to our own page.

     **The cookie is never weakened** (added 15 Dec 2026). The names and attributes of this
     cookie and of the session cookie are constants in the code. No environment variable,
     flag or build setting removes `Secure` or the `__Host-` prefix. If a browser refuses such
     a cookie on the local plain-http address, the local edge serves HTTPS (E9.5); nothing
     about the cookie changes.
  3. **Comparison.** On every unsafe method (`POST`, `PUT`, `PATCH`, `DELETE`) of a `session`
     operation, and of a `session: 'optional'` operation when a principal is still present
     after the hold and the gate (E4.3): recompute the token from the principal's workspace and
     session ID; read `X-CSRF-Token`; refuse unless it is one string that matches
     `^[A-Za-z0-9_-]{43}$`; then require
     `crypto.timingSafeEqual(Buffer.from(header, 'ascii'), Buffer.from(expected, 'ascii'))`.
     The pattern check comes first. After it both values are 43 ASCII bytes, so the
     comparison cannot throw and there is no text encoding left to choose. (Corrected
     15 Dec 2026: this checked "length in bytes exactly 43" and named no encoding. Run on
     Node 26.14: `timingSafeEqual` throws on unequal byte lengths, and a 43-character value
     holding one non-ASCII character is 44 bytes in UTF-8.) **The cookie is never read by the
     check**, so a cookie planted from another subdomain proves nothing. The token is never
     taken from the query string or the body. Refusal: 403 `csrf_failed`, in the CSRF slot of
     E3, before the body is parsed. Safe methods are not checked and never change state.
  4. **Rotation.** None on a timer and none per request: the token lives exactly as long as its
     session row. A new session (sign-in, the replace of ADR 0005 K8.2, an accepted invitation,
     the sign-up hand-over, a verified email address, a changed sign-up address; the last
     three as of 17 Dec 2026, D74, D77 and D79)
     has a new ID and so a new token; a deleted session has no principal and is answered 401
     first (E2 row 2). Changing the cookie-signing key changes every token. The web client, on
     `csrf_failed`, calls `getSession` once. It retries the change once, and only if
     `getSession` answers with the same user ID the page holds. If the ID differs or there is
     no session, it drops the change and reloads the page: another tab may have signed in as
     someone else, and the change must not run as that person (corrected 15 Dec 2026: it
     retried without comparing).
  5. The header and the cookie are on the logger's redaction list.

  Options: an HMAC of the session ID, recomputed (chosen: no storage, no per-process state, so
  several API instances agree at G4; safe against a planted cookie); a random cookie compared
  with the header (OWASP marks the naive form as discouraged: anyone who can write a cookie on
  the domain passes); a token column on the session row (state for no gain); the origin check
  alone (INFRA-11 builds one, for unsafe public auth operations only; D11's scenarios require
  the token on signed-in changes as a second layer). OWASP's signed recipe adds a random value
  to the message; it is left out because the server recomputes the expected value from its own
  session row and trusts nothing in the cookie. Forecast: prevents a page on one workspace's
  subdomain, which is same-site and so not stopped by `SameSite=Lax`, making a signed-in
  change. Cheap to change (one plugin, one client line; `v1` is in the message). Revisit if
  workspaces move to their own registrable domains. Not verified (15 Dec 2026): that every
  browser accepts a `__Host-` `Secure` cookie on the local plain-http host; INFRA-02b's local
  set-up checks it, together with the session cookie, which has the same question. If one
  refuses, item 2 decides: HTTPS locally, never a weaker cookie.
- **E9. One edge splits each host's paths between the api and the web app; neither app relays
  a browser's request to the other** (added 15 Dec 2026, ARCH-08). Until now no record said how
  `/api/v1` on a workspace host reaches the api container. Failure to prevent: an api that sees
  a relay's `Host` and a relay's address instead of the caller's, so the workspace would have
  to come from a forwarded header anyone can write, and every caller would share one
  rate-limit count.
  1. **The edge** is the one process that splits the paths of a workspace host or the apex
     host. It sends a request to the api container when the path is `/api/v1`, starts with
     `/api/v1/` or `/socket.io/`, or is exactly `/healthz` or `/readyz` (the contract's three
     bases, section 2, and ADR 0009's socket path). Every other path goes to the web
     container. The request is forwarded as it came: the same `Host`, path and headers,
     WebSocket upgrades included, with one exception. The edge sends the api no `Forwarded`,
     `X-Forwarded-*` or `X-Real-IP` header: its configuration removes any the caller sent and
     any the edge software would add by itself. The api reads none of them, and Fastify's
     `trustProxy` stays `false`. (Corrected 15 Dec 2026: this said "the edge adds no header
     that names the caller", which a proxy's defaults do not keep.) Towards the web container
     the edge also removes every such header, whoever added it, `X-Forwarded-For` and
     `X-Forwarded-Host` included. The one possible exception is an `X-Forwarded-Proto` of
     its own, which INFRA-02b settles (Next.js may need one to build an https address; not
     verified); if it sends one, the value is the edge's, never the caller's (added 17 Dec
     2026; corrected that day: the rule let the edge add an `X-Forwarded-For` of its own,
     which the check row forbids).
     The web container's own
     `/healthz`, which its compose health check uses, is asked inside the container and never
     through the edge.
  2. **No relay in the apps.** `apps/web` has no rewrite, proxy file or route handler that
     forwards a browser's request to the api, and `apps/api` serves no page. The browser calls
     the api on the page's own origin with a relative address
     (`createApiClient({ baseUrl: '/api/v1' })`), so cookies, `Origin` and the CSRF token (E8)
     behave locally as they will in the cloud.
  3. **Server-side calls are not relays.** Next.js server code (server rendering,
     `session.server.ts`) calls the api container straight over the internal network, at the
     address in `API_INTERNAL_URL`, with the workspace host as its `Host` header and the
     browser's cookie. The workspace host is the `Host` header of the browser's request as
     the web server received it, never `X-Forwarded-Host` or any other forwarded header
     (added 17 Dec 2026). From the browser's request it copies the `Cookie` header and the
     request ID, and nothing else. It never passes on `CF-Connecting-IP`, `Forwarded`,
     `X-Forwarded-*`, `X-Real-IP` or `Origin`. Every server-side call goes through one
     server-only module in `apps/web/src/lib/` that builds its headers this way (added
     15 Dec 2026). Such a call carries no `Origin` and comes from the web container's address,
     which is outside the range of item 6, so the api never takes a client address from it.
     It is therefore never an operation that has an `ip` rule or the origin check: those are
     called by the browser only (INFRA-11). The later story that builds the PRD's default API
     limits must say how a server-side call is counted before it adds an `ip` rule to an
     operation the web server calls.
  4. **What the api sees, place by place.** `request.clientIp` and `TRUSTED_PROXY` are
     INFRA-11's; this table says what they mean once the route is fixed.

     | Where | The edge | The api's socket peer | `TRUSTED_PROXY` | The client address |
     | --- | --- | --- | --- | --- |
     | The compose stack on a developer's machine and in CI | the compose service `edge` (item 5) | the `edge` container: one address for every caller | `true`, with the range of item 6; both set in the compose file | the `CF-Connecting-IP` the caller sent, else the edge's address |
     | The demo on the Mac mini, until G4 | the same compose service `edge`. `cloudflared` (`infra/tunnel/`; the tunnel is in the stack, ADR 0001) has one rule, which hands every request for the product's host names to `edge`, and the 404 catch-all. It does not split paths | the `edge` container | the same | `CF-Connecting-IP`, which Cloudflare sets. That Cloudflare replaces a value the caller planted is proved on the live tunnel before the api is shown through it (check below) |
     | `pnpm dev`: processes on the host, no containers | the same edge software, started by the dev script, listening on 127.0.0.1 | 127.0.0.1 | `false`, the default in code and the value in `.env.example` | the socket address, so all local callers share each `ip` count |
     | The cloud, from G4 | the load balancer's path rule, with or without Cloudflare in front | the load balancer | `true` only when the header read is one the edge itself sets and overwrites. A managed load balancer has more than one address (as I understand it; no provider is chosen), so the one-address rule of item 6 is changed at G4 by an amendment to this ADR, never by a setting (corrected 15 Dec 2026: this said "with the load balancer's range") | decided at G4 (a checklist row): the header and the range must match the edge really in front |

     (Corrected 15 Dec 2026, taking the security review's suggestion: on the demo the tunnel
     split the paths itself, a second copy of the split that a test had to keep in step with
     the first. Now there is one split, in one file, and the api has one peer everywhere
     before G4. Cost: one more local hop on the demo.)
  5. **The edge service, and who can reach the api** (corrected 15 Dec 2026, twice: this item
     first said "nothing reaches the api except through an edge", then that a process on the
     machine reaches it only through the edge; neither was true for containers).
     - `docker-compose.yml` has a service named `edge` (INFRA-02b). It is the only service
       that publishes the product's port on the host (3000, the port the compose file already
       keeps for the web app), bound to 127.0.0.1. `api` and `web` publish no host port. So
       nothing outside the machine reaches the api except through Cloudflare and the edge.
     - Compose has four networks for this. `front` holds exactly `edge` and `api`; its
       address range is fixed in the compose file (a private /28 that INFRA-02b picks), it
       is IPv4 only, and `edge` has one fixed address inside it (`ipv4_address`, also picked
       by INFRA-02b).
       `pages` holds exactly `edge` and `web`. `tunnel` holds exactly `edge` and, once it is
       in the stack, `cloudflared`, which is on no other network: the tunnel can open a
       connection to the edge and to nothing else in the stack. The default network holds
       everything else, `api` and `web` included, and neither `edge` nor `cloudflared`. So
       the edge has no route to Postgres, Valkey or storage, and `edge` and `api` share
       exactly one network, which is why the api always sees the edge at its fixed `front`
       address. (Corrected 15 Dec 2026: there were three networks, `cloudflared` sat on
       `front`, and the edge had no fixed address.)
     - **Who can open a connection to the api without the edge.** Every container on the
       default network: the web app, and images we did not write (the mail catcher, the
       model runner, the observability stack). On Linux also a process on the host, which
       can connect to a container's own address; the api then sees a network's gateway
       address as its peer (as I understand it; not run). The api answers all of them and
       believes nothing they say about the caller's address, because none of them has the
       edge's address (item 6).
     - **Who can call the api through the edge, besides a browser.** A process on the
       machine, at `127.0.0.1:3000`. On Docker Desktop (the Mac mini, a developer's Mac)
       also any container of the stack, at `host.docker.internal:3000`, which Docker Desktop
       hands to the host's own 127.0.0.1 (as I understand it; not run). On Linux a container
       cannot reach a port published on 127.0.0.1 (as I understand it; not run). INFRA-02b
       records what really happens on both (check below). The edge passes
       `CF-Connecting-IP` on from whoever calls it, so such a caller is believed about its
       own address. "What this accepts" in item 6 says what that is worth.
     - Outside containers (`pnpm dev`, a test that starts the app) the api, the web server
       and the edge listen on 127.0.0.1 only. The listen address `0.0.0.0` appears only in
       the `environment` of a compose service, and of the deployment at G4. It is never a
       default in code, never in a `package.json` script and never in `.env.example`. The
       name of the api's listen-address variable is fixed in TEN-02's `env.ts`. INFRA-02b
       says how `pnpm dev` starts the edge so that it reaches two processes bound to
       127.0.0.1 (on Linux a container cannot, as I understand it; not run), and it may not
       widen the listen address to do so.
     - What `edge` runs is Mohsin's to accept (question below), because it adds a piece to
       the stack: recommended, Caddy 2 as one more pinned image with a config file in
       `infra/edge/`; the fallback with no new image is a short Node script of our own on the
       `node` image compose already pins. One condition holds for either (added 15 Dec 2026):
       if INFRA-02b finds a browser that refuses the cookies of E8.2 on plain http, the local
       edge serves HTTPS. The service name, the published port and items 1 to 4 are the same
       either way.
  6. **When the api believes `CF-Connecting-IP`** (corrected 15 Dec 2026: the flag alone
     believed the header from any caller that could open a connection; corrected again
     15 Dec 2026: the believed range was all of `front`, wider than the edge). Two things
     must both hold: `TRUSTED_PROXY` is `true`, and the socket peer's address is the one
     address in `TRUSTED_PROXY_CIDR`. Otherwise the client address is the socket address,
     whatever the request's headers say. `TRUSTED_PROXY_CIDR` holds exactly one address,
     written with its full prefix: `/32` for IPv4, `/128` for IPv6. With the flag `true` and
     the value missing, malformed, a list, or any wider range (a shorter prefix), the api
     refuses to start. Before the comparison the peer's address is normalised: an
     IPv4-mapped IPv6 address (`::ffff:a.b.c.d`, the form Node reports on a socket that
     listens on `::`) counts as the IPv4 address `a.b.c.d`. The compose file sets both in the
     `api` service's `environment`; the value is the fixed `front` address of `edge` followed
     by `/32`. `.env.example` holds `TRUSTED_PROXY=false` and an empty value, with this
     reason, so a copied file believes nobody. TEN-02's `env.ts` declares both names;
     INFRA-11 reads them. The variable keeps its name: at G4 it may hold a range again, by an
     amendment (item 4).

     **E2E runs and the `ip` rules.** On one machine every caller has the same socket address
     whichever way a request is routed, so with the flag off all tests would share each `ip`
     count (TEN-01's 5 signups per address per hour would be used up by the first five, for
     every run in that hour). E2E runs against the compose stack, where the flag is on, and
     the Playwright fixture sends each test its own address in `CF-Connecting-IP`, one /64 per
     test from the documentation range `2001:db8::/32`. No limit is changed and no switch
     turns the limiter off for tests.

     **What this accepts** (corrected 15 Dec 2026: this named only a process on the machine).
     Until G4 the header is believed from whoever can call the edge, and that is more than
     browsers (item 5): a process on the machine at `127.0.0.1:3000` and, on Docker Desktop,
     a container of the stack at `host.docker.internal:3000`, an image we did not write
     included. Each can write the header and so choose the address its own requests are
     counted under. That gets it past the limits that count by address (signup, sign-in
     attempts, `host_lookup_ip`) and puts an address of its choosing in the audit rows its
     own requests cause. It gets no session, no row of any workspace and no way round RLS or
     a capability check. It is a program already running on a developer's machine or on the
     Mac mini, and the data there is demo data until G4 (CLAUDE.md rule 7). It is not closed
     before G4, because the e2e fixture above uses the same path. A caller from outside
     arrives through Cloudflare, which sets the header (item 4). `pnpm dev` is outside the
     static test over `docker-compose.yml`: there the api listens on its own port on
     127.0.0.1, any local process can reach it without the edge, and the flag is off. The
     cloud's values are set on purpose at G4 (item 4), and the G4 checklist row must show
     that no caller except the real edge has its header believed.
  7. Presigned file links are outside this split: the browser reaches storage at
     `S3_PUBLIC_ENDPOINT` (ADR 0004).
  8. **`/readyz` answers from a result at most 5 seconds old** (added 15 Dec 2026). It is
     public on every host, and each fresh answer costs three dependency checks. The api
     starts at most one set of checks in any 5 seconds, by an injected clock. A request that
     arrives in between, or while a set is running, gets that set's result. So a flood of
     `/readyz` costs one set of checks per 5 seconds for each api process. The alternative,
     not routing `/readyz` from outside, was not taken: it protects one edge's configuration,
     and this protects every place the api runs.

  | Option | For | Against |
  | --- | --- | --- |
  | An edge that splits by path: the compose `edge` locally and on the demo, where the tunnel hands it everything; a load balancer rule at G4 (chosen) | The api gets the caller's `Host` and one known peer; local, demo and cloud have the same shape; WebSocket and streams pass through untouched | One more service to run locally and on the demo, and one more hop on the demo |
  | A Next.js rewrite in `apps/web` | Nothing new to run | Read in the Next.js source (`proxy-request.ts`, `canary` branch, 15 Dec 2026): a rewrite to another server replaces `Host` with the destination's and puts the original in `x-forwarded-host`, and sends no client address. The api would have to trust a forwarded host to find the workspace, and every caller would arrive from the web container. Every api call, stream and socket would also pass through the page server |
  | Two origins locally (pages on one port, the api on another) with a CORS rule | Nothing new to run | A cross-origin rule and cookie behaviour that exist only on a developer's machine: the origin check and the CSRF token would be tested on a shape production never has |
  | The api in front, relaying pages to the web app | One published port | The most sensitive process carries page traffic; a new proxy dependency inside `apps/api` |

  **Forecast.** Prevents the failure above. Cost: one small container locally and on the demo
  (INFRA-02b measures it and counts it in the 1.12 GiB left for the apps) or one script; on
  the demo one tunnel rule; no money. Cheap to change until the first page calls the api,
  expensive after: every e2e test and the cookie, origin and CSRF rules then assume one
  origin. G4: nothing here blocks the move; it maps to one path rule on a load balancer. One
  rule changes on purpose then: a managed load balancer has more than one address, so the
  one-address check of item 6 is amended at G4, in this ADR and in `env.ts` (one validation
  and its test; corrected 15 Dec 2026). The `/readyz` result of item 8 is
  state inside one process on purpose: readiness is each instance's own. Revisit when the api
  moves to its own host name (then CORS and the cookie scope are designed, not improvised).
  Inferred, not run: that `cloudflared` passes `Host` and WebSocket upgrades through unchanged
  and that Cloudflare overwrites a caller's `CF-Connecting-IP` (the live-tunnel check below
  proves or refutes both); what the chosen edge software adds to a request by default (the
  stub-upstream check below holds it, whatever the software); that Caddy can serve HTTPS
  locally from a certificate authority of its own. Read in Cloudflare's documentation
  (15 Dec 2026): ingress rules match by host name, with a leading wildcard, and must end with
  a catch-all rule.

**Forecast.** Prevents the three failures above. Cost of changing later: E1 and E2 are cheap;
E3 is expensive after the first ten routes, because every handler and test then assumes the
order. Cost now: none in money or operations; a check that needs the body must live in the use
case. The two marks of E4 are cheap to change (one flag on an operation and one lint list) and
fail closed: an operation nobody marked is refused, not exposed. G4: nothing here blocks the move.

| Check | Story | Fails when |
| --- | --- | --- |
| B's cookie on A's host: 401, byte-identical to no cookie; a database read as the API role with tenant A set finds none of B's sessions | IAM-01a | the status or the body differs |
| B's session on B's host with A's record ID: 404, byte-identical to an unknown ID; A's rows are unchanged; A's own request succeeds | TEN-02 (the generated leak test, ADR 0002), IAM-05, and the enabler story of ADR 0014 section 17 for conversation operations | the status or the body differs, or A's row changes |
| An agent's malformed body to an admin operation is 403, not 400 | IAM-05 | the answer is 400 |
| A refusal that needs the body or the record (E2 row 7) comes after 400 and after 404: an admin's malformed body to an operation whose use-case rule would refuse them is 400; another workspace's record ID is 404, not 403, and that record is unchanged | IAM-05 (a test handler that calls the pure rule after validation), IAM-02b (the reset route) | a use-case 403 is returned before the schema or the record was checked, or the 403 tells B's record from an unknown ID |
| E2 row 6, the 428 half (added 17 Dec 2026; a test operation registered through `registerContract` with a required `If-Match`, a spy on its handler). `If-Match` missing and nothing else wrong: 428 `precondition_required`, byte-identical for an ID that exists, an unknown ID and another workspace's ID, and the handler never ran. `If-Match` missing together with a malformed path ID, a malformed body, or a malformed `Idempotency-Key`: 400 each time, never 428 | TEN-02 | a 428 differs between IDs, a handler runs, or a second fault still answers 428 |
| E2 rows 5 and 6, the 412 half (added 17 Dec 2026). An update with a well-formed but stale `If-Match`, sent for an unknown ID and for another workspace's ticket ID: 404 both times, byte-identical, and that ticket is unchanged. The same update from an agent whose ticket-access scope leaves the ticket out: 404, byte-identical to the unknown ID, with no field of the ticket in the body, and the ticket is unchanged. The same update from an agent who may see the ticket: 412 with the current ticket | TKT-01a (the first operation with `If-Match`: unknown ID, other workspace, the 412), IAM-06 (the agent out of scope) | a stale update answers 412, or any ticket field, to a caller who may not see the ticket |
| The origin rule (E2; added 17 Dec 2026; two workspaces A and B on the test base domain). To a test handler on the contract operation `signIn`, on A's host (IAM-01a builds the real one): `Origin` of A's own origin passes on to the next hook; B's origin is 403 `origin_not_allowed`, and so are the apex origin, A's origin with another scheme or port, a look-alike host that ends in A's host, `null`, and the header sent twice; B's origin is still refused when the request also carries an `X-Forwarded-Host` naming B's host. With no `Origin`: `Sec-Fetch-Site: same-origin` passes, `same-site`, `cross-site` and `none` are each 403, and a request with neither header passes. To a test operation with `base: 'apex'`: the apex origin passes and A's origin is 403. No refusal body holds the header's value. With `NODE_ENV=production` and `APP_SCHEME=http` start-up fails | INFRA-11 | another workspace's page, or any origin but the allowed one, reaches a public auth handler |
| A `subject` rule's place (E2; added 17 Dec 2026; a test operation with a `subject` rule already used up, a spy on the use case): with a valid body and an unknown record ID the answer is 429 `rate_limited`, not 404, and the use case never ran; with a malformed body it is 400, not 429 | INFRA-11 | the 429 waits for the record lookup, or comes before validation |
| A held session gets 403 on every unmarked session operation, generated from the contract; nothing changes at B | TEN-01 | an unmarked operation answers |
| A staff person with no confirmed second factor gets 403 `two_factor_enrolment_required` on every session operation not marked `allowed_without_two_factor`, in a test generated from the contract over every session operation whatever its audience; the seven marked operations answer (corrected 17 Dec 2026, D77 and D79: `verifyEmail` and the two actions of the holding page joined the four); a customer in the same state is not gated; the gate opens no transaction (the pool-of-one test) | IAM-02a | an unmarked operation answers, an eighth operation carries the mark, a customer is gated, or the gate takes a connection |
| On an operation with `session: 'optional'` (a test handler on the real contract operation `getHelpCenterArticle` until KB-07 ships it, as in ADR 0002's testing note), the cookie of a held person (a customer with `is_verified` false, in an active workspace) and the cookie of a gated person (staff with `two_factor_enabled` false) each get the answer a request with no cookie gets: status, body and headers. None of the three answers carries a `Set-Cookie`: the CSRF cookie is set and cleared only where E8.2 says, and the session hook does not refresh or re-issue the session cookie of a held or gated person on such an operation (clause added 15 Dec 2026). A verified, enrolled person gets the signed-in answer (the positive control). `sendArticleFeedback` with a held or gated cookie and no CSRF token is judged as signed out. A held or gated person at A changes nothing for the same email at B (E4.3) | TEN-01 (held), IAM-02a (gated), IAM-05b (the CSRF clause), IAM-01a (the session cookie clause) | a held or gated cookie widens what is returned, or is answered 401 or 403 |
| `/api/auth/*` answers 404 (the G0 condition on question 2) | IAM-01a | any path under it answers otherwise |
| A request body with the key `tenant_id` is a 400 naming the key, and no row of A changes | TEN-02 | the answer is not 400, or a row changes |
| A test reads the `name` of each `onRequest` hook function of `buildApp()` and compares them, in order, with `ON_REQUEST_SLOTS`, and compares `ON_REQUEST_SLOTS` with the nine hook names of E3's table written out in the test (added 15 Dec 2026; corrected 15 Dec 2026 to compare identifiers) | TEN-02 (the list), INFRA-11 (its three) | a hook is out of order, renamed or outside the list |
| Slot 1's cache and line (E3, "Slot 1 and the database", rules 1 and 2; fake clock, a spy on the lookup query): a second request for a known host inside 60 s runs no query and one at 60 s plus 1 ms does; an unknown host is remembered for 10 s; after 10,001 different hosts the cache holds 10,000; with a pool of five and no connection held by the test, 50 requests for 50 hosts not in the cache are all started before any lookup is answered; the spy keeps each lookup query open until the test releases it and counts the queries open at once; the most it ever counts is one, and all 50 requests finish (corrected 17 Dec 2026: with a pool of two and one connection held only one was free, so lookups run side by side passed as well); with 100 lookups waiting the next gets 503 `unavailable`; a host looked up as unknown answers for its workspace at once after signup creates it. Two workspaces: A's host never resolves to B, and deleting A's entry leaves B's (added 15 Dec 2026). A known host sent again in upper case, with a port and with a trailing dot runs no second query and adds no second entry. Inside the lookup's transaction `SHOW statement_timeout` reads `2s`, and on the same pooled connection afterwards it reads the pool's own value; a lookup whose query is refused with Postgres's timeout code `57014` (thrown by a stub, no real wait) is answered 503 `unavailable` and leaves no entry (the last two sentences added 15 Dec 2026). In this row every request for a host the cache cannot answer comes from its own client address (the injected request's `remoteAddress`), so the row still passes once INFRA-11 adds rule 3. Operations with no workspace (added 17 Dec 2026): `/healthz`, `/readyz` and a test operation with `base: 'apex'`, each asked on a host no workspace has while 100 lookups are waiting (the state in which a `base: 'api'` request gets 503): none starts a lookup query, none is answered by slot 1, and the cache is as it was (corrected 17 Dec 2026: this also asked TEN-02 for the address's count, which INFRA-11 builds; that clause is in the row "Slot 1's limit") | TEN-02 (TEN-01 the signup and verification clause) | a cached host costs a query, an entry outlives its time, two lookup queries are open at once, a health check or signup costs a lookup or is refused by slot 1, one workspace's entry answers for another, two spellings of one host cost two queries, or a lookup can run without its timeout |
| Slot 1's limit (rule 3; fake clock, a spy on the lookup query): 100 requests from one address for 100 different unknown hosts, sent at once (all 100 are started before any is answered, and the spy holds the first query open until all 100 have reached slot 1), run at most 30 lookup queries, and the other 70 get 429 `rate_limited`; the same 100 sent one after another inside a minute also run at most 30; a request from a second address is still looked up; after 100 requests, one after another, for known hosts, in the cache or not, the address's count is 0; `/healthz`, `/readyz` and a test operation with `base: 'apex'`, 100 times each from one address: the address's count is 0 and none is answered 429 by slot 1 (clause added 17 Dec 2026, moved here from the row "Slot 1's cache and line"); with the counter store stopped the lookups go ahead (added 15 Dec 2026; corrected 15 Dec 2026: the requests are sent at once, and the count is read back after found hosts) | INFRA-11 | a flood of unknown hosts from one address costs more than 30 queries a minute, sent together or one by one; a found host keeps its count; a health check or signup takes from the count; or a stopped counter store refuses real workspaces |
| Known answer: with a fixed key, workspace and session ID the token equals a value fixed in the test and computed once by a second HMAC implementation. The token of another session of the same person, of another person in A, and of the same person's session at B is refused 403 `csrf_failed`. A header of 42 or 44 characters, one of 43 characters holding a non-ASCII character, one of 43 holding `+`, `/` or `=`, and a header sent twice are each refused 403 without an exception. A planted `__Host-helpdesk-csrf` cookie with a matching header is refused. After the replace of K8.2 the old token is refused and the new one accepted. No token is in a captured log line (E8; added 15 Dec 2026; the header cases corrected 15 Dec 2026) | IAM-05b | a foreign or stale token passes, the cookie is trusted, or the check throws |
| The cookie-signing key's length (E8.1; added 17 Dec 2026): with a key of 31 bytes start-up fails, and the error names the setting and never the value; with 32 bytes the api starts. A test reads `.env.example` and finds the key's placeholder shorter than 32 bytes | IAM-01a (the story that adds the key to `config/env.ts`) | the api starts on a short key, or on the example file's value |
| The CSRF cookie (E8.2; added 15 Dec 2026). A test generated from the contract calls every operation as a signed-in person and finds `Set-Cookie` for `__Host-helpdesk-csrf` only on `getSession` and on the responses that set the session cookie; `signOut` and a 401 on a session operation clear it, with or without the cookie in the request; every response that sets or clears it has `Cache-Control: no-store`. Two workspaces: B's session cookie sent to A's host gets the 401 and the clearing `Set-Cookie`, never a token. A source test finds both cookie names and their attributes as literals, with `secure: true`, and no environment value in the cookie options | IAM-05b (the CSRF cookie), IAM-01a (the session cookie in the source test) | the cookie rides on a response a cache may keep, an answer depends on the cookie sent, or a setting can drop `Secure` or `__Host-` |
| The web client's retry (E8.4; added 15 Dec 2026; unit test with a fake `fetch`): after 403 `csrf_failed`, a `getSession` that answers the same user ID leads to exactly one retry; a different user ID, or a 401, leads to none, and the page reloads | IAM-05b (the client line, frontend-dev's lane) | a change is retried as another person |
| Static test over `docker-compose.yml` and `.env.example`: `edge` is the only service that publishes the product's port, and binds it to 127.0.0.1; `api` and `web` have no `ports`. `front` holds exactly `edge` and `api`, `pages` exactly `edge` and `web`, `tunnel` exactly `edge` and (once it exists) `cloudflared`, which is on no other network, and `edge` is not on the default network. The subnet of `front` is fixed and IPv6 is not enabled on it, `edge` has a fixed `ipv4_address` inside it, and the `TRUSTED_PROXY_CIDR` in `api`'s `environment` is that address followed by `/32`. `.env.example` holds `TRUSTED_PROXY=false`. `0.0.0.0` is in no file under `apps/`, in no `package.json` script and not in `.env.example`. Stack test: through the edge, `/readyz` is answered by the api and `/` by the web app (E9.1, E9.5, E9.6; added 15 Dec 2026; the network, range and listen-address clauses corrected 15 Dec 2026, and again that day for the edge's fixed address and the `tunnel` network) | INFRA-02b | the api or the web app is published on the host, the believed value is anything but the edge's own address, the tunnel shares a network with the api, a copied `.env.example` trusts a header, or a path goes to the wrong container |
| The edge with its committed configuration, in front of two stub upstreams that record what they receive: a request carrying planted `Forwarded`, `X-Forwarded-For`, `X-Forwarded-Host`, `X-Forwarded-Proto` and `X-Real-IP` reaches the api stub with none of them, and with `Host`, path, `Cookie` and `CF-Connecting-IP` unchanged; a WebSocket upgrade on `/socket.io/` reaches the api stub. The same planted request for a page path reaches the web stub with `Host` unchanged, with no `Forwarded`, `X-Forwarded-For`, `X-Forwarded-Host` or `X-Real-IP`, and with either no `X-Forwarded-Proto` or one that is not the planted value (E9.1; added 15 Dec 2026; the web stub clause added 17 Dec 2026) | INFRA-02b | the edge passes on or adds a forwarded header towards the api, passes a caller's forwarded header on to the web app, changes `Host`, or drops the upgrade |
| The client address (E9.6; fake clock; added 15 Dec 2026; the one-address clauses corrected 15 Dec 2026). With the flag on and one address set: a request whose peer is that address, also when the peer is reported as `::ffff:` followed by it, is counted under its `CF-Connecting-IP`; 30 sign-in attempts inside a minute from one peer with any other address, the next address in the same /28 included, each with a different `CF-Connecting-IP`, are counted together, so a rule of 20 a minute answers 429 from the 21st (INFRA-11 proves it with a test rule of 20 a minute on a test operation; IAM-01a repeats it with `signin_ip` on `signIn`, which INFRA-11 cannot run because IAM-01a builds both; corrected 17 Dec 2026). With the flag on and the value missing, malformed, two addresses, or a wider range (`/31`, `/28`, `0.0.0.0/0`, `/127`, `::/0`), start-up fails; with `/32` or `/128` it starts. With the listen-address variable unset the api listens on 127.0.0.1. Source test: no file under `apps/api` or `packages/`, tests excepted, contains `x-forwarded`, `x-real-ip` or reads a `forwarded` header, and `trustProxy` is absent or `false` | INFRA-11 (with a test rule of 20 a minute), IAM-01a (the same count with `signin_ip` on `signIn`), TEN-02 (`env.ts`, the start-up refusal and the listen address) | a caller that did not come through the edge chooses its own count, the api starts with more than one believed address, or the api reads a forwarded header |
| Source test: the Next.js config of `apps/web` defines no `rewrites`, and no `proxy.ts` or `middleware.ts` in `apps/web` forwards a request to the api. Unit test of the one server-side module of E9.3: given a browser request carrying `Cookie`, `CF-Connecting-IP`, `X-Forwarded-For` and `Origin`, the outgoing call has the `Cookie`, the request ID and the workspace `Host`, and none of the other three; given `Host` of workspace A and a planted `X-Forwarded-Host` of workspace B, the outgoing `Host` is A's (clause added 17 Dec 2026); a source test finds no other use of `API_INTERNAL_URL` (E9.2, E9.3; added 15 Dec 2026; the module clause added 15 Dec 2026) | INFRA-02b (it creates the config); the story that adds the first server-side call (the module) | a relay appears in the web app, or the web server passes on a header that names the caller |
| Through the edge: the signup journey lands on the new workspace's host and its first api call is answered for that workspace, not with the unknown-host 404; workspace B's cookie sent to A's host is 401 (E2 row 2); a WebSocket connects on `/socket.io/` (E9.1; added 15 Dec 2026) | TEN-01 (e2e, the journey), IAM-01a (e2e, the cookie), the realtime enabler of ADR 0009 (the socket) | the edge changes `Host`, a request for A is served as B, or the upgrade is dropped |
| Two signup tests in one e2e run each read `RateLimit-Remaining: 4` after their first signup, with the real rule of 5 per address per hour (E9.6; added 15 Dec 2026) | TEN-01 (e2e; its test-engineer lane adds the fixture in `e2e/fixtures/`) | tests share one address, or a limit was loosened for tests |
| Static test: the tunnel's configuration has one rule for the product's host names, pointing at the `edge` service, and ends with the 404 catch-all; it has no `path` rule and names neither `api` nor `web` (E9.4; added 15 Dec 2026; corrected 15 Dec 2026, when the tunnel stopped splitting paths) | the story that writes `infra/tunnel/` (none is filed for step 2; the orchestrator files it before the first demo through the tunnel) | the tunnel reaches the api or the web app without the edge |
| On the live tunnel, before the api is first shown through it: two requests to an operation with an `ip` rule, each with a different planted `CF-Connecting-IP`; the second answer's `RateLimit-Remaining` is one lower than the first, so both were counted under the sender's real address. The same run shows `Host` arriving unchanged and a WebSocket connecting. This needs Cloudflare, so it cannot run in CI and is not a test that fails a build: the devops-engineer runs it once and puts the output in the PR, and it is a row on the checklist of the gate at which the demo is first shown (E9.4; added 15 Dec 2026) | the story that writes `infra/tunnel/` | Cloudflare passes on a planted address (then the api is not shown through the tunnel until this ADR is amended) |
| `/readyz` (E9.8; fake clock, spies on the three checks; added 15 Dec 2026): 100 requests inside 5 s run each check once; a request at 5 s plus 1 ms starts a second set; a request that arrives while a set is running gets that set's result. With one dependency failing, and with all three, the 503 is compared whole with an answer written out in the test: the status, the content type, and every key and value of the body, each `errors[].message` included, because N4's lint reads `detail` and not `errors[].message` (clause added 15 Dec 2026) | INFRA-02b | a flood of `/readyz` costs more than one set of checks per 5 seconds, or a 503 holds any text the test did not write out |
| What a container can reach on the host (E9.5; added 15 Dec 2026). Stack test, run on the Mac mini (Docker Desktop) and in CI (Linux): a throwaway container on the stack's default network asks for `/healthz` at `host.docker.internal:3000` and at its own gateway's address on port 3000. The test holds the expected result for each platform as a constant, chosen by what `docker info` reports (expected by E9.5: answered on Docker Desktop, not answered on Linux), and the PR records both observed results | INFRA-02b | an observed result differs from the constant. If the first run differs from E9.5, the orchestrator is told and E9.5 and "What this accepts" are corrected before the story is finished |

**Questions Mohsin checks at G0 (added, answered 11 Dec 2026).** Sending another workspace's
ID in a request is refused as a malformed request (400), not with its own message (422):
**decided, D2.** A signed-in person at one workspace who presents their cookie at another is
simply signed out there (401): **accepted with the plan.**

**Question for Mohsin (added 15 Dec 2026, E9.5; not yet answered; can be accepted with the
others of 15 Dec 2026).** On your Mac, in CI and on the demo, pages and the API must share one
address, as they will in the cloud, so a small traffic director has to sit in front of the
two. Recommended: Caddy, a widely used open-source web server (Apache 2.0 licence), as one
more container. Cost: no money; one more image to keep up to date; a little memory, measured
by INFRA-02b. The alternative that adds nothing to the stack is a short script of our own,
which we would then test and maintain ourselves. One thing bears on the choice (added
15 Dec 2026): if a browser refuses our sign-in cookies on a plain http address, the traffic
director must also serve https on your Mac, because the cookies are never loosened (E8.2).
Caddy is built to do that (as I understand it; not run here); with the script we would write
and maintain the certificate handling ourselves. Nothing is built on Caddy until you say yes;
a no means the script, and nothing else in E9 changes. What would change the recommendation:
the memory left on the Mac mini running short.

**Question for Mohsin (added 17 Dec 2026, E8; can be accepted with the others).** The PRD
calls our protection against forged requests a "double-submit token". We build the stronger,
signed form of it: the page sends the token back in a header, and the server checks it against
a value it works out itself from the sign-in session, not against the cookie, because a page
on another customer's subdomain could plant a cookie. Every scenario of IAM-05 passes
unchanged. (a) Leave the PRD line as it is: recommended now, nothing to do. (b) Also reword it
to "session-bound CSRF token" the next time the PRD is edited: recommended then, so the two
texts use one name. What would change this: if you want the plain cookie comparison itself,
say so and E8 is redesigned.

## Context

Every feature story adds endpoints, and five agents write them. Without one enforced contract,
each endpoint drifts: one paginates by offset, one returns camelCase, one forgets its error
shape, one is public by accident. PRD section 15 sets the conventions and ADR 0001 says the Zod
schemas are the source. This ADR decides the tools, how an operation is declared, and which
checks fail the build when a convention is broken. It is expensive to change once P1 stories
build on it, and the wire format (paths, field names, problem types) is a one-way door once
integrators exist.

## Options

**Fastify Zod type provider** (turns the Zod schemas into Fastify validation)

| Option | For | Against |
| --- | --- | --- |
| A. `fastify-type-provider-zod` 7 (chosen) | The provider the Fastify ecosystem uses; supports Zod 4; gives the validator, the serializer and a typed validation error. Confined to two files, so cheap to replace. | Declares peer packages for its Swagger transform (`@fastify/swagger`, `openapi-types`) that we do not use and do not install. |
| B. `fastify-zod-openapi` 5 | Validation and OpenAPI from one author. | Brings its own OpenAPI generator (`zod-openapi`) and `@fastify/swagger`, so it decides option 2 below for us; fewer users. |
| C. Our own two compilers (about 40 lines) | No dependency. | We would own request validation glue, the most security-sensitive code in the package, for no gain. |

**OpenAPI generator** (turns the Zod schemas into `openapi.json`)

| Option | For | Against |
| --- | --- | --- |
| A. Zod 4's own `z.toJSONSchema` plus our document builder, about 400 lines (chosen) | The hard part, schema conversion, is done by Zod itself, in the JSON Schema dialect OpenAPI 3.1 uses, so it can never lag a Zod release. The builder is where our rules live: the standard error set, security from `access`, `x-capability`, sorted output. No timestamps and a fixed key order, so the drift check is stable. | We own the document assembly. Covered by validating against the official OpenAPI 3.1 schema in every test run. |
| B. `zod-openapi` 6 | Maintained; also built on `z.toJSONSchema`. | Still needs our glue for errors, security and capabilities, so it saves about 80 lines. Names components through Zod's global registry, which other libraries also write to, and renames a component when its request and response forms differ. |
| C. `@asteasolutions/zod-to-openapi` 9 | The most used. | Has its own schema converter, which has lagged Zod releases before; patches Zod's prototype. |
| D. `@fastify/swagger` with the provider's transform | One path from routes to document. | The document would come from a booted Fastify app, so generating it needs the server, and its key order belongs to a plugin: an upgrade could change `openapi.json` with no contract change. |

**Typed client**

| Option | For | Against |
| --- | --- | --- |
| A. Our generator: `openapi.json` to one TypeScript file with no imports (chosen) | Runs on TypeScript 7. No runtime dependency, no Zod, so web, e2e and (types only) the widget can use it. | We own a JSON Schema to TypeScript converter (about 100 lines). It stops the build on any keyword it cannot express; it never writes `unknown` silently. |
| B. `openapi-typescript` 7 with `openapi-fetch` | The standard choice. | Needs the TypeScript 5 compiler API (`ts.factory`), which TypeScript 7 does not ship (checked 9 Dec 2026: `typescript@7.0.2` exports no `factory`). It would bring back the second compiler ADR 0001 removed. |
| C. `@hey-api/openapi-ts` 0.99 | Generates a full SDK. | Same TypeScript 5 or 6 requirement; pre-1.0. |

## Decision

### 1. Tools and where they sit

- Type provider: `fastify-type-provider-zod` 7. Generator: `z.toJSONSchema` plus
  `src/generate/build-openapi-document.ts`. Client: `src/generate/build-client.ts`.
- `pnpm --filter @helpdesk/api-spec generate` builds the document, runs the spec lint, and only
  if it is clean writes `openapi.json` and `src/client/api-client.ts`, formatted with the repo's
  Prettier config. Running it twice changes nothing. Both files are committed. With
  `--out <dir>` it writes only into that directory; on a lint problem it writes nothing and
  exits 1 (section 15 rule 20).
- `registerContract(app, handlers)` from `@helpdesk/api-spec/fastify` is the only way a contract
  route is created. `handlers` is keyed by `operationId`; method, path and schemas come from the
  contract. It installs the Zod validator and serializer and, unless told not to, the RFC 9457
  error handler. apps/api never writes a path or a schema by hand.
- Responses pass through the response schema: a field that is not in the contract is removed, and
  a body that does not fit is a 500. A handler cannot leak a column by returning a whole row.
  Error bodies are filtered the same way (section 15 rule 19).
- Each route carries its operation at `request.routeOptions.config.contractOperation`. The hooks
  in apps/api (session, capability, CSRF, rate limit, `Idempotency-Key`, `If-Match`) read it there.

### 2. How an operation is declared

One `defineOperation({...})` per HTTP operation, in `src/schemas/<resource>.schema.ts`, added to
the list in `src/schemas/operations.ts`. An operation not on that list does not exist.

| Field | Rule |
| --- | --- |
| `operationId` | camelCase `<verb><Noun>`, unique. It is the handler key and the client method. |
| `method`, `path` | Path relative to the base, `{snake_case}` placeholders, snake_case segments. |
| `base` | `api` (default, `/api/v1` on the workspace host), `root` (health checks), `apex` (workspace signup, before a workspace exists). |
| `access` | Exactly one of `{ kind: 'session', capability, audience? }`, `{ kind: 'visitor_token', capability }` or `{ kind: 'public', session? }` (section 5). `capability` is one name from the PRD section 17 matrix (`src/schemas/capabilities.ts`); a name that is not in the matrix does not compile. It is written to the document as `x-capability`. It is the capability needed to call the operation at all; a finer check that depends on the body or the record (an internal note, an agent's scope) is made by the use case and named in `description`. `audience` is `staff` (the default) or `all`, written as `x-audience`. |
| `params`, `query`, `headers`, `body` | Zod schemas. Every object in a request body is `z.strictObject`: an unknown key is a 400 naming it. The generator refuses a request schema that accepts unknown keys. |
| `responses` | Success statuses (200, 201, 202, 204) with a named schema. `etag: true` declares the `ETag` header. `mediaType: 'text/event-stream'` makes the 200 answer a stream (section 12). |
| `errors`, `problemSchemas` | Error statuses beyond the standard set (401, 403, 404, 409, 410, 412, 413, 415, 422, 428, 503). The generator always adds 400, 429 and `default`; 401 and 403 unless the operation is public; 404 when the path has a parameter; 409 and 422 on unsafe operations that honour `Idempotency-Key` (not public, not Better Auth, not a stream). |
| `servedBy` | `'better-auth'` for section 6; written as `x-served-by`. |

Every request body and response body is registered with `named('<PascalCase>', schema)` and
becomes `#/components/schemas/<Name>`. A schema used in both a request and a response must read
the same in both; if defaults or strictness make them differ, the generator stops and asks for a
separate request schema.

### 3. Conventions (PRD section 15), all from `src/schemas/conventions.ts`

- **Names and values.** snake_case JSON, UUID `id`, UTC ISO 8601 timestamps with `Z`. Enum values
  are snake_case (`on_hold`). A ticket path accepts the UUID or the number (ADR 0003).
- **Pagination.** `listQuery(...)` gives `page[size]` (1 to 100, default 50) and `page[after]`.
  `listResponse('<plural>', Item, sideloads)` gives `{ <plural>: [...], meta: { has_more,
  after_cursor }, links: { next } }`. Cursors are opaque. Every GET whose 200 body holds an
  array at the top level is a list and must paginate; there is no offset pagination.
- **Side-loading.** `include=users,groups,organizations` (only the names the operation allows)
  adds each as a top-level array, each record once. A side-load is a summary (`id`, `name`, and
  `role` for users), never contact details, so `include=users` cannot hand a customer another
  person's email address. The full record comes from its own resource.
- **`Idempotency-Key`.** Every POST, PUT, PATCH and DELETE declares `headers: unsafeHeaders`. The
  header is optional. Same key and same body within 24 hours returns the first result; same key
  with a different body is 422 `idempotency_key_reused`; same key while the first is running is
  409 `idempotency_key_in_use`. Responses of operations on the public list or served by Better
  Auth are **never stored or replayed** (they can carry a session cookie); the header is accepted
  there and ignored.
- **`If-Match` and 412.** `GET` and every write of a ticket return a strong `ETag`.
  `PATCH /tickets/{id}` declares `headers: ifMatchHeaders`: the header is required. Missing is
  428 `precondition_required`; `*` or a weak tag is 400; stale is 412 `precondition_failed` with
  the problem plus the current `ticket` (`StaleTicketProblem`). The tag is opaque to clients.
  Recommended source for TKT-01: the ticket's highest `ticket_event.seq` (ADR 0006), which
  changes exactly when the ticket's history does and has no clock precision. Cheap to change.
  Other resources are last-write-wins in the MVP.
- **Rate limit headers** (`RateLimit-*`) are described once, in the document's `info`, not per
  operation; 429 with `Retry-After` is on every operation.

### 4. Problem schema (`src/problems/problem.ts`)

Every error is `application/problem+json`:
`{ type, title, status, detail, instance, errors: [{ field, code, message }] }`.

- `type` is `urn:helpdesk:problem:<code>`, from the fixed list `PROBLEM_TYPES`. Clients branch on
  `type`, never on text. A URN, not a URL, because the product domain is not chosen before G4.
- `errors` is always present. `field` is the snake_case path (`comment.body_md`, `tags[2]`,
  `page[size]`, `if-match`); it is `""` when the body as a whole is at fault.
- `detail` and `message` never repeat request values; a 500 says nothing about its cause.
- Use cases throw `ProblemError(code, detail, { errors, extensions })`. `problemErrorHandler` is
  the only code that renders a problem.

### 5. Security and the named public list

> **Amended by ARCH-05 (see the amendment at the top of this file):** visitor operations (`visitor_token`) live under `/widget/conversations/**`, and the generator refuses a `visitor_token` operation on any other path (B1.3, B1.4). The bootstrap, `POST /widget/sessions`, is `public` and stays where it is. Read `/chat/sessions` in this section as `/widget/conversations`; the upload example is `POST /widget/conversations/{id}/uploads`.

- Security schemes: `session` (HTTP-only cookie), `csrf` (`X-CSRF-Token`, required with the
  session on every unsafe method; **amended, ARCH-08 E8, 15 Dec 2026:** the token recipe and
  the refusal) and `visitor_token` (the widget's bearer JWT).
- **One credential per operation.** An operation is `session`, `visitor_token` or `public`, never
  two. The auth hook reads `access.kind` and checks one thing; it never chooses between a cookie
  and a bearer token. Where the widget needs what a session operation does, it gets its own
  operation under the chat (`POST /chat/sessions/{id}/uploads`), not a second way into the
  session one. Failure prevented: a request that passes with the weaker of two credentials.
- **Staff by default.** A `session` operation is for agents, admins and owners unless it says
  `audience: 'all'`. Customers hold capabilities with the same names as agents (`ticket.read`
  "Own", `user.read` "Self"), so the capability alone would let a customer call `/search`,
  `/views` or `/groups`. The auth hook answers 403 to an end user on a `staff` operation before
  it looks at the capability. `all` is allowed only with a capability the matrix gives end users
  (`END_USER_CAPABILITIES`); the generator refuses any other. Nine operations are `all`:
  who am I, sign out, `GET` and `PATCH /users/me`, identities and sessions. A customer operation
  has its own strict body; a staff operation is never opened to `all` (section 15 rule 18).
  Tickets, comments and uploads stay `staff` until question 11 is answered.
- **Visitor operations live under `/chat/sessions`** (the generator refuses any other path). The
  JWT is bound to one workspace and one chat; every visitor operation except start names the
  chat in its path, and a JWT for another chat is a 404.
- **A public operation never reads the session cookie**, unless it says `session: 'optional'`
  (help centre reads, search, feedback, web form suggestions). **One exception** (ADR 0005 K8
  rule 2; added 17 Dec 2026, ARCH-09, code and security reviews of PR #326): the operations
  that create a session (`signIn`, the two second-step operations, `startSignUpSession` and
  `acceptInvitation`; corrected 17 Dec 2026, D77: `verifyEmail` was one of the five, and is
  now a session operation) read it for one purpose, to end the session it names. It gives them no
  principal, changes no answer and needs no CSRF token; the origin rule (E2) protects them.
  They are not marked `session: 'optional'`: the hold and the gate would then hide the very
  session that must end. On an optional-session operation a valid session widens what
  is returned (**amended, ARCH-06 E4.3:** unless the person is held for email verification or
  gated for two-factor; that session counts as no session); an expired or unknown cookie counts as no session, never a 401; and on an unsafe
  method a session cookie needs the CSRF header like anywhere else. The document writes this as
  `security: [{}, { session: [] }]`.
- An operation needs a session unless its `access` says otherwise **and** it is on the named
  public list, `src/public-operations/public-operations.ts` (`publicOperations`, exported as
  `@helpdesk/api-spec/public-operations`). The list is written by hand and is not derived from
  the operations: making something public takes two edits in two files, and the second is under
  security review. Each entry names its protection: `rate_limit`, `rate_limit_and_spam_check`,
  `invite_token`, `visitor_token`, `widget_key_and_rate_limit`, `provider_signature` or
  `returns_no_data`. The list has 26 entries (**amended, ARCH-06 E5:** three more join with their stories; corrected 17 Dec 2026, D70, from the four that D63 made it; the list file is the count). **Amended, ARCH-06:** an entry may also carry `allowed_before_activation`; an entry without it is refused for a workspace whose owner has not verified (ADR 0005 K12, "Nothing public before activation").
- The spec lint fails any operation that can be called without a session and is not on the list
  (an operation needs a session only when every alternative in its `security` asks for one), and
  any entry with no known protection. The generator fails a list entry with no operation.
- IAM-05 (#23) tests against this list: every operation not on it answers 401 without a session.
  It also tests `x-audience`: every `staff` operation answers 403 to an end user's session.

### 6. Better Auth routes (ADR 0005)

> **Superseded in part by ARCH-06 (see the second amendment at the top of this file):** the sentence "`apps/api/src/auth/` implements each handler by calling Better Auth's server API (`auth.api.*`) inside the tenant transaction" is replaced by E1: route, handler, use case, port. The rest of this section stands.

Sign-in, the TOTP step, signup, password reset, invitation acceptance, workspace creation,
"who am I" and sign-out are ordinary contract operations in `src/schemas/auth.schema.ts`, marked
`servedBy: 'better-auth'`. They follow every convention (snake_case, problems, rate limits).
`apps/api/src/auth/` implements each handler by calling Better Auth's server API (`auth.api.*`)
inside the tenant transaction and passing its cookies through. **Better Auth's own HTTP handler
(`/api/auth/*`) is never mounted**: it would expose every endpoint Better Auth ships, in its own
camelCase format, outside the contract and outside the public list. Not proven by the ADR 0005
spike; if one flow cannot be wrapped, that one route is added to the contract by name, never the
catch-all.

### 7. The generated client

`@helpdesk/api-spec/client`: one file, no imports. It exports a type per component, `OperationId`,
`OperationInputs`, `OperationOutputs`, and `createApiClient({ baseUrl, fetch, csrfToken })` with one
method per `operationId`. Errors are thrown as `ApiProblemError` carrying the problem. `apps/web`
and `e2e` use the client; `apps/widget` imports its types only.

### 8. The spec lint (`lintSpec` from `@helpdesk/api-spec/rules`)

Reads plain OpenAPI, so it checks what clients see. Rules: an `operationId`; problem responses
(a 4xx and `default`, all `application/problem+json` with the shared schema); cursor pagination
on lists; `Idempotency-Key` on unsafe methods; `If-Match` and 412 on `PATCH /tickets/{id}`;
snake_case properties and parameters (event schemas included); a `text/event-stream` response
names its events in `x-event-schema`; the public list. Each problem names `<METHOD> <path>` and
the `operationId`.

**Folder name.** The story puts the spec lint in `src/rules`. `repo-structure.md` had that folder
for the rule-builder's condition and action JSON. The lint keeps `src/rules`; the condition and
action schemas are wire schemas and go in `src/schemas/` (`rule-conditions.schema.ts`,
`rule-actions.schema.ts`) when RUL-01 writes them. `repo-structure.md` is updated in this PR.

### 9. How to add a resource (backend-dev's brief)

Copy `tickets.schema.ts` (full resource), `comments.schema.ts` (nested resource) or
`ticket-events.schema.ts` (read-only list). Do not edit the exemplars, `conventions.ts`,
`operation.ts`, `registry.ts`, or anything in `src/generate`, `src/rules`, `src/fastify`,
`src/events`.

1. Create `src/schemas/<resource>.schema.ts` (plural, kebab-case, for example
   `organizations.schema.ts`). Start with the header comment: resource, PRD section 15, story.
2. Write the record with `named('<Singular>', z.object({...}))`. Use `Uuid` and `Timestamp` from
   `conventions.ts`. Fields are snake_case and match the column names in `packages/db`.
3. Write each request body with `named('<Verb><Noun>Request', z.strictObject({...}))`. Every
   nested object is `z.strictObject` too. Give every string a `max`, every array a `max`.
4. Write each response with `named(...)`: one record as `{ <singular>: Record }`; a list as
   `listResponse('<plural>', Record, { users: SideloadedUser })`.
5. Declare each operation from the PRD section 15 table with `defineOperation` and export
   `<resource>Operations = [...] as const`. Add `...<resource>Operations` to
   `src/schemas/operations.ts`.
6. For each operation set: `access` with the capability from PRD section 17 (if no row fits,
   stop and ask; do not invent one); `query: listQuery(...)` on lists; `headers: unsafeHeaders`
   on POST, PUT, PATCH, DELETE; `errors` for 409, 422 or others the story names. Leave
   `audience` out (staff only) unless the story says a customer calls the operation; then set
   `audience: 'all'` and say in `description` exactly what a customer may reach. One operation
   names one capability, and its body holds only fields that capability may change. If some
   fields need a stronger capability, or a customer may send only some of them, write a second
   operation with its own strict body (section 15 rule 18). Never add `audience: 'all'` to an
   operation staff also use to change more.
7. A public operation: set `access: { kind: 'public' }` and add its entry to the public list
   **only** if the story's Definitions name it. Otherwise stop and ask. Add
   `session: 'optional'` only when the story says a signed-in caller sees more.
8. Run `pnpm --filter @helpdesk/api-spec generate` and commit `openapi.json` and
   `src/client/api-client.ts` with the schema change. If it prints `spec lint:` lines or throws,
   fix the schema it names; never edit the generated files or the lint.
9. Run `pnpm --filter @helpdesk/api-spec test` and `typecheck`.
10. Two resources reuse lists from `src/events/event-payloads.ts` (import them, never retype
    them): a webhook's `events` items are `WebhookEventType`; an audit event's `area` is
    `z.enum(AUDIT_AREAS)` and its `action` filter is one of the keys of `auditActions`.

### 10. Event catalogue and webhook envelope (PRD section 15, INT-01)

> **Amended by ARCH-05 (see the amendment at the top of this file):** the `chat.*` rows are replaced by `conversation.*` events (B2), and the envelope's headers and signature follow Standard Webhooks (B3). `X-Helpdesk-Signature` and `X-Helpdesk-Event-Id` are not built.

The events live in `src/events/event-payloads.ts` (`@helpdesk/api-spec/events`):
`OUTBOX_EVENT_TYPES` (the 20 names), `outboxEventSchemas` (one closed payload schema each) and
`webhookEnvelopeSchema(type)`. A use case calls `enqueueOutboxEvent(tx, { type, payload })`
(ADR 0006) once for **each** row below that applies to the step, so one PATCH that solves and
reassigns a ticket raises `ticket.updated`, `ticket.status_changed`, `ticket.solved` and
`ticket.assigned`. The relay dead-letters a type or payload that is not in this file.

| Event | Raised when | Payload keys | Webhook |
| --- | --- | --- | --- |
| `ticket.created` | a ticket is created (history step 1) | `ticket_id`, `ticket_event_seq` | yes |
| `ticket.updated` | a later step changed at least one field | those two, `changes` (the step's history payload; text fields appear without values) | yes |
| `ticket.comment_added` | a step added a comment | those two, `comment_id`, `public` | yes |
| `ticket.status_changed` | the status changed | those two, `from`, `to` | yes |
| `ticket.assigned` | the assignee or the group changed, including to nobody | those two, `assignee_id`, `group_id`, `previous_assignee_id`, `previous_group_id` | yes |
| `ticket.solved` | the status became `solved` | those two | yes |
| `ticket.reopened` | the status went from `solved` back to `open` | those two | yes |
| `sla.warning` | a clock reached 75% of its target (SLA-01) | `ticket_id`, `timer_id`, `metric`, `due_at` | yes |
| `sla.breached` | a clock passed its target | those four, `breached_at` | yes |
| `chat.started` | a visitor started a chat | `chat_session_id`, `ticket_id` | yes |
| `chat.agent_joined` | an agent accepted or was transferred the chat | those two, `agent_id` | yes |
| `chat.message_created` | a chat message was saved | those two, `comment_id`, `chat_seq` | **never** |
| `chat.ended` | the chat closed | those two, `state` (`ended` or `visitor_left`) | yes |
| `user.created` | a user row was created | `user_id`, `role` | yes |
| `user.updated` | a profile field changed (not presence) | `user_id`, `changed_fields` (names only) | yes |
| `user.erased` | the erasure job finished (PRV-02a) | `user_id` | yes |
| `organization.created` | an organisation was created | `organization_id` | yes |
| `organization.updated` | an organisation or its domains changed | `organization_id`, `changed_fields` (names only) | yes |
| `kb.article_published` | a revision was published | `article_id`, `revision_id` | yes |
| `webhook.disabled` | 50 deliveries in a row failed (INT-01b) | `webhook_id`, `reason`, `failure_count` | yes |

- **Webhooks receive every event except `chat.message_created`** (too chatty; a V1 option; **amended, ARCH-06 E6:** and except every `auth.*` type).
  `WebhookEventType` is that list: `webhook.events` and the `/webhooks` request schemas must use
  it, so subscribing to `chat.message_created` is a 400. The delivery job also skips it.
- **Envelope.** A delivery is a JSON POST of `{ id, type, created_at, tenant_id, data }`: `id` is
  the `outbox_event.id` (also sent as `X-Helpdesk-Event-Id`, the same on redelivery), `type` is the
  event name, `created_at` is `outbox_event.created_at`, `data` is the stored payload, unchanged.
  Signature: `X-Helpdesk-Signature: t=<unix>,v1=<hex HMAC-SHA256 of "t.body">`, 5-minute replay
  window. Receivers must ignore keys they do not know: new keys are additive changes.
- `data` is thin, so a receiver learns that ticket X was solved, not its subject. The MVP has no
  API keys (V1), so a receiver cannot yet fetch the rest. Whether INT-01b adds the current record
  next to `data` is G0 question 13; either answer leaves `data` and the stored payloads as they are.

### 11. What is stored about an event (`src/events/`, ADR 0006 and 0007)

- **Closed payloads.** `eventPayloadSchemas` holds the `ticket_event.payload` schema and the 20
  outbox schemas. Every object is `z.strictObject`; every string is an enum, a literal, a UUID or a
  timestamp. No name, address, subject, tag or message can be written, because no key accepts one.
- **`ticket_event.payload`** is `{ changes: [...] }`, one entry per changed field, told apart by
  `field`. Fields whose values are IDs, enum values or timestamps carry `from` and `to` (`status`,
  `priority`, `type`, `due_at`, `requester_id`, `assignee_id`, `group_id`, `organization_id`,
  `cc` as user IDs). Text fields carry no value: `{ field: 'subject' }`, `{ field: 'tags' }`,
  `{ field: 'custom_field', field_id }`.
- **`ticket_event.free_text`** (`freeTextSchema`) holds those values:
  `{ subject: { from, to }, tags: { from, to }, custom_fields: { <field_id>: { from, to } } }`.
  **Every custom field value goes here, whatever the field's type**: a workspace decides what a
  field means, so an integer can be a customer number. Erasure sets the column to NULL (ADR 0006).
- **`GET /tickets/{id}/events`** builds each `TicketChange` from both: `field` is the payload's
  `field` (`custom_field:<field_id>` for a custom field); `from` and `to` come from the payload,
  or from `free_text` for a text field, and are null once `redacted_at` is set.
- **`TICKET_FIELD_HISTORY`** classifies every field of the `Ticket` record as `payload`,
  `free_text` or `not_recorded`. A field added to `Ticket` and not classified is a type error.
- **`auditActions`** is the ADR 0007 list: each action as `thing.verb` with its `area` and the keys
  `recordAuditEvent` keeps in `before`, `after` and `details`. Any other key is dropped; an action
  not on the list cannot be recorded. A webhook address is `url_origin` only. The list lives here,
  next to the other stored-event shapes, not in `packages/domain` as ADR 0007 first said.
- **To add** a history field, an event or an audit action: edit `event-payloads.ts` in a PR with
  the `security` label, following the header comment of that file. When unsure whether a value is
  text, it is `free_text`: text can move into the payload later; a payload row can never be cleaned.

### 12. Streams: Server-Sent Events (AI-02b)

One operation streams today, `POST /tickets/{id}/ai/draft`. Options: (a) `text/event-stream`
described in the contract (chosen); (b) leave the stream out of the contract and document it in
prose (then nothing checks the events and the client has no types); (c) send the draft over
Socket.IO (the PRD says SSE, and a draft belongs to one request, not to a room).

- **Declared** with `responses: { 200: { schema: <named event union>, mediaType:
  'text/event-stream' } }`. The union is a `z.discriminatedUnion('type', [...])`. A stream is the
  only success response of its operation.
- **In the document** the 200 content is `text/event-stream` with `schema: { type: 'string' }`
  and `x-event-schema: { $ref }` naming the union. OpenAPI 3.1 cannot describe the items of a
  stream (3.2 can); the extension keeps the document valid 3.1 and the events in components.
- **On the wire** each event is `event: <type>`, one `data:` line holding the event as one JSON
  object (it repeats `type`), and a blank line. UTF-8, `\n` line ends. A line starting with `:`
  is a keep-alive comment (every 15 seconds). The server closes the connection after the last
  event. No `id:` and no `Last-Event-ID`: a draft is not resumable; the client asks again.
- **The draft's events** (`AiDraftEvent`, `src/schemas/ai.schema.ts`), always in this order: one
  `started { draft_id, sources[] }` (sent before the model writes; sources are the articles
  used, at most 5); any number of `delta { text }` (append); then one `done { draft_id }` or one
  `error { problem }`. Placeholders are restored before sending (AI-01b) and never split across
  two events.
- **Errors.** Before the first byte: an ordinary problem answer (403 AI off, 404, 429
  `ai_limit_reached`, 503). After it: the `error` event, carrying the same `Problem` object; the
  status stays 200. The client drops the partial text: the composer stays as it was.
- **`Idempotency-Key`** is accepted (the lint rule holds) and ignored: a stream is never stored
  or replayed, and the generator adds no 409 or 422 for it.
- **Server.** `registerContract` registers no response serializer for a stream. The handler
  sends `SERVER_SENT_EVENT_HEADERS`, writes each event with `formatServerSentEvent(AiDraftEvent,
  event)` from `@helpdesk/api-spec/fastify/event-stream` (it parses the event with the contract
  schema, so a field outside the contract never leaves) and returns `reply`.
- **Client.** The method resolves to `ApiResult<ApiEventStream<AiDraftEvent>>`; `data` is an
  async iterator (`for await`). A problem before the stream is thrown as `ApiProblemError`. The
  caller's `fetch` must return a response with a readable `body`.
- **Tracking (AI-02b "Human sends").** The agent sends the edited text as a normal comment with
  `comment.ai_draft_id`; the server sets `ai_assisted` and measures the edit distance. Where the
  draft text and the distance are stored is AI-02b's schema work (no column exists today).

### 13. The web form (WEB-01, WEB-02)

PRD section 15 has no path for the form; the story's public list names "web form submit and its
suggested answers".

- **`POST /web_form/submissions`** (`submitWebForm`), public, protection
  `rate_limit_and_spam_check`: 10 per IP address per minute, then the Cloudflare Turnstile token
  (`bot_check_token`, verified by the server; a failed check is a 422 naming it). It never reads
  the session cookie.
- **Files are declared, not uploaded, in the request** (`attachments: [{ filename, content_type,
  size }]`). The answer carries one presigned upload slot per file (ADR 0004). So there is no
  upload operation that works without a session, and a wrong type or size is refused before
  anything is created. A file that never arrives or fails the scan is dropped.
- **The answer is 202 and the same for everyone**: upload slots only, no ticket number. In
  access mode Restricted an unknown sender's request is held, not created (TEN-05); an answer
  that differed would tell a stranger whether an address is a known customer. The reference
  reaches the person by email. Access mode Closed is a 403 for every anonymous caller.
- **`POST /web_form/suggestions`** (`suggestWebFormArticles`), public with an optional session,
  protection `rate_limit` only: a Turnstile token works once, so it cannot be sent on every
  pause in typing. It is a POST although it reads: what a customer types about a problem must
  not be in a URL. At most 3 results, the `HelpCenterSearchResult` shape.
- A signed-in customer's form posts to the signed-in ticket operation (question 11), not here.
- Not in the contract: the form's definition for anonymous visitors (question 18) and how an
  opened suggestion is recorded for deflection (WEB-02, its own story).

### 14. Widget bootstrap and visitor credentials (CHT-01, CHT-03)

> **Amended by ARCH-05 (see the amendment at the top of this file):** `chat_session` is `conversation`, `/chat/sessions/**` is `/widget/conversations/**`, and "who the chat belongs to" is ADR 0016 (no unverified requester, no merge).

- **`POST /widget/sessions`** (`bootstrapWidget`), public, protection
  `widget_key_and_rate_limit`. Body: `widget_key` (the public key in the install snippet),
  `page_origin` (the embedding page, read by the widget iframe) and, to resume, the stored
  `visitor_token`. Called by the iframe, never by the loader on the host page, so the token is
  out of reach of the host page's scripts.
- **Checks, in order:** rate limits per IP address and per workspace; the key is the current key
  of the workspace on this host and chat is on; `page_origin` is on the allowed-domain list.
  A failed key or domain check is a 403 that does not say which. None of the three is a secret:
  a script can send any origin. The rate limit is what stops a script; the domain list stops
  other websites embedding the widget, and is enforced in the browser by serving the iframe with
  `Content-Security-Policy: frame-ancestors <allowed domains>` (CHT-01, SEC-02).
- **The widget secret is never sent by a browser.** It is for IAM-08 (the tenant's server signs
  a visitor's identity). It plays no part in bootstrap. See question 19: the schema has one
  column for what must be two values.
- **A bad token is not an error.** A `visitor_token` that is missing, expired, altered or from
  another workspace gets 200 with fresh credentials and `chat_session: null`: a new chat starts
  and no old transcript is shown (CHT-03). A valid one is rotated: the answer carries a new
  token and the old one is refused from then on. `chat_session` is the chat the token was bound
  to, in any state; the widget resumes only `queued` or `active`.
- **Credentials** (`VisitorCredentials`): `visitor_token` (kept in localStorage only, sent only
  to this operation) and `visitor_jwt` (the bearer for `/chat/sessions/**` and the socket
  handshake), each with its `*_expires_at`. The widget obeys the two times and replaces both
  values with every answer that carries credentials (bootstrap and start chat).
- **The lifetime conflict (question 16)** is a server setting under this shape, not a contract
  change. PRD section 15: JWT 15 minutes, refreshed with the visitor token. CHT-03: one JWT, 24
  hours, rotated on resume; then the server returns that JWT in both fields with equal times.
- **`POST /chat/sessions`** needs the bootstrap JWT (so the key, domain and rate checks have
  passed), creates the chat and returns credentials bound to it. Five chats a minute per IP.
- **Who the chat belongs to (security review M1 and S2; Mohsin, G0, 10 Dec 2026, option B).**
  A chat is linked to an existing customer only on a verified identity: a portal session, or
  the signed identity of IAM-08. An email typed in the pre-chat form is a claim, never proof:
  it never links the chat to an existing customer, never shows that customer's history to the
  agent as the visitor's own, and never sends that customer's data to the visitor. The
  requester is a new, unverified person. Status, body and the checks that run are the same
  whether or not the typed email belongs to a customer. An agent may merge the unverified
  person into the existing customer after confirming who they are.
  - Options: (A) match by the typed email: anyone who knows a customer's address takes over
    that customer's chat history (account takeover by email match); (B) link only on a verified
    identity (chosen); (C) match by email but hide history until verified: still tells a
    stranger the address is a customer, and one forgotten check is option A.
  - Forecast: prevents disclosure of one customer's data to a stranger. Cheap to change now
    (no caller); a one-way door in practice once chats hold real people (G4), because wrongly
    merged histories cannot be told apart afterwards. Revisit if agents merge so often that it
    slows first reply: then add email verification inside the chat, never matching.
  - Not decided here: the PRD wording of CHT-02 (#54, a PRD PR), and how an unverified
    requester is stored (ARCH-02b, #114). `user` has `UNIQUE (tenant_id, email)` and
    `ticket.requester_id` is NOT NULL, so the typed email cannot simply go into `user.email`
    of a second row. Until ARCH-02b lands, no story writes the chat-start use case.
- **Cost rule for CHT-01:** bootstrap runs on every page view of a customer's website. Without
  a chat it writes nothing to the database; the pre-chat token is stateless.
- **For ARCH-02b (#114):** the socket handshake takes `visitor_jwt`; on expiry the widget calls
  bootstrap and reconnects; connection state recovery must re-check that the JWT's chat is
  still the room's chat. Two tabs share one localStorage: the widget must serialise bootstrap
  across tabs (Web Locks or a storage mutex) and read the token just before sending, or one tab
  rotates the other out of its chat.

### 15. Conventions settled by the full resource set

backend-dev wrote 111 operations where the PRD was silent on detail. These rules are what the
review kept or changed; every later story follows them.

1. **Paths.** Plural snake_case nouns with Zendesk's names. The whole help centre is under
   `/help_center/` (one prefix for its public rate limit and optional session).
2. **Path parameters.** `{id}` is the resource the path starts with; a second one is
   `{<noun>_id}` (`{macro_id}`, `{delivery_id}`, `{revision_id}`, `{attachment_id}`). Never a
   short form (`{d}`, `{rev}`). A record with no ID of its own is addressed by its key:
   `DELETE /group_memberships/{group_id}/{user_id}`.
3. **Singletons** (`/tenant`, `/sla_policy`, `/schedule`) have no ID. `PUT` replaces the whole
   record; `PATCH` changes part of it.
4. **Reorder.** Rules that run in order (triggers, automations): `PUT /<resource>/reorder` with
   every ID once, answering 204; no `position` in PATCH. Lists each person sees differently
   (views, macros) and trees (categories, sections): `position` in PATCH.
5. **Statuses.** 200 with the record after a change; 201 after a create; 204 when there is
   nothing to return (delete, reorder, feedback, sign-out). 202 when a job carries on: with the
   job record when the caller comes back for a result (`/exports`, the person export), with no
   body when the result shows up elsewhere (a webhook test or redelivery in the delivery list,
   a recovered email as a ticket, an erasure as `erased_at`). A replayed chat message
   (`client_msg_id` seen before) is 200, a new one 201.
6. **DELETE** never has a body; an argument is a query parameter (`target_group_id`). A DELETE
   that archives or deactivates says so in its summary.
7. **Secrets are returned once.** The create response has its own schema holding the secret
   (`CreateWebhookResponse.signing_secret`); the record never does; lists return names only
   (`header_names`). There is no read. Rotation is delete and create until a story adds it.
8. **Derived fields** are read-only and change through what they derive from: article `status`
   (through `archived` and `publish`), translation `status`, `User.active`, SLA timer `state`.
9. **Rule JSON is checked for shape only.** `ConditionSet { all, any? }` and `Action` fix the
   wire shape. Which fields, operators and actions exist, and whether a rule is complete ("Add
   at least one condition"), is the rule engine's answer: a 422 naming the field (RUL-01,
   RUL-03). Macros have actions and no conditions.
10. **Finer permissions** that depend on the body or the record are checked by the use case and
    named in `description` (a shared view or macro, `publish: true`, an audit export,
    `retention_months`, an internal note). Not for a field that gives power: rule 18.
11. **Limits.** A limit written in the schema is a 400 naming the field; the screen owns the
    sentence. A rule that needs data is a 422 with its own `code`. A declared file size or type
    is such a rule (`file_too_large`, `file_type_not_allowed`): 413 and 415 keep their HTTP
    meaning, the JSON body itself.
12. **Nothing personal in a URL.** Text a customer types and IP addresses go in a body or are
    named by ID (`POST /web_form/suggestions`, `same_ip_as=<audit event id>`). The PRD's two
    `?query=` searches are the exception.
13. **Hidden content.** 404 when the caller may never see it; 401 on a public read when signing
    in would show it (KB-01); 410 for an archived article (KB-02).
14. **Capabilities.** Reading admin configuration needs the capability that changes it when the
    matrix has no read-only row (`rules.manage`, `tenant.settings`, `integrations.manage`).
    Lists agents need in pickers use the agent's capability (`user.read` for groups,
    `ticket.read` for ticket fields and views, `macro.use`). All of them are staff only.
15. **Names.** Fields follow column names, except a reserved word (`from` is `from_address`).
    Boolean query parameters are the strings `true` and `false`. Value lists (`ticket_scope`,
    presence, field types, visibility, access mode, reasons) are the wire values; a story may
    move a list to `packages/domain` but not rename a value.
16. **AI results are not stored**, so they answer 200. The monthly limit is 429 with type
    `ai_limit_reached`, not `rate_limited`, so the app can tell them apart.
17. **Inbound webhooks** take an opaque body, are verified on the raw bytes before parsing, and
    answer 202. An unknown provider is a 404.
18. **A field that gives power has its own operation (security review H1).** A role, a scope, a
    capacity or membership of an organisation is never guarded by a use-case `if` inside an
    operation a weaker caller may also call. It goes in an operation with its own capability
    and a strict body, so a request naming the field is a 400 (`unrecognized_key`) before any
    handler runs. Rule 10 still covers checks on the _record_ (whose ticket, a shared view),
    never on which _fields_ a caller may send. Editing a user is three operations:

    | Operation                                                | Audience | Capability             | Body (strict, all optional, at least one)               |
    | -------------------------------------------------------- | -------- | ---------------------- | ------------------------------------------------------- |
    | `PATCH /users/me` `updateCurrentUser`                    | `all`    | `user.update_self`     | `name`, `locale`, `timezone`                            |
    | `PATCH /users/{id}` `updateUser`                         | staff    | `user.create_end_user` | `name`, `locale`, `timezone`, `organization_id`, `tags` |
    | `PATCH /users/{id}/agent_settings` `updateAgentSettings` | staff    | `user.manage_agents`   | `role` (`agent` or `admin`), `ticket_scope`, `chat_capacity` |

    - `user.update_self` is new. The matrix row "`user.create_end_user` / edit end user" gave
      customers "Self (profile only)" under a staff name. Customers no longer hold
      `user.create_end_user`; every signed-in person holds `user.update_self`.
    - Options for `PATCH /users/{id}`: (a) keep one body and name `user.manage_agents`: agents
      could no longer edit a customer, which the matrix allows; (b) keep one body under
      `user.create_end_user` and check `role` in the use case: H1 again, one level up (an agent
      sends `role: "admin"`); (c) split (chosen, and what the review asked for).
    - **`role` accepts `agent` and `admin` only (security review S1).** The schema is
      `z.enum(['agent', 'admin'])`, not `UserRole`, so `owner` and `end_user` are a 400 before
      any handler runs. The same rule one level up: which _values_ give power is the
      contract's answer, like which fields. Section 17 gives admins `user.manage_agents`
      "except owner".
      - `owner` is set only by the ownership-transfer flow (`tenant.transfer_ownership`, owner
        only). That flow has no story yet (PRD open question "Owner transfer and workspace
        delete"; question 27). Until it exists nothing in the API sets `role = owner` except
        workspace creation (TEN-01).
      - `end_user` is never set here. An agent leaves by deactivation (IAM-07); a customer
        becomes an agent only by invitation (IAM-07), which enrols the second factor.
    - Record checks left to the use case (rule 10), each tested by IAM-06 and IAM-07:
      - `updateUser` on a target who is an agent, admin or owner also needs
        `user.manage_agents` (403);
      - `updateAgentSettings`: the target must already be staff (agent, admin or owner). A
        customer's ID is a 404, the same answer as an unknown ID;
      - `updateAgentSettings`: nobody changes their own `role` or `ticket_scope` (403), whatever
        their role. `chat_capacity` is not covered by this check;
      - `updateAgentSettings` never changes the owner's role (403);
      - another workspace's ID is a 404.
    - Forecast: prevents a customer or an agent raising their own role when one `if` is
      forgotten. Cheap to change now (no caller exists); expensive once the portal (WEB-04) and
      the admin screens (IAM-06, IAM-07) call it. Revisit if a third story needs per-field
      rights on one record: then mark fields with a capability in the schema instead.
    - PRD: section 15 needs the two new paths and section 17 the `user.update_self` row
      (question 26).
    - Fitness check for S1: `src/schemas/user-field-hardening.test.ts` (`owner` and `end_user`
      are a 400 and the handler does not run; the generated enum is exactly `agent`, `admin`).

19. **Error bodies are filtered like success bodies (security review M3).** The error handler
    sends only the output of a schema parse, never the object the error carried: (a) the
    operation declares `problemSchemas[status]` (412 is `StaleTicketProblem`): the body is
    parsed with it and the parsed data is sent; (b) that parse fails: the generic 500 is sent
    and the log names the field paths, never values; (c) no schema is declared: only `type`,
    `title`, `status`, `detail`, `instance` and `errors` leave, and every extension is dropped.
    An extension therefore reaches a client only when its operation declares a schema for that
    status, built from `z.object` (which drops unknown keys), never `z.looseObject`. Failure
    prevented: a 412 built from a database row sending every column.
    - **The generator enforces it (security review N5).** An operation whose
      `problemSchemas[status]` holds an object that accepts unknown keys fails the build, with
      a message naming the route, the `operationId`, the status and where the object sits
      (`looseObjectPaths` in `src/generate/loose-problem-schema.ts`).
    - **Refused at any depth, an intersection included.** Zod merges the output of both sides
      of an intersection, so `z.intersection(Problem, z.looseObject({...}))` sends unknown keys
      exactly like a loose root. Refused: `z.looseObject`, `.passthrough()` and `.catchall()`
      at the root, on either side of an intersection, in a union option, an object field or an
      array element, and behind optional, nullable or lazy.
    - **Still builds:** `z.object`, `z.strictObject`, and `StaleTicketProblem` (`Problem`
      intersected with a plain `z.object`). Not judged: `z.record`, `z.unknown` and `z.any`,
      which are written on purpose and visible in review.
    - Options: (a) keep the comment: nothing fails when someone forgets; (b) refuse only a
      loose root: the intersection form, which is how every extension is declared, slips
      through; (c) refuse at any depth (chosen). Cheap to change: one function.
20. **The drift check renders in memory and compares; only the CLI writes.**
    `renderContract()` in `src/generate/render-contract.ts` returns the final text of
    `openapi.json` and the client: built, linted, and formatted with the Prettier config of the
    committed paths. It writes nothing. `generate` writes the committed files;
    `generate --out <dir>` writes only there. The drift check is one unit test that compares
    `renderContract()` with the committed bytes of both files; it runs in the unit step of
    `pnpm verify` and in CI. There is no `--check` mode and no extra `verify` step: two checks
    of one thing can disagree, and the story fixes the check as the unit test. No test writes
    the committed files (`src/__fixtures__/committed-files-guard.fixture.ts` fails one that
    does). Failure prevented: the first version wrote the committed files and then compared
    them with themselves, so drift could never fail. Cheap to change: if a hook needs the check
    outside Vitest, add `--check` on top of `renderContract()`.

## Consequences

- **Forecast.** Prevents endpoints that disagree on pagination, errors, naming or auth, and a
  public endpoint nobody decided to make public. Cost to change: tools are cheap (two files
  each); the operation model is expensive after P1; the wire format is a one-way door at launch.
- apps/api has no hand-written route schemas; `docs/architecture/templates/api-route.md` is
  updated to the `registerContract` shape.
- `fastify`, `fastify-type-provider-zod` and `zod` are dependencies of `@helpdesk/api-spec`.
  apps/api must use the same `fastify` range (a pnpm catalog entry when devops adds one).
- The capability list lives in `api-spec` until IAM-05 moves it to
  `packages/domain/src/permissions` and re-exports it here; the names must not change.
- **Stored payloads are erasure-safe by construction.** `ticket_event.payload` and
  `outbox_event.payload` cannot be edited (ADR 0006), and their schemas have no key that accepts
  free text, so erasure (PRV-02) never has to reach them: blanking `free_text` is enough. The cost:
  history of an erased person's tickets shows that a subject, tag or custom field changed, not to
  what; and a webhook says what happened, not the record's content.
- **G4 cloud move:** nothing here blocks it. The contract has no host, disk or process state;
  server URLs are variables.

## How it is tested (fitness checks)

| Check | Where | Fails when |
| --- | --- | --- |
| Valid OpenAPI 3.1 | `src/generate/openapi-document.test.ts` (`@apidevtools/swagger-parser`) | the document breaks the official schema |
| Drift | same file, against `renderContract()` | `openapi.json` or `src/client/api-client.ts` differs from the contract; the message names the file and the command |
| Tests never write the committed files | `src/__fixtures__/committed-files-guard.test.ts` | a test changes `openapi.json` or the client |
| Error bodies are filtered | `src/fastify/register-contract.integration.test.ts` | a 412 sends a key `StaleTicketProblem` does not name; an undeclared extension is sent; a body that breaks its schema is not the generic 500 |
| Customers change only their own profile | `src/schemas/user-self-service.test.ts` | `PATCH /users/me` accepts a staff field, `PATCH /users/{id}` is open to `all`, or customers hold `user.create_end_user` |
| Only `agent` and `admin` can be given as a role | `src/schemas/user-field-hardening.test.ts` | `updateAgentSettings` accepts `role` `owner` or `end_user`, or the generated enum is not exactly `agent`, `admin` |
| A declared problem schema never accepts unknown keys | `src/generate/problem-schema-refusal.test.ts` (the generator throws on a loose root) and `src/generate/loose-problem-schema.test.ts` (every depth, an intersection included) | `problemSchemas[status]` is, or holds at any depth, a `z.looseObject`, `.passthrough()` or `.catchall()` object |
| The requester email has a maximum | `src/schemas/ticket-requester-email.test.ts` | `CreateTicketRequest.requester.email` accepts 255 characters (N2). Section 9's "every string a `max`" has no general check yet: each field is tested where it was found |
| Same schemas validate | `src/fastify/contract-validation.integration.test.ts` | a bad body is not a 400 problem naming the field |
| Conventions and public list | `src/rules/lint-spec.test.ts` over fixtures and the committed document | any rule in section 8 is broken |
| Client compiles | `src/generate/client.test.ts` (`tsc`, TypeScript 7, strict) | the client has a type error |
| Capability named | `tsc` | `access` names a capability outside the section 17 list |
| Strict requests, snake_case paths, unique IDs, stale public entries, unsupported client keywords | the generator throws, so the drift test and `generate` fail | any of them is broken |
| One credential per operation | `tsc` (`Access` is a union of three kinds) | an operation names two |
| Visitor operations (`visitor_token`) under `/widget/conversations` (amended by ARCH-05, B1.3; the bootstrap `POST /widget/sessions` is `public`); `audience: 'all'` only with an end-user capability; a stream is the only success response | the generator throws | any of them is broken |
| A stream names its events | spec lint rule `event-stream` | a `text/event-stream` response has no `x-event-schema` |
| Optional session is still public | spec lint rule `public-operation` | an operation with `[{}, { session }]` is not on the list |
| No free text in a stored payload | `src/events/event-payloads.test.ts` walks every schema in `eventPayloadSchemas` | a payload has a free string or an object that accepts unknown keys |
| Every ticket field classified; every event name has a schema | `tsc` (`TICKET_FIELD_HISTORY`, `outboxEventSchemas`) | a `Ticket` field or an event name is added without one |
| Audit actions are an allowlist | same test file | an action is not `thing.verb`, a key is not snake_case, or a key names a secret, token, password or reset link |

Follow-up checks owned by later stories: IAM-05 adds an apps/api test
(`route-capabilities.integration.test.ts`) that no route exists outside the contract: every
registered route is one contract operation, with its method and path, and names a capability or
is on the public list (**corrected 15 Dec 2026:** this was TEN-01's, together with "every
contract operation has a route", which cannot hold while most of the contract is unbuilt). The
other half is a release check: the same test lists the contract operations that have no route,
reports the count without failing, and at G3 the list is empty or each remaining operation is
named in the G3 file with its reason. IAM-05 also tests the public list,
that every `x-audience: staff` operation answers 403 to an end user, that a public operation
without `session: 'optional'` ignores a session cookie (its answer is the same with a live
cookie, a dead one and none; the test is generated over the public operations that have a
route, so of the five operations of section 5's exception it covers `signIn` in IAM-05
and each of the others when its story adds the route; for these five the request is one
that is refused, because a success carries a new cookie; what they do with the cookie is
IAM-01a's check in ADR 0005; corrected 17 Dec 2026, and again the same day, code review
of PR #326, round 2, finding 4: IAM-05 ships before `startSignUpSession` and `acceptInvitation`
have a route), and that no operation accepts a second
credential; AI-02b tests the event order of the draft stream; CHT-01 tests the bootstrap checks;
the outbox helper story tests that `enqueueOutboxEvent` and `appendTicketEvent` refuse a payload
that fails its schema; the first IAM story with `recordAuditEvent` tests that it keeps only the
listed keys and throws on an unlisted action (ADR 0007). **Amended by ARCH-06:** the outbox
helper story is INFRA-09a (INFRA-09 until its split of 15 Dec 2026; corrected 17 Dec 2026); the
`recordAuditEvent` story is INFRA-12.

### Follow-ups from the security review of PR #166

Deferred by the review, each to the story that must close it. The orchestrator adds each line
to that story's acceptance criteria.

| Finding | Story | What the story must do |
| --- | --- | --- |
| H1 | IAM-05 | test that an end user's session gets 403 on `updateUser` and `updateAgentSettings`, and that `updateCurrentUser` changes only the caller |
| H1 | IAM-06, IAM-07 | implement `updateAgentSettings` and the record checks in section 15 rule 18 |
| S1 | IAM-06, IAM-07 | in the `updateAgentSettings` use case, each with a test: the target must already be staff (a customer's ID is a 404); nobody changes their own `role` or `ticket_scope` (403); the owner's role never changes (403). The contract already refuses `role` `owner` and `end_user` (400) |
| S1 | the ownership-transfer story (none yet; PRD open question, question 27) | the only operation that sets `role = owner`: its own path and a strict body under `tenant.transfer_ownership` (rule 18), with its audit action (L9) |
| M1 | CHT-02 (#54), TEN-05, ARCH-02b (#114) | **Decided: option B (Mohsin, G0, 10 Dec 2026), section 14.** A chat links to an existing customer only on a verified identity (a portal session, or the signed identity of IAM-08). CHT-02's wording changes in a PRD PR. ARCH-02b designs how an unverified requester is stored (the review's `requester_verified` flag is one option). TEN-05: the refusal never depends on whether the email exists; Closed mode needs the signed identity |
| S2 | CHT-02 (#54) | option B wording in the PRD (a PRD PR); a test that a typed email of an existing customer creates a new, unverified requester and links nothing, and that status and body are identical to the answer for an unknown email |
| M2 | EML-01 | the architect adds a raw-body flag to the adapter before the inbound route is registered: verify in `preValidation`, a route body limit, no replay of a provider message ID |
| L1 | CHT-03 | a visitor token used again after it was replaced ends the chat's credentials |
| L2, L3 | IAM-05 (**superseded, ARCH-06:** IAM-05b, split from IAM-05 on 11 Dec 2026, D5) | tie each public entry's protection to the operation's security requirement; a capability allowlist for `visitor_token` operations; the CSRF rule for unsafe optional-session operations |
| L4 | TKT-04 (ADR 0004) | the presigned upload signs `Content-Length` and `Content-Type`; the scan job drops a size mismatch |
| L5 | CHT-02 | a per-workspace cap on chat starts and an optional bot check |
| L6 | RPT-02, PRV-01, PRV-04 | re-check the capability each export kind needs at read and download time (404); 5-minute links; `Cache-Control: no-store` |
| L7 | INT-01a, INT-01b | check the address again at delivery, connect to the checked address, follow no redirect; the test send too |
| L8 | RUL-07, PRV-02a | decide in ADR 0007 how erasure reaches trigger audit rows that hold rule text |
| L9 | IAM-01, IAM-07, TEN-05, AI-01, PRV-03, RPT-02, RUL-07, the ownership-transfer story | add the missing audit actions (password change and reset, invite, deactivation, ownership transfer, settings, exports, automations, macros) |
| N1 | this PR (backend-dev) | `PATCH /users/me`: `name` refuses control characters, `timezone` is an IANA zone, `locale` is a BCP 47 tag (`src/schemas/user-field-hardening.test.ts`) |
| N1 | IAM-07, CHT-02, TKT-01b | the same name rule (no control characters) on the other name fields: `CreateUserRequest.name` and `UpdateUserRequest.name` (IAM-07); `StartChatRequest.name` (CHT-02); `CreateTicketRequest.requester.name` (TKT-01b). Reuse the one schema `PATCH /users/me` uses, never a second regex |
| N3 | TEN-02 (#14), which adds the `errors` plugin and the logger to `apps/api`; the worker's logger uses the same serialiser (corrected 15 Dec 2026: this named INFRA-02b, then #141 and now #334, "or whichever story first adds" them) | **An error keeps its `message` in a log line only when the serialiser examined all of it and found no database error. Every other error is logged by an allow-list and nothing else, and a hook keeps an error's text out of the line's own text.** (Corrected 17 Dec 2026: this row had a list of fields to drop, `detail`, `where` and `parameters`. Measured that day on `drizzle-orm` 1.0.0-rc.6 with `pino-std-serializers` 7.1.0: a query's parameters are in `message`, in `params` and on the later lines of `stack`, so dropping the three fields logged them, and so did replacing the first line of `stack`. A list of what to drop also misses whatever a later driver version adds; a list of what to keep does not. Corrected again that day, after the delta reviews: the rule examined only the first five `cause`s and only the error object, while pino's standard serialiser also writes deeper causes, the entries of `errors` and whatever a property holds, and pino and Fastify copy an error's `message` into the line's text. (e), (g), (h) and the last two sentences of (c) are the answer. The rule as it now reads was built literally and run on pino 10.4.0, Fastify 5.12.8, `drizzle-orm` 1.0.0-rc.6 and `pg` 8.23.1.) (a) **A database error** is an instance of Drizzle's `DrizzleQueryError` or of `pg`'s `DatabaseError`. **The chain** is the error and its `cause`s, the first five. (b) **The allow-list**, per error: `type`, the constructor's name when it matches `^[A-Za-z0-9_$]{1,64}$` and `Error` otherwise; `code`, only when it is a string that matches `^[A-Z0-9_]{1,40}$` (Postgres's five-character code, or a Node code such as `ECONNREFUSED`: without it a refused connection and a timeout look the same); `severity`, `schema`, `table`, `column` and `constraint`, each only when it is a string that matches `^[A-Za-z0-9_$]{1,64}$`; and `stack`, as frames only. (c) **Frames.** With `m` the error's `message` and `s` its `stack`: when `m` is empty, the frames are what follows the first line break of `s`. Otherwise let `i = s.indexOf(m)`; when `i` is not negative, `s.slice(0, i)` holds no line break, and `s.slice(i + m.length)` is empty or starts with a line break, the frames are that remainder. In every other case no stack is logged. The remainder is then checked as a whole: if any line of it, empty lines excepted, does not begin with spaces and `at `, no stack is logged. That is a check on the whole remainder, never a way to pick lines from it, because a typed value can hold such a line. (d) **Nothing else of the error is logged**: no `message`, `detail`, `where`, `hint`, `query`, `params` or `parameters`, and no property the list does not name. (e) **When the message is kept.** pino's standard serialiser, message included, is used only when all three hold: every `cause` is an `Error` and the chain ends inside its five (the last one's `cause` is `undefined`); no error in the chain is a database error; and no error in the chain holds another `Error` outside `cause`, in `errors` or in the value of any own property, looking into arrays and objects to any depth. (`JSON.stringify` over those values, with a replacer that notes an `Error`, walks exactly what a logger would write; when the walk throws, the error counts as holding one.) In every other case each error of the chain gets the allow-list, not only the database error, because a wrapper may have copied its cause's message, and an error outside the chain is not logged at all. Nothing is walked further and there is no limit to tune: an error that cannot be examined in full is not trusted. Our own errors carry literals (N4), and a `ProblemError`'s `errors` holds field names and codes, so it keeps its message. (f) pino applies a serialiser by key, so both loggers register this one function for the key `err` and for the key `error`. (g) **The line's own text.** pino copies an error's `message` into the line's text when a call gives none (`log.error(err)`, `log.error({ err })`), and Fastify's default error log passes the message as the text; no serialiser sees either. So both loggers also register one `logMethod` hook, exported beside the serialiser. For a call that carries an error (as its first argument, or under that argument's own key `err` or `error`), the text is the fixed word `error` when the call gave none, or when its text contains the non-empty `message` of an error in the chain. An `Error` that is a later argument, or the value of another top-level key of the first argument, is replaced by its `type`; the caller's object is copied, never changed. (h) **Where an error may be passed.** Only as the first argument, or under that argument's own key `err` or `error`. Below the top level of the logged object neither the serialiser nor the hook sees an error; a source test holds that (below). **No check covers** text that code copies out of an error into a text or a field of its own, nor a `message` changed after its `stack` was captured so that what follows it there still reads as frames. **Test (TEN-02):** a real query through Drizzle that Postgres refuses, with one marker in a query parameter that holds a line break and a second marker in a value Postgres quotes in its own message; the caught error is logged through each app's real logger with a text of the test's own, once under `err` and once under `error`; no captured line holds either marker or the text `params:`, and each line holds the Postgres `code`, at least one frame and the test's text. **The same error is also logged,** with no marker and no `params:` in any captured line: with no text, as `log.error(err)` and as `log.error({ err })`; with its own `message` as the text; as a later argument, `log.error('failed %s', err)`; under another top-level key; as the sixth error of a `cause` chain; inside an `AggregateError`; held by another error in a property, in an array and in an object; after its `stack` was read and its `message` then cut at `params:`, and again with the `message` emptied; and thrown from a route with no error handler of its own, so that Fastify's default error log writes the line. An error whose `stack` no longer holds its message is logged with no stack. **Controls:** a plain `Error('known text')`, the same under three plain causes, and a `ProblemError` with one entry in `errors` each keep their message. A source test finds that each app's `observability/logger.ts` passes the serialiser for both keys, and the hook, from `@helpdesk/db/error-serializer`. A second source test, over `apps/*/src` and `packages/*/src`, reads the syntax tree and fails on a call of a log method (`trace`, `debug`, `info`, `warn`, `error`, `fatal`) in which a property named `err` or `error`, or the variable of an enclosing `catch` as a whole value, sits inside an object or array literal below the top level of the first argument; it cannot see an error that reaches such a place through another variable. Fails when a marker reaches a log line, when a logger lacks the serialiser or the hook, when a control loses its message, when the test's own text is lost, or when the code and the frames are lost too |
| N4 | IAM-05 (**superseded, ARCH-06:** IAM-05b, split from IAM-05 on 11 Dec 2026, D5; corrected 15 Dec 2026) | a lint rule, not a review rule: ESLint refuses a `ProblemError` whose `detail` is not a string literal or a template that interpolates only a field name, switched on for `apps/api` and `packages/services`; `detail` reaches the client as written. (Corrected 15 Dec 2026, answer A7 as written: this said "a lint rule or a review rule: `ProblemError.detail` never holds a name, an email address or message text".) Checkable form: the `detail` argument is a string literal, or a template literal in which every `${...}` is the identifier `field` or a member access ending in `.field`; anything else fails, a cast included. There is no exception: `/readyz` uses a literal `detail` and names each failing dependency in `errors[].code`, from the fixed set `postgres_unreachable`, `valkey_unreachable`, `storage_unreachable`, with `field` `""` (INFRA-02b). The alternative, a rule that reads TypeScript types so that `/readyz` could keep dependency names in `detail`, was not taken: it also needs a rule against `as` casts, and a custom rule that reads types, which the slim ESLint layer does not have today |
| N5 | test-engineer, this PR or ARCH-02b | Proved at the function level by `src/generate/loose-problem-schema.test.ts`: a loose object on either side of an intersection, in a field inside one, in an array and in a union, `.passthrough()` and `.catchall()` are found; `Problem` and `StaleTicketProblem` are clean. Still to add: one case in `src/generate/problem-schema-refusal.test.ts` that the generator itself throws for a loose object inside an intersection (today it proves the loose root only) |
| no-store | IAM-05 (**superseded, ARCH-06:** IAM-05b, here and in "Until IAM-05 merges") | `Cache-Control: no-store` is the default on every authenticated `/api/v1` response, with a test; a response that may be cached opts out by name. Until IAM-05 merges, RPT-02, PRV-01, PRV-04 (export download) and INT-01a (the webhook secret returned once) each assert the header in an integration test |

## Revisit when

- `openapi-typescript` or an equal runs on TypeScript 7 without a second compiler: replace our
  client type converter.
- The document builder needs a third fix for OpenAPI validity, or we need callbacks, `oneOf`
  discriminators or multipart bodies it cannot express: move to `zod-openapi`.
- `fastify-type-provider-zod` lags a Zod or Fastify major by more than a month.

## Questions Mohsin checks at G0

1. Do you accept our own document builder (on Zod's schema conversion) and our own client
   generator, over an OpenAPI library? The maintained client generators cannot run on TypeScript 7.
2. Do you accept that Better Auth's own HTTP handler is never mounted, and every auth route is a
   contract operation that calls Better Auth's server API? The spike did not prove this.
   **Amended by ARCH-06 (E1):** the operation reaches Better Auth through its use case and the
   port of ADR 0005 K6; the handler is still never mounted.
3. The public list names "sign-in, signup and password reset". I read that as also covering the
   TOTP step of sign-in (`POST /auth/sign_in/two_factor`) and workspace creation
   (`POST /workspaces`, on the apex domain). Both are on the list. Confirm or remove.
4. Signing in with an already linked Google or Apple identity needs a callback with no session,
   and the list does not name one. Is linked-identity sign-in in the MVP? If yes, add
   `GET /auth/callback/{provider}` to the list (protection: OAuth state and PKCE).
5. The list says widget bootstrap is protected by the visitor token, but bootstrap is what issues
   that token. Recommendation: bootstrap is `rate_limit` plus the widget key and origin check;
   only widget chat is `visitor_token`. **Written that way in section 14**: the entry's
   protection is the new `widget_key_and_rate_limit`. Confirm, with question 17.
6. Side-loads are summaries (`id`, `name`, `role`), not full records. Accept?
7. `Idempotency-Key` is accepted on every unsafe operation, but responses of public and Better
   Auth operations are never stored or replayed. Accept?
8. `If-Match` is required only on `PATCH /tickets/{id}` (428 when missing); users, organisations
   and settings are last-write-wins in the MVP. Accept? And the ETag source: the ticket's highest
   event `seq` (recommended) or `updated_at` as PRD section 15 words it?
9. `src/rules` holds the spec lint, and the rule-builder's condition and action schemas move to
   `src/schemas/`. Accept the change to `repo-structure.md`?
10. Problem `type` values are URNs (`urn:helpdesk:problem:validation_failed`) until a domain
    exists. Accept, knowing integrators will branch on them?
11. PRD section 17 gives end users `ticket.read` on their own tickets, but the `Ticket` record
    holds staff fields (tags, assignee, group, every custom field). Recommendation: add a
    `/requests` resource to PRD section 15 (Zendesk's name) with a customer-safe record, built
    with the portal stories, and keep `/tickets` for staff. Until you decide, the exemplars
    describe the staff view only.
12. Every custom field value is kept in `free_text`, so erasing a person also removes the old
    and new values of drop-downs, checkboxes and numbers from that ticket's history (the history
    still shows which field changed and when). Recommended, because a payload row can never be
    cleaned and a workspace can put anything in a field. Accept, or keep non-text types in the
    payload?
13. A webhook body carries IDs and enum values only, and the MVP has no API keys for a receiver to
    fetch the rest (V1). Options: (a) thin only in the MVP; (b) INT-01b adds the current record
    (`ticket`, `user` or `organization`, as the API returns it at delivery time) next to `data`,
    never stored in the outbox. Recommendation: (b), decided before INT-01b; it matches ADR 0006
    question 4 and is an additive change to the envelope.
14. The audit action list lives in `packages/api-spec/src/events/` (this story's rule), not in
    `packages/domain/src/audit/` as ADR 0007 first said. ADR 0007 is updated. Accept?
15. The audit list holds the nine ADR 0007 actions plus ten the PRD names (two-factor disabled and
    reset, recovery codes, identity unlinked, trigger created and deleted, webhook created,
    updated and deleted, the retention run). Automations, macros, views, SLA policy and settings
    changes are added by their own stories. Is that the right starting list?
16. **Visitor token lifetime.** PRD section 15 says the widget uses a 15-minute JWT, refreshed
    with the visitor token. CHT-02 and CHT-03 say one JWT, 24 hours, bound to the chat, rotated
    on resume. The contract holds either (section 14). Recommendation: both together. The stored
    visitor token lasts 24 hours and is replaced on every resume (every CHT-03 scenario passes);
    the JWT sent with each request lasts 15 minutes. A copied JWT is then useless after 15
    minutes instead of a day, and ending a chat cuts access within 15 minutes with no lookup per
    message. Cost: one more call every 15 minutes while the widget is open. If you agree, CHT-03's
    definition changes from "Signed JWT, 24 hours" to "visitor token, 24 hours, rotated on
    resume; the JWT made from it lasts 15 minutes". ARCH-02b (#114) must use the same answer.
17. **New public list entries.** Five were added, each inside the sentence you approved. Confirm:
    (a) `POST /widget/sessions` with `widget_key_and_rate_limit` (question 5); (b) the widget's
    upload and download under `/chat/sessions/{id}` as "widget chat", because CHT-06 cannot pass
    without them; (c) `POST /web_form/submissions` with the bot check; (d)
    `POST /web_form/suggestions` with a rate limit only, although the list says "and spam
    checks" for both: a bot-check token works once and cannot be sent while typing.
18. **Two public operations the stories need and the list does not name** (not written):
    (a) the web form's definition for an anonymous visitor: which customer fields to show and
    require (WEB-01), and "asked to sign in before the form shows" in Closed mode (TEN-05).
    Recommendation: `GET /web_form`, rate limited, returning only fields marked visible to
    customers. (b) confirming an email address from the link in the verification email (WEB-05).
    Recommendation: `POST /auth/verify_email`, protected by its one-time token like the invite.
    Add both to the list, with question 4's OAuth callback. **(b) is overtaken
    (17 Dec 2026, D77):** the link's token alone confirms nothing, `POST /auth/verify_email`
    is a session operation, and the public operation that joined the list is
    `POST /auth/sign_up/session` (E5; ADR 0005 K14.3 and K14.4).
19. **Widget key and widget secret.** The data model has one column, `widget_secret_hash`,
    "shown once, never stored". CHT-01 needs a public key the admin can copy again at any time;
    IAM-08 needs a secret the server can check an HMAC signature with, which a hash cannot do.
    Recommendation: two values. `widget_key`: public, stored readable, replaceable (CHT-01
    "install key"). `widget_identity_secret`: stored encrypted like a webhook secret, shown
    once, replaceable (IAM-08). Drop `widget_secret_hash`. A schema change with CHT-01 (expand
    migration, security review). The contract already takes only `widget_key`.
20. **Staff only by default.** Section 17 gives customers `ticket.read`, `user.read` and others
    for their own records, under the same names agents hold. Checked by name alone, a customer
    could call search, views, groups, ticket fields or SLA timers. Decision in the contract:
    every session operation is staff only unless it says `audience: 'all'`; nine do. Accept? It
    also means the portal's ticket screens have no operation until question 11 is answered
    (recommended there: `/requests`).
21. **Answered (Mohsin, 9 Dec 2026): source `agent`, with the admin as actor.** ADM-01 said
    moved tickets get an event "whose source is admin"; ADR 0006 has no such source and gets
    none (PRD PR #169 changes the story). The source says what kind of thing acted; the person's
    role is already on the actor. `DELETE /groups/{id}` names no source, so the contract did not
    change. The one new source is `end_user`, for changes made by a customer (ADR 0006
    question 1, same date): it is in `EventSource`, and in the database once the migration ADR
    0006 section 1 describes has merged (TKT-01a).
22. **Inbound email is "provider-signed" in the PRD, but Postmark does not sign inbound
    webhooks.** Its documentation offers HTTP Basic credentials in the webhook URL and a list of
    source IP addresses. Recommendation: "provider signature" means "whatever the provider's
    adapter verifies" (`verifyWebhook`): for Postmark a long random Basic password compared in
    constant time, plus the IP list at G4; Amazon SES signs for real. Accept, or choose a
    provider that signs before EML-01?
23. **Operations the stories need that PRD section 15 does not list.** None was invented. Each
    needs a row in section 15 (a PRD PR) and is then written by its story:
    - IAM-04: sign out of all other devices. It works today by ending sessions one by one.
      Recommended: `DELETE /users/me/sessions`. The matrix also lets an admin end another
      agent's sessions; no operation does that except deactivating the agent.
    - IAM-01, IAM-02, WEB-04: change password, set up and turn off two-factor, recovery codes.
    - The agent app's basics: an agent cannot read `/tenant`, so it cannot know the workspace
      timezone, languages or whether AI is on (AI-01c hides AI controls). Recommended: a small
      `workspace` object and the caller's capabilities on `GET /auth/session`. No new operation.
    - CHT-01, IAM-08: widget settings for admins (snippet, allowed domains, branding, replacing
      the key, the identity secret), and the public widget settings in the bootstrap answer.
    - CHT-03, CHT-07: a visitor asking for the transcript by email.
    - AI-04, AI-01c: the intent list and accepting a suggestion (`ai.configure`).
    - KB-07: editors seeing votes and comments.
    - INT (Slack, email domain) and RPT (`reports.view`): no rows at all.
    - PRV-01: "export data for an email with no records" has no user ID to call with.
24. **Search: one mixed list or groups (#110 question 2).** The contract serves both: with
    `result_type` one kind with its own paging; without it, results grouped as tickets, then
    users, then organisations. Recommendation unchanged: groups on the screen.
25. **The person export joins `/exports`.** `POST /users/{id}/export` answered 202 with nothing
    to poll or download, so PRV-01's protected link had no operation. It now returns an export
    record of kind `person_json`. Accept?
26. **Editing a user is three operations (security review H1, section 15 rule 18).** A customer
    could send `role: "admin"` to `PATCH /users/{id}` and only an unwritten check stopped it.
    Now: `PATCH /users/me` for anyone's own name, language and timezone; `PATCH /users/{id}`
    for staff editing a customer; `PATCH /users/{id}/agent_settings` for admins changing role,
    scope and chat capacity. It needs a PRD PR: two paths in the section 15 Users row, and a
    `user.update_self` row in section 17 (End user: Self; Agent, Admin, Owner: Self), with the
    `user.create_end_user` row changed to "No" for end users. Accept?
27. **Nothing in the API can make someone the owner (security review S1).** `updateAgentSettings`
    takes `role` `agent` or `admin` only, so an admin cannot promote themselves or anyone to
    owner. Ownership transfer is in the section 17 matrix but has no story (PRD open question
    "Owner transfer and workspace delete", recommended there for V1 with a manual runbook).
    Until then an owner who leaves needs that runbook. Recommendation: keep it V1, and write
    the runbook step before G4. Accept?
28. **Answered (Mohsin, G0, 10 Dec 2026): option B.** A chat links to an existing customer only
    on a verified identity; a typed email never does (section 14). CHT-02 (#54) changes in a
    PRD PR; ARCH-02b (#114) designs how the unverified requester is stored.
