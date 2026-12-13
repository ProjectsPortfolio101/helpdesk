# G0: Architecture

Status: **ready to sign** (orchestrator, 13 Dec 2026). Every question below is answered, every step 1
design story that the build stands on is merged and reviewed, and the step 2 decisions are in the PRD
(#256) and the ADRs (#258). Read "Before you sign" first.

Gate rule: no P0 step 2 story (TEN-01, TEN-02, IAM-01, IAM-02, IAM-05, IAM-07, INFRA-02b) starts
until `docs/gates/G0-architecture-SIGNED.md` is on `main`. Target date: 20 Dec 2026.

## Before you sign (13 Dec 2026)

What signing approves: the architecture the build stands on. That is tenancy and RLS (ADR 0002), IDs
and files (0003, 0004), sign-in and sessions (0005), the event log, outbox and audit (0006, 0007),
the API contract (0008), real time and conversations (0009, 0011, 0014 to 0016), the live chat
redesign, and the step 2 decisions D1 to D14 (`docs/planning/step2-decisions.md`).

The live chat redesign is settled for this gate. Research, the 27 product decisions, the PRD change
(#201), the ADR revision (ARCH-05, #219, G2) and every ARCH-05 question (11 Dec 2026) are done.

What stays open after signing, and why it does not block the gate:

- **Screen design.** DESIGN.md version one (ARCH-04b, #221) is approved and waits only for the bot
  account to be reinstated so it can be merged. The six key screens (ARCH-04c, #250) start after it.
  Both must be finished before the first shared-inbox or chat screen is built (P1 and P2). Step 2
  screens use the account cards (ARCH-04d).
- **P2 refinement items** from the redesign: the CHT-02b scenario (R5), one TEN-05 line (R12), and a
  follow-up migration replacing the "chat = ticket" groundwork. They are refined at P2 start.
- **Step 2 readiness.** Five enabler stories (INFRA-09 to INFRA-12, ARCH-04d) are still to refine
  and file, and the follow-ups from the ARCH-06 reviews go into the twelve refined stories. The
  orchestrator does this before the first wave.
- **Budget and schedule** (open risks 12 and 13): P0 runs about three and a half weeks over the
  two weeks planned, and the P1 to P6 budgets predate P0's real costs.

How to sign: commit a copy of this file named `G0-architecture-SIGNED.md` on `main` with your name,
the date and "Approved" (or "Approved with changes: ..."), as `docs/gates/README.md` says. The
orchestrator gives the click-by-click steps.

## What is reviewed

| Story | Issue | Delivers | PR | Status |
| --- | --- | --- | --- | --- |
| INFRA-01 | #9 | Monorepo skeleton, `verify` CI, Renovate, OSV and audit checks | #138 | Merged |
| INFRA-02a | #10 | Local infrastructure stack, build-spend dashboard, encrypted backups | #143 | Merged |
| ARCH-01a | #11 | Tenancy and RLS model, initial schema, migration lint, leak test; ADRs 0002 to 0004 | #151 | Merged |
| ARCH-02c | #112 | Auth spike, ADR 0005 (Better Auth or fallback) | #150 | Merged |
| ARCH-01b | #113 | Event log, outbox and audit design; ADRs 0006 and 0007, migrations 0012 to 0014 | #158 | Merged |
| ARCH-01c | #162 | Migrations under forced RLS: ADR 0002 amendment, migration template, migration lint | PR #171 (re-apply of #164) | Merged |
| ARCH-02a | #12 | Zod API contract, generated OpenAPI, named public list | | Merged (PR #166, 10 Dec 2026; 3 fix rounds) |
| ARCH-02b | #114 | Real-time chat design | | Merged (PR #186, `f1672f5`, 10 Dec 2026): ADRs 0009 to 0013, two diagrams; one fix round; code review, QA, security approve; Mohsin approved (G2) |
| ARCH-03 | #207 | Shared inbox and agent chat screens (designer) | #209 | Draft; its visual decisions move into ARCH-04; its section 13 (what the architect needs) feeds ARCH-05 |
| ARCH-04a | #214 | Mood board for the visual direction (designer) | #222 | Merged 11 Dec 2026 (Mohsin); direction A and Inter chosen (decisions 14, 15); brand colour reach in PRD #224 |
| ARCH-04b | #215 | DESIGN.md version one (designer) | #221 | Code review and QA approve at `67d06fd` (11 Dec 2026, three fix rounds; decisions 18 and 21 to 27); waiting for Mohsin to merge, which waits for GitHub to reinstate the bot account |
| ARCH-04c | #250 | Six key screens (designer) | | Issue created 13 Dec 2026 (from Mohsin's account); starts after ARCH-04b merges; not needed for this gate (see "Before you sign") |
| ARCH-06 | #257 | Step 2 decisions in the ADRs (architect) | #258 | Merged 13 Dec 2026 (`cc49329`, head `2cdf94f`): two review rounds; code review and security approve at the head; Mohsin merged (G2) |
| PRD step 2 | | D2, D8, D10, D11 in the PRD (orchestrator) | #256 | Merged 13 Dec 2026 (`7165585`) by Mohsin |
| INFRA-05b | | Budget gate and spend follow-ups (devops) | | Merged |
| INFRA-07 | #217 | Budget warnings before the money runs out (devops) | #223 | Merged 11 Dec 2026 (gate); 85 of 85 static and 43 of 43 Prometheus checks |
| ARCH-05 | #212 | Chat architecture around conversations: ADR 0014 to 0016 new; 0010, 0012, 0013 superseded; 0006, 0008, 0009, 0011 amended; `docs/architecture/` (architect) | #219 | Merged (Mohsin, G2); code review, QA and security approved at `e7f948e`; Mohsin's answers below |

## Questions Mohsin checks

Copied from the end of each ADR when its PR merges.

### ADR 0002 to 0004 (ARCH-01a): tenancy and RLS, IDs and ticket numbering, file storage

Answered by Mohsin on 9 Dec 2026, ahead of signing:

- [x] Ticket numbers: keep the per-workspace counter (gapless in practice) but promise only
  "increasing per workspace", never "no gaps". No global counter (it would leak volumes).
- [x] Search and tag filters under RLS: build a purpose-built search function in the database
  (fixed `search_path`, tenant taken from `app.tenant_id`, never a parameter) so indexes are used.
  Applies to TKT-08 (P1, PERF-07 under 500 ms) and KB-05 (#83). Never weaken RLS for speed.
- [x] Storage: one private bucket, tenant-prefixed keys (ADR 0004).
- [x] Unattached uploads are kept 24 hours, then removed by the retention worker.
- [x] Role names `helpdesk_api` and `helpdesk_worker` are final.
- [x] Hand-written SQL migrations with a Drizzle columns-only mirror, on condition that TEN-02 (#14)
  ships the mirror drift check and the down-migration round trip before P0 closes.
- [x] Global `tenant` table readable without tenant context: replaced by a SECURITY DEFINER host
  lookup in TEN-01 (#13), per the ARCH-01a security review.
- [x] Commit `7d35856` (partly written through shell commands) is kept; three reviews checked it.

### ADR 0005 (ARCH-02c): sign-in approach

Answered by Mohsin on 9 Dec 2026 (PR #150 merged):

- [x] SEC-03 allows any approved 256-bit AEAD from a maintained library (AES-256-GCM or
  XChaCha20-Poly1305). PRD updated (PR #155).
- [x] One login per person per workspace (no shared identity across workspaces).
- [x] We own the three glue pieces (tenant-scoped adapter, session-token hashing, link only from
  a signed-in session).

### ARCH-01b: event log, outbox and audit

From ADRs 0006 and 0007 (design run of 9 Dec 2026, branch `story/ARCH-01b-event-log-outbox-audit`).
All answered (see each item).

ADR 0006, ticket event log and outbox:
- [x] Changes made by a customer have no `source` value: add `end_user` to the CLAUDE.md list
  (recommended), or keep `system` with the customer as actor? **Mohsin, 9 Dec 2026: A, add
  `end_user`** (meta PR #168; ADR 0006 and the contract updated in PR #166).
- [x] Deleting a ticket under retention deletes its history, with only the count in the audit log. Security review
  recommends: agents soft-delete; only the retention purge (a definer function that writes its own
  audit row) really deletes (PRV-03, #98). **Mohsin, 10 Dec 2026: A.** Agents soft-delete; deleted
  tickets sit in a recoverable "Deleted tickets" view as in Zendesk and are hidden from every other
  view and from search until the real deletion. The deleted state is built in the ticket stories.
  Real deletion 30 days after deletion, or earlier by an admin (Mohsin, 10 Dec 2026: A); new P1
  story TKT-09 (PRD PR #173, merged).
- [x] Erasure removes typed text from history and keeps statuses, times and who acted.
- [x] Webhooks and emails carry the record as it is at delivery time, including on redelivery.
- [x] Role name `helpdesk_maintenance` (owns the erasure and purge functions, cannot sign in).
- [x] Keep handed-over outbox rows 14 days and dead ones 30 days. Note: deleting an outbox row also
  deletes its `webhook_delivery` records (cascade), so this is also the webhook delivery log's lifetime.
- [x] ADM-01 group deletion: tickets moved by deleting a group are recorded with source `agent` and
  the admin as actor, not a new `admin` source. **Mohsin, 9 Dec 2026: A** (PRD PR #169).
- [x] History shows a rule's current name, or "Deleted trigger" once it is gone.
- [x] Build the erasure role and function with PRV-02a in P6 (recommended), or earlier.
- [x] Differences from PRD section 14 (the audit trail is written in the same transaction, not
  fed by the outbox).

ADR 0007, audit log:
- [x] IP in clear for 30 days, then only a keyed hash until day 400. **Mohsin, 10 Dec 2026: C.** The real
  IP is kept 30 days, then deleted; no hash is kept in the audit log (matches PRIV-01). ADR 0007 and
  PRV-04 (#99) change to match; no `AUDIT_IP_HASH_KEY` for the audit log.
- [x] User agent kept 400 days, or blanked at 30 days with the IP. **Mohsin, 10 Dec 2026: B,** blanked at
  30 days with the IP, by the same purge (PRV-04).
- [x] Areas `sign_in`, `team`, `rules`, `settings`, `data`: complete, and matching the design's
  Area filter?
- [x] Erasing a person blanks IP, hash and user agent on their own audit entries, keeping who,
  what and when.
- [x] Events with no workspace are logged, not audited, until a staff console exists.
- [x] A failed sign-in for an unknown email stores no address.
- [x] The log is safe from the application but not from a database administrator until G4.
- [x] The audit entry is written in the same transaction as the action, not through the outbox.
- [x] IP blanking at 30 days ships with PRV-04 in P6, but sign-in stories store IPs from P1. Make "the
  purge runs before the first real tenant" a G4 gate item (recommended), or build it earlier?
- [x] Differences from PRD section 14. **Mohsin, 10 Dec 2026: A** (PRD PR to update section 14).

**Group A accepted (Mohsin, 10 Dec 2026),** after the security reviewer's advisory check of every open
question (no recommendation disagreed with). Accepted with these conditions, which go to the stories named:
- Erasure is complete only with ARCH-02a Q12 (all custom fields in `free_text`) and the rule-text finding
  L8 settled by RUL-07 and PRV-02a; erasure (PRV-02a) merged and tested before G4; erasure also blanks
  `sign_in` rows where the person is the target.
- Delivery-time record (ADR 0006) and ARCH-02a Q13 answered together: deliveries skip soft-deleted
  (TKT-09) and erased records; recipients and the public or internal flag are decided at delivery;
  the webhook record leaves out internal-note bodies; HTTPS only; SSRF re-check at delivery.
- Events with no workspace: logs hold no personal data and are kept 30 days or less.
- One G4 gate line: PRV-04 IP purge, the user-agent decision, `AUDIT_IP_HASH_KEY` in a secrets
  manager, PRV-02a erasure, tamper evidence for the audit log (with logging of DBA access), and the
  owner-transfer and workspace-deletion runbooks.

Group B answered 10 Dec 2026: IP kept 30 days then deleted (C); user agent blanked at 30 days (B);
ADR 0007's differences from PRD section 14 accepted, and the orchestrator updates PRD section 14 to
match in PRD PR #183 (merged) (A). `audit_event.ip_hash` exists from migration 0014; IAM-01 (#19)
drops it.

### ARCH-01c: migrations under forced RLS (ADR 0002 amendment, PR #164)

**Questions 1 to 3 accepted (Mohsin, 10 Dec 2026, group A).** Question 3: story INFRA-04 (#178), P0 step 2,
before the first P1 migration.

From the ADR 0002 section "Migrations under forced RLS" (questions 6 to 8 in the ADR), after the
Fable design review (commit 748df8a).

1. The lock: a migration that changes or checks existing rows stops the app reading and writing
   those tables until it finishes; it gives up after 5 seconds if it cannot get them, and a change
   too big for this becomes a background job. Accept? Recommended: yes.
2. No bypass login: keep "no login skips tenant isolation" and lift the protection per migration
   and per table, at the price of the lock, one guard line in every migration and a dedicated
   migration login at G4? Recommended: yes.
3. Tests in the production shape: a small test-engineer story so every database test migrates as a
   login that is not a superuser? Recommended: yes, before the first P1 migration.

### ARCH-02a: API contract (ADR 0008, PR #166)

**Accepted (Mohsin, 10 Dec 2026, group A):** questions 1, 2, 3, 5 to 10, 12 to 20, 23, 25, 26, and the
first two operations of 18. Group B complete. Question 27 answered 10 Dec 2026: **A,** owner transfer and workspace deletion are
self-service features in V1; until then support follows written runbooks: owner transfer verifies both
people's identity, writes an audit row and notifies both; workspace deletion covers export, deletion and
backup expiry, and must exist before the first paying tenant (G4 gate item). PRD PR #182, merged. Question 24 answered 10 Dec 2026: **A,** search results grouped by type on screen
(TKT-08; PRD PR #181, merged); the contract serves both. Question 22 answered 10 Dec 2026: **A,** Postmark inbound with a 256-bit or
longer random Basic password from a secrets manager compared in constant time, Postmark's IP allowlist
in production from day one, a replay check on the message ID, and reply threading that does not trust
From alone (EML-01); SES signatures come with the planned move to SES. Question 11 answered 10 Dec 2026: **A,** a customer-safe `/requests`
resource (PRD section 15, PRD PR #187 merged), built with the portal stories (WEB-03 #50); `/tickets` stays staff-only. Question 4 answered 10 Dec 2026: **B,** Google and Apple sign-in
(IAM-03a #21, IAM-03b #117) moves to V1 with the stories kept unchanged (PRD PR #179); the OAuth
callback is not on the MVP public list. The contract's three identity operations stay, unregistered, until V1.
Conditions from the security check, posted on the stories that meet them:
- Q2: an IAM-05 test that `/api/auth/*` returns 404.
- Q3: the TOTP step only after the password step, with a per-account attempt cap; workspace creation
  has a bot check, reserved and look-alike subdomains refused, and a verified email before the help
  centre is public.
- Q6: side-load summaries never carry email or phone, and use the parent operation's audience filter.
- Q7: idempotency keys scoped to tenant, user and operation; responses holding a show-once secret or a
  download link are never stored.
- Q14: CODEOWNERS covers `src/events/` and `src/public-operations/` (done by Mohsin, 10 Dec 2026).
- Q15: later actions (L9, widget key and identity-secret rotation, allowed domains) added by their stories.
- Q17: widget upload and download check the path's chat equals the JWT's chat and the file belongs to
  it, scanned before it is served; suggestions return only articles an anonymous visitor may see.
- Q18: the verify token is single-use, hashed, expiring and sent by POST; Closed mode returns no field list.
- Q23: every new row states staff or `all` and public-list status; `DELETE /users/me/sessions` keeps
  the current session; add an admin "end this agent's sessions".
- Q25: L6 (re-check at download, 5-minute link, `no-store`), file expiry under retention, audited.

From ADR 0008 "Questions Mohsin checks at G0" (Fable). PR #166 merged 10 Dec 2026 after three review rounds;
security approved at `c08ef12`. Security advisory check of every open G0 question (10 Dec 2026): no
recommendation disagreed with; conditions recorded with each answer when Mohsin accepts.

1. Our own OpenAPI document builder (on Zod's own schema conversion) and our own client generator,
   rather than an OpenAPI library? The maintained client generators do not run on TypeScript 7.
2. Better Auth's own HTTP handler is never mounted; every auth route is a contract operation that
   calls Better Auth's server API. The ARCH-02c spike did not prove this. Accept?
3. The public list's "sign-in, signup and password reset" also covers the TOTP step of sign-in and
   workspace creation (`POST /workspaces` on the apex domain). Confirm or remove.
4. Is signing in with an already linked Google or Apple identity in the MVP? If yes, add
   `GET /auth/callback/{provider}` to the public list (protection: OAuth state and PKCE).
5. Widget bootstrap issues the visitor token, so it cannot be protected by it. Recommended:
   bootstrap is rate limit plus widget key and origin check; only widget chat uses the visitor token.
6. Side-loads are summaries (`id`, `name`, `role`), not full records. Accept?
7. `Idempotency-Key` is accepted on every unsafe operation, but public and Better Auth responses
   are never stored or replayed. Accept?
8. `If-Match` only on `PATCH /tickets/{id}` (428 when missing); users, organisations and settings
   are last-write-wins in the MVP. ETag from the ticket's highest event `seq` (recommended) or
   `updated_at` as PRD section 15 says?
9. The spec lint lives in `src/rules`; the rule-builder's condition and action schemas move to
   `src/schemas/`. Accept the `repo-structure.md` change?
10. Problem `type` values are URNs (`urn:helpdesk:problem:validation_failed`) until a domain exists.
    Accept, knowing integrators will branch on them?
11. End users can read their own tickets, but the ticket record holds staff fields. Recommended: a
    customer-safe `/requests` resource in PRD section 15, built with the portal stories; `/tickets`
    stays staff-only. (A PRD change.)
12. Every custom field value goes to `free_text` (erasable), whatever its type, never to the
    unerasable `payload`. Stricter than the security finding asked. Accept?
13. Webhook deliveries are thin (IDs and changes, no record), and the MVP has no API keys for a
    receiver to fetch the record. Recommended: INT-01b adds the current record next to `data` at
    delivery time. Accept? (Update 10 Dec 2026: decision 11 and PRD PR #208 set the Standard
    Webhooks format and conversation events without message text; this question now covers ticket
    events only, and ARCH-05 revisits it in ADR 0008.)
14. The audit action allowlist lives in `@helpdesk/api-spec/events`, not `packages/domain`. Accept?
15. Are the 19 audit actions (the 9 from ADR 0007 plus 10 the PRD names) the right start?

Added by architect run 3 (ADR 0008 at `fa9f4af`), each with a recommendation in the ADR:

16. Visitor token lifetime: PRD 15 (15-minute JWT) vs CHT-02/03 (24-hour JWT). Recommended: both,
    a 24-hour visitor token rotated on resume, and a 15-minute JWT made from it. CHT-03 definition
    changes; ARCH-02b must match.
17. Five new public-list entries (widget bootstrap, widget upload and download, web form submit
    with bot check, web form suggestions with rate limit only). Confirm.
18. Two public operations stories need but the list does not name: `GET /web_form` and
    `POST /auth/verify_email`. Recommended: add both (with question 4's OAuth callback).
19. Widget key and secret: replace `widget_secret_hash` with a public `widget_key` and an
    encrypted `widget_identity_secret` (schema change with CHT-01). Accept?
20. Staff only by default: every session operation is staff-only unless marked `audience: 'all'`
    (nine are). Accept?
21. Answered 9 Dec 2026: ADM-01 moves are source `agent` with the admin as actor (PR #169).
22. Postmark does not sign inbound webhooks. Recommended: "provider signature" means what the
    adapter verifies (Postmark: long random Basic password plus IP list at G4; SES signs). Accept,
    or choose a signing provider before EML-01?
23. Operations stories need that PRD section 15 does not list (sign out other devices, password
    and 2FA, agent-app workspace basics, widget settings, transcript by email, AI intents, KB
    votes, INT and RPT rows, PRV-01 no-records export). Recommended: a PRD PR adding the rows.
24. Search: mixed list or groups (#110 question 2). Recommended: groups on screen; the contract
    serves both.
25. Person export becomes an export record of kind `person_json`. Accept?
28. Answered 10 Dec 2026 (security M1, PR #166): **B.** A chat links to an existing customer only on a
    verified identity (signed in to the portal, or the IAM-08 signed widget identity). An email typed
    in the pre-chat form never links the chat to an existing customer; an agent can merge after
    confirming. CHT-02 "Returning customer is matched" changes (PRD PR to follow); ARCH-02b designs
    how an unverified chat requester is stored.
    Follow-up answered 10 Dec 2026: email on the pre-chat form is optional, with a workspace setting
    "Require email", off by default (B). Both are in PRD PR #174 (merged). Visitor page trail
    (pages viewed before a chat): not in the MVP; a V1 story, off by default and only with the
    website's consent (Mohsin, 10 Dec 2026: A).
26. (Fix round 1, security H1) `PATCH /users/{id}` splits three ways: `PATCH /users/me` for
    everyone's own name, locale and timezone (`user.update_self`); `PATCH /users/{id}` staff only for
    customer profiles; `PATCH /users/{id}/agent_settings` for role, scope and chat capacity
    (`user.manage_agents`). Accepted (group A); PRD PR #185 merged.

27. Owner transfer and workspace deletion have no story (PRD open question; ADR 0008 Q27).
    Recommended: owner transfer in V1 with a support runbook that verifies identity and writes an
    audit row; a workspace-deletion runbook (with backup expiry) before the first paying tenant (G4).

### Live chat redesign (Mohsin, 10 Dec 2026)

**Decision:** live chat is a separate product made of conversations, not tickets. An agent can turn
a conversation into a ticket by taking the visitor's details, which creates or finds the customer
record. Chat has its own tab and inbox; a unified home dashboard shows every product on one landing
page. **All of G0 is held until live chat is redesigned** (Mohsin chose this over splitting the
gate). Consequences:

- ADR 0010, 0012 and 0013 assume "chat = ticket" and will be revised; 0009 and 0011 mostly stand.
  The ARCH-02b group A and B questions below are on hold until the revision.
- Update (10 Dec 2026, drift audit): the ARCH-02b group A and B questions below were written for
  "chat = ticket" and are **superseded, not live**: ARCH-05 revises ADR 0006 and 0008 to 0013 and the
  diagrams in `docs/architecture/`, and writes the new questions for this gate. The paragraph above
  (own tab and inbox, home dashboard) is replaced by the 3a and 3b update below.
- PRD: CHT-01 to CHT-10, sections 14 to 17, and WS-05, WS-08, IAM-08, PRV-01, PRV-02a, PRV-05,
  RPT-01, RPT-02, INT-01, INT-03, ADM-05, TEN-05, TEN-06 to be reviewed; new stories for the
  conversations inbox, "turn into ticket", the unified home dashboard, conversation reports and
  conversation retention.
- Merged groundwork built for "chat = ticket" (migration `0005_chat`, `schema/chat.ts`,
  `chat.schema.ts`, `widget.schema.ts`) is changed by a follow-up, never by editing a merged
  migration.
- Plan: research, product decisions with Mohsin, PRD PRs, screen design, ADR revision, reviews,
  then G0 is signed whole. Roles proposed: a product researcher and a product designer agent.
- Update (Mohsin, 10 Dec 2026, decision 3a): one shared inbox for conversations and tickets, with a filter by
  type, replaces the separate chat tab and inbox; conversations stay a separate object. Decision 3b: the unified home
  dashboard is dropped from the MVP (agents land in the shared inbox). All decisions:
  `docs/planning/chat-redesign-decisions.md`.

### ARCH-05: conversations (PR #219, head `e7f948e`)

Copied from the PR description on 11 Dec 2026; the master wording is at the end of each ADR. Follow-ups for P2 refinement are in the PR: the architect's "Follow-up stories" list and the review comments 7604716407 (code review), 7604739373 (QA) and 7604724770 (security), each carried into its story before that story is Ready.

#### Mohsin's answers (ARCH-05)

- R6 (11 Dec 2026): B, a browser is remembered for 24 hours from its first chat (`VISITOR_REMEMBER_DAYS` = 1). A legal read on 90 days (option A, PRV-05) is to be had before G4; O10 falls away while B stands.
- R5 (11 Dec 2026): A, an agent may link a chat to a customer while it is still going, with the standing "Not verified: don't share account details" line until the email is verified (ADR 0016 R13); CHT-02b gains that scenario before it is Ready.
- R1, R2, R3, R4, R7, R8, R9, R10, R11 (11 Dec 2026): accepted as recommended, as one block: R1 A separate Valkey with nothing on disk; R2 A recovery off; R3 A 15-minute widget pass; R4 A one default group now; R7 A any agent who can see the chat; R8 A no taking a waiting chat by hand in the MVP; R9 grouped above tickets; R10 A own chats plus the offer card only; R11 A, including chats whose copy was sent to the address.
- R12 (11 Dec 2026): A, chat stays open to anyone in Restricted mode; the admin screen says plainly that Restricted does not cover chat (one TEN-05 line in the PRD PR).
- R13 (11 Dec 2026): A, an internal note appears on other agents' screens within 2 seconds (p95); no direct emit.
- O1 to O9, O11 to O13 (11 Dec 2026): accepted as recommended, as one block: O1 A (five end reasons; 'left before answer' = pressed leave while waiting), O2 B (second figure for every unanswered end), O3 A, O4 A, O5 A, O6 A, O7 A, O8 A, O9 keep the /agent/ prefix, O11 A (conversation.link), O12 A, O13 A. O10 falls away (R6 B). PRD lines for O1, O2, O4, O6, O11, O13 go in the ARCH-05 PRD PR.
- Accept together, all 25 (11 Dec 2026): accepted as one block (ADR 0014 items 1 to 8, ADR 0015 items 1 to 7, ADR 0016 items 1 to 7, ADR 0008 W1 and W2, ADR 0009 the 20-chat watch cap). All ARCH-05 questions are now answered.

Old group B1, B3 and B4 (the merge) no longer exist: there is no merge. B2, B6, B7 are asked again unchanged (R1 to R3 below); B5 is R11; B8 is R4; B9 moves to RPT-01. The wording and options are at the end of each ADR.

**Accept together (25): a sensible default exists.**

- ADR 0014: (1) the record is a "conversation", screens say "chat"; (2) "read-only" means for callers outside the agent app; (3) a transcript note holds the public messages, not agents' private notes; (4) only a ticket made by hand gets a transcript note; (5) notes on waiting and active chats, not ended ones; (6) any agent who can see a chat can make a ticket from it, ended chats included; (7) unread counts are kept per agent on the server; (8) four points carried unchanged from ADR 0010 (two delivery paths, `access.revoked`, agents send only while connected, the stream estimate).
- ADR 0015: (1) queue and offers in the database, not the in-memory store; (2) one offer at a time for 30 seconds, holding a slot; (3) a transfer leaves the sender at once, and is refused if nobody can take it; (4) a chat can end up to 10 seconds after its limit; (5) the 2-minute reminder is shown by the agent's screen from a server time; (6) after an outage every clock starts again; (7) agents get signals only about chats they may see.
- ADR 0016: (1) a visitor is not saved as a customer until verified, confirmed or created by an agent; (2) a suggested match shows the name only until confirmed; (3) linking changes only where the chat is filed; (4) a wrong link is fixed by linking again, all audited; (5) one emailed copy per chat, plain text, public messages only, three a day per address and 30 an hour per workspace to unverified addresses, and the visitor is not told when a limit holds a copy back; (6) a reply to a copy becomes a new linked email ticket; (7) exports are narrower than erasure (no chat that only typed the address, no ticket note of a chat later unlinked).
- ADR 0008 amendment: (W1) webhook bodies keep our keys and add the standard's `timestamp`; (W2) chat webhooks carry IDs and times only.
- ADR 0009 amendment: an agent can keep up to 20 colleagues' chats open to read.

**Real choices (13), most important first.** Fix round 1 changed what R5, R6, R10, R11 and R12 mean and added R13; none is answered here. Where the security reviewer's view differs from mine, both are shown.

| # | Choice | Options | Recommended |
| --- | --- | --- | --- |
| R1 | A separate Valkey for live chat with nothing on disk (ADR 0014 Q9) | A separate (one container, about 256 MB); B shared, daily file rewrite | A. The security reviewer does not accept B |
| R2 | Socket.IO "recovery" off for the MVP (ADR 0014 Q10) | A off; B on with three protections | A |
| R3 | The widget's short pass lasts 15 minutes (ADR 0014 Q11) | A 15 minutes; B one 24-hour pass | A |
| R4 | How a new chat gets its group (ADR 0015 Q8) | A one default group; B the visitor picks a department | A now, B later |
| R5 | May an agent link a chat to a customer while it is still going? (ADR 0016 Q8) | A yes. The label stays "typed", and while the chat is open and the email is unverified the agent sees a standing line "Not verified: don't share account details" (now part of the design, ADR 0016 R13). B only after it ended: no ticket for an existing customer until the chat is over | Architect: A, because CHT-11 needs it. Security reviewer: A is safe only with that standing warning |
| R6 | How long a browser is remembered (ADR 0016 Q9). The identifier is now made only when a browser first chats, never on a page view, and its life is fixed: coming back does not extend it | A 90 days from the first chat: agents see that browser's chats of the last 90 days; needs a sentence in the widget and the privacy notice. B 24 hours from the first chat: only same-day chats show | Architect: A, with the "no consent banner" claim checked before G4 (I could not verify it). Security reviewer: B unless legal advice backs A; A for demo data only |
| R7 | Who may link a chat and edit a visitor's details (ADR 0016 Q10) | A any agent who can see it; B admins only | A |
| R8 | May an agent take a waiting chat by hand? (ADR 0015 Q9; answered 11 Dec 2026: A) | A no; B yes with a free slot | A for the MVP; B stays possible |
| R9 | Inbox order (ADR 0015 Q11; answered 11 Dec 2026) | grouped above tickets; mixed by latest activity | grouped; both work |
| R10 | "Assigned to me" scope for chats (ADR 0015 Q10) | A own chats, plus the offer card only (name, queue, first line) of a chat being offered; the conversation opens at the accept. B also their groups' waiting chats | A |
| R11 | Erasing a customer also erases unlinked chats that typed their address, or had their copy sent to it (ADR 0016 Q11) | A yes; a chat linked to someone else that only sent its copy there loses that address and nothing more. B no: only linked chats, the rest go within 90 days | Architect: A. Security reviewer: A, with the copy address included (it is) |
| R12 | What "Restricted" access mode means for chat (ADR 0016 Q12). TEN-05's story says "on any channel"; its scenarios do not cover chat | A chat stays open to anyone; the admin screen must say chat is not covered. B Restricted applies to chat: a verified identity or a typed email on an allowed domain, checked from the typed address and the lists only, never by looking up a customer; a visitor who fails sees the offline form | Architect: A, the smaller change. Security reviewer: leans B, to match "any channel" |
| R13 (new) | How fast must an internal note appear on other agents' screens? (ADR 0014 Q12, section 19). The designer asked for half a second, as for messages | A within 2 seconds: the design today, no extra cost. B within half a second: the server also signals agents directly when a note is saved; the note's text still never travels on the live connection; about half a day more in CHT-09 and one more piece of code for security review. Neither figure is proven before the P6 load test | A |

#### Open questions for Mohsin (conflicts written down, not settled)

| # | Conflict or gap | Options | Recommended |
| --- | --- | --- | --- |
| O1 | CHT-04b records "visitor left before answer"; the model has five end reasons. Fix round 1 found that a tab closed during the first wait always ends as `missed` (5 minutes comes before 10 minutes without a connection), so `visitor_left` with `answered: false` cannot happen (ADR 0015 R15) | A keep five: "visitor left before answer" is then only a visitor who pressed leave while waiting (`visitor_ended`, unanswered); a closed tab is "missed". B a sixth reason: to cover a closed tab it also needs a new, shorter timer for a waiting visitor's lost connection (one number, one tick rule), which is not designed | A (the design carries `answered` everywhere) |
| O2 | PRD section 19 "missed" = reason "missed" only. A visitor who presses leave while waiting is not counted; a visitor who closes the tab while waiting is (see O1) | A count only "missed"; B also show every unanswered end as a second figure | B; one PRD line |
| O3 | CHT-04b reads as if the chat ends as missed only if a message is left | A ends at 5 minutes either way (designed); B stays open until the form is sent or closed | A |
| O4 | CHT-09 "Colleagues' chats are not in my panel" against WS-09 "a colleague can read a chat" | A "panel" means my own pinned tabs (designer's C6); B rewrite CHT-09 | A, one line in CHT-09 |
| O5 | INT-01b body has `created_at`; Standard Webhooks suggests `timestamp` | A add `timestamp` too; B keep as is; C rename | A |
| O6 | CHT-11 gives a conversation tags; no scenario says how a tag is added | A agents tag a chat in the panel (`PATCH /conversations/{id}`); B drop tags from CHT-11 | A, one PRD line |
| O7 | CHT-11 "every message" in the transcript note | A public messages only (designed; PRV-01 exports the note); B notes too | A |
| O8 | The brief says tickets from a chat are "only by hand"; the PRD also links offline-form and email-reply tickets | A all three linked, marked by `origin` (designed); B link only hand-made ones | A |
| O9 | The design's routes are `/inbox`, `/conversations/<id>`; the approved map has them under `/agent/` | A keep the `/agent/` prefix; B drop it | settle with the design review; no ADR depends on it |
| O10 | PRV-05 "no consent banner" against a browser that has chatted being remembered for a fixed 90 days (R6 option A) | see R6 | I could not verify the legal position; the security reviewer reads the exemption as probably not covering it |
| O11 | No permission is named for linking or editing visitor details | A add `conversation.link` to the matrix; B reuse `conversation.ticket_create` | A |
| O12 | CHT-12 asks for a rating after "ended by visitor"; unanswered chats have nobody to credit | A rate only answered chats (designed); B allow, credited to nobody | A |
| O13 (new) | CHT-13 "Copies are limited per address" ends: the widget says "We couldn't send a copy this time". That tells a stranger an address has had three copies today. The security review asked that no visitor answer reveal a cap, and the design follows it (ADR 0016 R16, conflict 3) | A one neutral line for every accepted request, and the agent sees when a copy was held back (designed; one PRD line changes). B keep the PRD's sentence: the request must then check the cap itself and the leak is accepted | A |

### ARCH-02b: real-time design

From ADRs 0009 to 0013 (Fable, four runs, PR #186). 60 questions (0009: 11, 0010: 11, 0011: 9,
0012: 15, 0013: 14). Copied here after the reviews, grouped for Mohsin as for ARCH-02a (security
advisory check first). Already raised: recovery recommended off for the MVP (0009 Q2, 0010 Q7).
Fix round 1 (security M1 to M6) reworded 0009 Q2, Q3, Q11; 0010 Q6, Q7; 0013 Q5, Q6, Q8, Q13.
Code review's should-fix A (ADR 0012 line ~471, scan scope) is carried on CHT-04a (#56), not
edited in the ADR; review follow-ups are on #43, #44, #46, #53, #56, #61, #62.

Status: superseded by ARCH-05 (chat redesign); do not answer group A or B below.

Prepared by the security reviewer on 10 Dec 2026 from `origin/main` at `f1672f5` (PR #186 merged).
Sources: the "Questions Mohsin checks at G0" section at the end of each ADR; my security reviews on
PR #186 (part 1, part 2, and the re-review after fix round 1); the code review and QA comments on
the same PR.

#### Counts

- **60 questions:** ADR 0009 has 11, ADR 0010 has 11, ADR 0011 has 9, ADR 0012 has 15 and ADR 0013 has 14.
- **Group A, accept together: 50 questions.**
  - 3 are already settled by your chat identity decision (ADR 0013 questions 1, 2 and 3).
  - 2 more fit decisions you have already made: ADR 0009 question 5 (your audit IP rule applies)
    and question 9 (fits the decision to leave the visitor page trail out of the MVP).
  - 4 come with a condition from my reviews (ADR 0009 Q3 and Q7, ADR 0011 Q9, ADR 0013 Q12), and
    4 more carry a follow-up for a later story (ADR 0009 Q4 and Q5, ADR 0012 Q11, ADR 0013 Q10).
    Most of the conditions are already written into the ADRs; the exception is ADR 0009 Q7.
- **Group B, real choices: 9 decisions.** They cover 10 numbered questions, plus one decision with
  no number in the ADRs: whether reports show declines per agent (my finding L7).
- **Disagreements:** after fix round 1, the architect, the code reviewer, QA and I agree on every
  recommendation below. There is one place where I would block if the other option were chosen:
  B2, the separate realtime Valkey.
- **Google and Apple sign-in (moved to V1):** none of these 60 questions depends on that decision.
  The two ways a chat counts as verified are portal sign-in and the website's signed identity
  (IAM-08).

#### Words used here (one line each)

- **Connection:** the live link that is always open between a browser and our server, and that carries chat as it happens (a "socket").
- **Valkey:** a fast store that keeps data in memory. Today one copy runs the background jobs (email, SLA timers, webhooks); live chat also passes through it.
- **Recovery:** a feature of the chat library. When a browser drops off for less than 2 minutes, it replays the live events the browser missed.
- **Visitor token and JWT:** the two passes the chat widget holds. The token lasts 24 hours and is exchanged for a short pass (the JWT), which opens the connection and sends messages.
- **Unverified requester:** the person record made from what an anonymous visitor typed. It is never linked to an existing customer automatically.
- **Merge:** an agent links an unverified requester's chat to a real customer record.
- **Erasure and export:** deleting, or handing over, a person's data at their request (PRV-02 and PRV-01).
- **Workspace:** one of your customers' helpdesks.


#### Group B: real choices, most important first

##### B1. Merging an anonymous chat into a customer: when, and who may do it (ADR 0013 questions 5 and 8)

**The question.** An anonymous visitor types "tom@acme.com". The agent believes it is Tom and wants
to link the chat to Tom's customer record. When may the agent do it, and which agents may?

**Options for when:**
- **A. Only after the chat has ended.** While the chat is live, the panel says "Unverified" and shows none of Tom's tickets. A merge attempt says "End the chat first".
- **B. During the chat as well.** The "Unverified" label stays and Tom's tickets stay hidden until the chat ends. Messages sent after the merge are still stored under the typed name. Tom's SLA and rules apply from the moment of the merge.

**Options for who:**
- **A. Any agent who can edit customers and can see the ticket.** Agents have this right by default, and every merge is in the audit log.
- **B. Admins and owners only.**

**Recommendation:** A and A: merge only after the chat has ended, by any agent with the right. The
architect and I agree on "when"; it was my finding M4.

**Pros and cons:**
- After the chat ends (A): an impostor cannot talk an agent into a merge mid-chat and then ask "what
  address or orders do you have for me?". It is also less to build than B. The cost: a real Tom who
  chats without signing in gets his own SLA and priority only once the chat is over. Signing in to
  the portal first links him at once.
- During the chat (B): Tom's SLA applies sooner. But it is more to build, and the screen has to hide
  things the merge has just linked, which is easy to get wrong later.
- Any agent (A): in a team of 2 to 25 people, nobody waits for an admin. The audit log and the
  correction in B4 cover mistakes. More people can make a wrong merge, though, and until it is
  fixed a wrong merge puts a stranger's chat in a customer's portal and data export.
- Admins only (B): fewer wrong merges, but admins become a queue, and in a small team the admin is
  often away.

**Question 8, which goes with this one:** when no customer exists yet, a "Save as customer" button
creates one and merges in one step. It follows the same rule (only after the chat ends) and shows
the same dialog. Nothing is linked automatically, even when the typed address later proves itself.

**Conditions from my reviews, whatever you choose:**
- The merge dialog says what counts as confirmation:
  - a reply from the typed address that our email checks show really came from that address and
    belongs to this conversation (finding L9: a reply with a forged sender is not proof); or
  - a check outside the chat, such as calling back the number on record.
- What the visitor types or says in the chat never counts as confirmation.
- An agent who cannot see the ticket gets the same "not found" answer for every refusal (finding L8).

**What it changes for your customers and costs:** their own customers' details are not disclosed to
someone who only claimed a name. Linking happens a few minutes later than it could. Option A is the
cheaper one to build.

##### B2. A separate Valkey for live chat, with nothing written to disk (ADR 0010 question 6; ADR 0011 question 8 follows it)

**The question.** Today one Valkey (256 MB) runs the email, SLA and webhook jobs and writes all of
its contents to a file on disk. Live chat would pass message text and agent names through the same
Valkey. Should live chat get its own small Valkey instead, one that keeps everything in memory only?

**Options:**
- **A. A separate live-chat Valkey:** memory only, with a size cap and a password, and never backed up (recommended; a condition of my review).
- **B. One Valkey that rewrites its file daily** (the alternative in the ADR). I do not accept this one.
- **C. One Valkey with no file at all:** not offered, because email and SLA jobs waiting in the queue would vanish on every restart.

**Recommendation:** A.

**Pros and cons:**
- A:
  - One anonymous visitor who floods a chat can no longer fill the shared store and stop email, SLA
    timers and webhooks for every workspace (finding M3).
  - Chat text never lands in a file or a backup, where an erasure request could not reach it.
  - Losing this Valkey loses no message: messages live in the database, and browsers re-read them.
  - It costs one more container to run and watch, about 256 MB more memory on the Mac mini, a short
    devops story and, once hosted (G4), a second small instance with a small monthly bill.
- B: nothing new to run. But chat text sits on disk and in backups for up to a day, and a flood can
  still stop every workspace's email and SLA jobs.

Three limits come with it. Normal visitors never notice them: a send limit per chat, at most 5
connections per chat, and a cap on packet size.

**What it changes:** email and SLA keep working even when someone abuses the chat, and erasure means
what it says. The cost is one more small service.

##### B3. A story to build the merge (ADR 0013 question 7)

**The question.** The PRD has no story that builds the merge, the "Unverified" label or the
correction. Should we add one?

**Options:**
- **A. A new CHT story in P2:** merging from the chat panel and from the customer page, the "Unverified" label, "Save as customer", the correction (B4), the audit and the admin guide note (recommended, and the architect's recommendation).
- **B. Add it to CHT-09** (the agent's chat panel).
- **C. No merge in the MVP:** move it to V1.

**Recommendation:** A.

**Pros and cons:**
- A: a small, clearly bounded story with its own security review, so its tests do not get lost. It
  adds one story to P2's work and budget, and one more security review for you to approve (G2).
- B: no new story. But CHT-09 becomes large, and a privacy-sensitive feature is mixed into a
  screen-layout story, which makes review harder.
- C: less to build. But every anonymous chat stays a separate, unlinked person for ever, so a
  customer's history is scattered. Your G0 decision ("an agent can merge it after confirming who it
  is") and the PRD would also have to change.

**What it changes:** with A or B, agents can bring an anonymous chat into the customer's history once
it is confirmed. With C they cannot.

##### B4. Fixing a wrong merge by merging again (ADR 0013 question 6)

**The question.** An agent merges a chat into the wrong customer. How is it put right?

**Options:**
- **A. Merge again, into the right customer** (recommended; my finding M5; already in the ADR). The chat's ticket and its "merged into" link move together, and both steps are in the audit log. There is no way back to "unverified": if the right person is not a customer yet, the agent creates them first.
- **B. An "unmerge" button** that returns the chat to unverified, then a fresh merge.
- **C. No tool in the MVP:** we fix it by hand when asked.

**Recommendation:** A.

**Pros and cons:**
- A: one action that fixes it, and the wrong customer's portal, emails and data export no longer
  hold the stranger's chat.
- B: more states, more code and more tests, for the same result.
- C: until someone fixes it by hand, the wrong customer's data export hands a stranger's chat to
  them. Under UK GDPR that can be a personal data breach.

**What a correction cannot do:** recall emails already sent to the wrong customer. The workspace may
then have to decide whether that is a reportable breach (UK and EU GDPR give 72 hours). The admin
guide will say so and point to the audit record (finding N4).

**What it changes:** an agent's mistake is cheap to fix and stays out of data requests.

##### B5. Erasing a customer also erases anonymous chats that typed their address (ADR 0013 question 9)

**The question.** A customer asks to be erased. Do we also erase anonymous chats in which someone
typed that customer's email address, even if they were never merged?

**Options:**
- **A. Yes.** The data export, by contrast, includes only the chats that were merged into the customer (recommended; the architect and I agree).
- **B. No:** erase only the customer's own chats and the ones merged into them.
- **C. List them,** and let the admin tick which ones to erase.

**Recommendation:** A.

**Pros and cons:**
- A: the address is that customer's personal data, whoever typed it, so the erasure is complete.
  Deleting a stranger's chat discloses nothing to anyone; sending it to the customer would. The
  catch: if an impostor used the address, the impostor's chat (perhaps evidence of fraud) is erased
  too. The audit record counts these chats separately.
- B: an impostor's chat is kept, but the customer's address stays in our data after we said
  "erased". That is incomplete erasure and a complaint risk.
- C: a person decides, but it is slower, easy to get wrong and needs more screens.

**What it changes:** erasure requests are honoured in full. A workspace may lose the record of an
impostor's chat.

##### B6. Switch "recovery" off for the MVP (ADR 0009 question 2, the same decision as ADR 0010 question 7)

**The question.** Should we switch off the chat library's feature that replays missed live events
after a short drop?

**Options:**
- **A. Off** (recommended by the architect and me).
- **B. On,** with three extra protections and their tests: a replay goes only to the same kind of user that dropped off, replays are limited per IP address, and a test proves that a visitor gets no staff events.

**Recommendation:** A.

**Pros and cons:**
- A:
  - Closes the hole I found (M1): a visitor could have replayed the staff side of their own chat.
  - Stops anyone making the server do expensive replays across every workspace.
  - Means less code and fewer tests.
  - Loses no messages: the widget and the agent app already re-read missed messages from the
    database after every reconnect.
  - The costs: a one-line change to ADR 0001, typing indicators from a drop are not replayed
    (nobody notices), and a small database read on each reconnect.
- B: keeps a library feature, but it relies on our own code wrapped around the library, which has
  to be re-tested at every upgrade, and some risk remains.

**What it changes:** nothing your customers can see, and it is cheaper to build.

##### B7. The widget's short pass lasts 15 minutes (ADR 0009 question 11; this is ADR 0008 question 16)

**The question.** How long should the widget's short pass (JWT) last?

**Options:**
- **A. 15 minutes,** renewed quietly by the widget, with the 24-hour visitor token behind it (recommended by the architect and me).
- **B. One pass that lasts 24 hours.**

**Recommendation:** A.

**Pros and cons:**
- A: a stolen pass (from a shared computer, a browser extension or malware) works for at most 15
  minutes, and less once the real visitor moves to another page. The widget renews it about every
  15 minutes while a chat is open. That is a little more traffic, and the renewal code is built
  either way.
- B: simpler. But a stolen pass can read and write that chat until the visitor's next page view,
  and for a whole day if the visitor has left.

**What it changes:** nothing in normal use, and the cost is negligible.

##### B8. How a new chat gets its group (ADR 0012 question 6)

**The question.** Which group of agents is a new chat offered to? The PRD does not say.

**Options:**
- **A. A workspace setting, "chats go to this group",** applied when the chat starts. With no group set, the chat goes to any available agent (recommended).
- **B. The visitor picks a department on the pre-chat form** (for example Sales or Support), and the admin chooses which groups appear there.
- **C. No groups for chat in the MVP:** every chat goes to any available agent.

**Recommendation:** A, and B later in V1 if customers ask for it.

**Pros and cons:**
- A: simple, and enough for most teams of 2 to 25. A workspace with two teams cannot split chats by
  topic.
- B: suits workspaces with separate teams. But it is more to build, the form gets an extra field
  (which can mean fewer chats started), and it needs a rule for a department with nobody online.
- C: simplest. But a workspace where only Support should take chats cannot set that up.

Transfer to another group works with every option. Security is the same for all three: offers
still go only to agents of the right workspace and group.

**What it changes:** with A, admins choose where chats land, and visitors see no extra question.

##### B9. Showing declined and missed chat offers per agent in reports (RPT-01; my finding L7)

**The question.** Should the reporting dashboard (RPT-01, built in P6) show, for each agent, how
many chat offers they declined or let run out?

**Context.**
- The system keeps a row for every chat offer, because routing needs it.
- The PRD already says declines are "counted for reporting" (CHT-04).
- The PRD already shows some figures per agent: replies, solved tickets and first reply time.
  Admins see them, and each agent sees their own row.

**Options:**
- **A. Per agent,** shown the same way as the existing per-agent figures (admins see all, agents see their own row).
- **B. Team totals only,** per group, with no names.
- **C. No decline figures in the MVP.**

**Recommendation:** A, on three conditions:
- the raw offer rows are kept for 90 days, then only the counts;
- no per-agent idle time is reported;
- the admin guide tells workspaces to inform their agents.

**Pros and cons:**
- A: a manager can see who is missing chats, which is useful in a small team and consistent with
  the existing per-agent figures. But it is monitoring of staff, so each workspace must be open
  with its agents about it (UK GDPR transparency). A "missed" offer can also be unfair, for example
  when the agent was on a call.
- B: less intrusive, but the manager cannot act on one person's pattern.
- C: nothing to build in P6, but it contradicts CHT-04's "counted for reporting".

**Not urgent:** this can be decided when RPT-01 is refined in P6. Whatever you choose, the offer
rows need a retention period (PRV-03), and the cleanup of the event log must include the "status
changed" events.

**What it changes:** your customers get a staffing insight, and carry a small privacy duty towards
their own staff.


#### Compared with Zendesk, HubSpot and Salesforce (10 Dec 2026, at Mohsin's request)

Researched from each vendor's own documentation (Salesforce pages blocked the fetch tool, so its
column rests on search excerpts of official pages and is lower confidence). Group A, 49 numbered
questions plus B8:

- **Aligned:** ADR 0011 Q6 (widget told yes or no only, as HubSpot); ADR 0013 Q3 (one person per
  chat, as Zendesk), Q12, Q13 (`user merged` event, as Zendesk).
- **Partly aligned, ours stricter:** ADR 0009 Q3 (token swap grace; vendors expect a fresh token from
  the site); ADR 0010 Q2 (notes hidden everywhere; no vendor publishes numbering), Q8; ADR 0011 Q1
  (auto-away on by default; Zendesk ships it off, configurable 5 to 1440 min; HubSpot has none), Q2
  (no offers on disconnect; opt-in at Zendesk); ADR 0012 Q2 (always accept; Zendesk and Salesforce
  offer auto-accept, HubSpot assigns), Q4, Q5, Q13 (assignee locked while live; Zendesk and HubSpot
  allow reassigning); ADR 0013 Q1 (a typed email never links; Zendesk links it automatically, staff
  confirmed Apr 2025), Q4 (merge correctable; Zendesk's "can't be undone"), Q10.
- **Partly aligned, ours looser or different:** ADR 0012 Q3 (any agent who can see the chat may
  transfer it; Zendesk allows only the serving agent; our transfer goes first in the queue, Zendesk
  Chat sends it last), Q9, Q14.
- **Differ:** ADR 0010 Q4 (no per-message webhook; Zendesk `messaging_ticket.message_added` and
  HubSpot `conversation.newMessage` fire per message, HubSpot's including internal notes); ADR 0012
  Q8 (`chat ended` carries a reason; no vendor publishes one, so ours goes further).
- **Not comparable (internal engineering the vendors do not publish):** the other 28.

Anonymous visitors: Zendesk creates a messaging user at once and a Support user with the ticket;
HubSpot creates no contact until an email is given or an agent adds one (its chats are not tickets
by default); Salesforce creates a messaging end user per visitor, contact link empty. Full tables
and sources: `.plan/research/compare-*.md` (orchestrator's local copy).

#### Is a chat a ticket? Five vendors compared (10 Dec 2026, at Mohsin's request)

- **Every conversation is a ticket:** Freshdesk Omni (2025 upgrade turned Freshchat conversations
  into tickets), HubSpot Help Desk (new accounts since 1 Apr 2024 are steered to it; inbox SLAs
  apply only to conversations with a ticket).
- **Persistent conversation, ticket is the agents' working unit:** Zendesk Messaging (Chat retires
  31 Jan 2028).
- **Conversation first, ticket optional:** Intercom (tickets added as a second object in 2023),
  Salesforce Enhanced Chat (MessagingSession, optional case), the plain HubSpot inbox.
- **Common change:** all five move from short chat sessions to conversations the customer can come
  back to; that is not a move away from tickets. Person record for an anonymous chatter: four of
  five create one at once (Zendesk messaging user, Freshdesk "Visitor", Intercom lead, Salesforce
  messaging end user); HubSpot waits for an email.
- Full table and sources: `.plan/research/chat-models.md`. Decided by the live chat redesign (10 Dec 2026, section above).

#### Group A: accept together (50)

Accepting means taking the ADR's recommended answer. "Condition" marks something from my reviews
that goes with accepting.

##### ADR 0009: connections, rooms and who may listen

- **Q1** Staff and visitors get separate channels, so a staff-only event can never reach a visitor; an event for both sides is sent twice. Accept.
- **Q3** A replaced visitor token keeps working for 30 seconds, so a page change in the middle of a swap does not end the chat. Accept. Condition (my M2), now in the ADR: the 30 seconds can be used once per swap, and the short pass carries a generation number, so a swap also cuts off copied passes.
- **Q4** If a copied visitor token is reused, the chat ends for the real visitor too, because we cannot tell the two apart. Accept. Follow-up L5: record it as a suspected theft (a history step and a count), not just "visitor left".
- **Q5** A refused attempt by an agent to watch a chat or ticket is written to the audit log of the agent's own workspace, under the area "data". Accept "data". Your audit IP rule (kept 30 days, then deleted, no hash) applies to these rows. Follow-up: an hourly cap per agent on these rows.
- **Q6** Refusals by anonymous visitors are counted, not written to the audit log, so nobody can flood the log. Accept.
- **Q7** A quiet change of rights (a ticket moved out of an agent's scope, an agent removed from a group) can take up to 60 seconds to reach an open connection; a sign-out takes about a second. Accept, with a correction and conditions:
  - The question understates the exposure: in those 60 seconds the agent can also receive the visitor's chat messages, not only typing signals.
  - Conditions (my L1 and L3):
    - every way of ending a session cuts the connection at once: sign-out, password change or reset, "sign out other devices", and an admin ending someone's sessions;
    - role, scope and group changes do the same, so the 60 seconds covers only a lost signal;
    - this plumbing is built before the first chat story;
    - a connection is dropped after 2 re-checks in a row fail.
- **Q8** WebSocket only; a network that blocks it falls back to checking for new messages every 5 seconds. Accept.
- **Q9** No live connection for portal customers, and none for the widget before a chat starts. Accept. This fits your decision to leave the visitor page trail out of the MVP.
- **Q10** Room names gain a workspace prefix, so they differ from PRD section 16, plus a one-line change to the repo map. Accept.

##### ADR 0010: message numbering and delivery

- **Q1** The ticket is locked before the chat (as in ADR 0006), so one line of PRD section 16 changes. Accept.
- **Q2** Internal notes get no message number, so a visitor can neither see nor count them. Accept.
- **Q3** Every chat message is delivered two ways: directly for speed, and through the outbox (the guaranteed queue) as a backstop. The cost is one small background job per message. Accept.
- **Q4** Single chat lines are not sent to webhooks and Slack as "comment added"; integrators get "chat started" and "chat ended". Accept.
- **Q5** A new internal event, `access.revoked` ("disconnect these connections"), is never sent to webhooks. Accept.
- **Q8** Agents send chat messages over the live connection only, and the ticket's public reply box is disabled while a chat is live; visitors can also send through the normal API. Accept. An agent whose connection drops sees the message wait, not disappear.
- **Q9** Each message's client ID must be a random ID in the standard format (UUID); nothing has been released yet. Accept.
- **Q10** The size of the live stream rests on an estimate until the load test in P6, which includes a server restart at peak. Accept. With recovery off (B6) the stream matters less.
- **Q11** The listed differences from the PRD and ADRs 0008 and 0009 are acceptable. Accept, given your group B answers.

##### ADR 0011: who is online

- **Q1** The system sets an agent to Away after 15 idle minutes and to Offline after 10 minutes without a connection. The agent comes back only by choosing Online. Accept: chats are not offered to someone who has walked away.
- **Q2** No chat offers from the moment an agent has no connection (the PRD said after 60 seconds). Accept.
- **Q3** Deadlines are checked every 10 seconds, so "2 minutes" means 120 to 130 seconds, and a crashed server is noticed up to 90 seconds late. Accept.
- **Q4** After an outage on our side, every timer restarts, so no chat is handed away or ended because we were down. Accept.
- **Q5** A visitor who can only check for messages every 5 seconds counts as present; an agent in the same position does not. Accept.
- **Q6** The widget is told only whether anyone is available (yes or no), never how many or who. Accept.
- **Q7** Colleagues see someone connect or drop up to 10 seconds late; a status the agent chose shows within a second. Accept.
- **Q8** Who is online is kept in the live-chat Valkey; the status the agent chose is kept in the database. Accept; it follows B2.
- **Q9** The listed differences are acceptable. Accept. Condition: the "drop after 2 failed re-checks" rule from Q7 of ADR 0009, without which an online marker could outlive a database outage unchecked.

##### ADR 0012: routing chats to agents

- **Q1** The chat queue and the offers live in the main database, not in Valkey, which changes the PRD. Accept.
- **Q2** Nobody gets a chat without accepting it, even on a transfer to a named agent. Accept.
- **Q3** A transferred chat leaves the sender at once and waits, first in line, for the receiver. If nobody accepts, it is offered to the group; after 5 minutes the visitor gets the leave-a-message form. Accept. A small decision for CHT-07: today any agent who may transfer and can see the ticket can transfer a colleague's live chat, even to themselves; whether only the assigned agent may do so can be settled there.
- **Q4** An open offer holds one of the agent's chat slots for its 30 seconds. Accept.
- **Q5** Everyone is asked once before anyone is asked twice; an agent who declined is not asked again, and one who did not answer is. Accept.
- **Q7** An agent limited to their own tickets is offered their group's chats but sees no preview until they accept. Accept.
- **Q8** The "chat ended" event gains a reason (agent ended, visitor left, left unanswered, no agent), and webhooks receive it. Accept the names.
- **Q9** A new event, "chat requeued", is not sent to webhooks in the MVP; it is easy to open later and hard to withdraw. Accept.
- **Q10** Notices such as "Aisha joined the chat" are not stored as messages; the ticket history shows each change of agent. Accept.
- **Q11** A new request lets a visitor leave a chat (`POST /chat/sessions/{id}/leave`). Accept. Follow-up for CHT-04b: it falls under the per-chat visitor limit.
- **Q12** Accept and decline are normal API requests; the live connection only announces. Accept.
- **Q13** While a chat is live, its ticket's assignee changes only by accept or transfer, not from the ticket screen and not by a rule. Accept.
- **Q14** The 5 minutes count from the chat's last entry into the queue, and queue position goes by when it first started, so a transferred chat goes first. Accept.
- **Q15** The listed differences are acceptable. Accept.

##### ADR 0013: the anonymous chat visitor

- **Q1** A visitor who is not signed in always becomes a new, separate "unverified" person, even if they type an existing customer's address. The typed address is used only to email them about this chat. **Settled:** your G0 chat identity decision.
- **Q2** "Same response either way" is proven by the code doing the same work (it never reads the customer list on this path), not by timing. **Settled:** this is how your decision is tested, and it is a stronger test than timing.
- **Q3** Each anonymous chat makes its own person, so three chats are three unverified people until an agent merges them. **Settled:** it follows from your chat identity decision.
- **Q4** A merge moves the chat's ticket to the customer and changes nothing on the customer's record; the typed address is dropped. Accept.
- **Q10** Erasure is confirmed by typing the email, or the name when there is no email, and a person with a live chat cannot be erased until the chat ends. Accept. Follow-up: that block also covers the typed-address chats that B5 erases.
- **Q11** In a Restricted workspace (only allowed domains may open tickets), the pre-chat form requires an address and checks it against the allow and block lists, as the web form does; it never asks "is this a known customer". Accept.
  - This turns "Require email" on only for Restricted workspaces, which fits your decision that it is off by default.
  - A typed address is not proof, exactly as with the web form today.
  - The stricter option (only signed-in visitors may chat in a Restricted workspace) remains if you want Restricted to mean "proven people only".
- **Q12** The leave-a-message form (CHT-08) follows the web form's rule (matched by address, like email). Accept, together with the caps on mail to unproven addresses, now in the ADR (my M6).
- **Q13** A new webhook event, "user merged", carries IDs only, so an integrator can follow a merge. Accept.
- **Q14** The listed differences are acceptable. Accept.

## Demo script (Mac mini)

On the Mac mini, about 20 minutes, in this order:

1. Clean clone, `pnpm install`, `docker compose up -d`; every service reports healthy.
2. `pnpm db:migrate && pnpm db:seed:demo`; run the two-tenant leak test (`pnpm test --filter @helpdesk/db -- -t "@ARCH-01a"`): no row crosses tenants.
3. Open Grafana's "Build spend" dashboard: phase spend, per agent and model, and the budget warning alerts from INFRA-07.
4. Run a backup and a restore (INFRA-02a), and show the encrypted file under `BACKUP_DIR`.
5. Open a PR from a story branch and watch `verify`, gitleaks and CodeQL go green; run `scripts/merge-gate.sh` on a PR that is not ready and read its plain refusal.
6. Walk the design: DESIGN.md version one (decisions 14 to 27; PR #221, approved, merge waits on the bot account) and the ADRs 0002 to 0016 index in `docs/adr/`. The ARCH-04c screens are shown at G1-P0.

## Scenarios passed against planned

| Story | Planned | Passed |
| --- | --- | --- |
| INFRA-01 | 6 | 6 |
| INFRA-02a | 4 | 4 (PR #143) |
| ARCH-01a | 4 | 4 (PR #151) |
| ARCH-02c | 3 | 3 (PR #150) |
| ARCH-01b | 1 outline, 4 examples | 4 of 4 (PR #158) |
| ARCH-01c | 11 (6 scenarios, 1 outline with 5 examples) | 11 of 11 (PR #171; 56 lint and 89 integration tests) |
| ARCH-02a | 10 (5 scenarios, 1 outline with 5 examples) | 10 of 10 (PR #166; 158 unit and 9 integration tests) |
| ARCH-02b | 9 Checkable rules (design only) | 9 of 9, confirmed by QA at `094dae6` |
| ARCH-05 | Design review (ADRs 0014 to 0016) | Approved by code review, QA and security at `e7f948e` (PR #219) |
| ARCH-04a | Review criteria (design only) | All met; code review and QA approve (PR #222) |
| ARCH-04b | 4 review criteria (design only) | 4 of 4, QA at `67d06fd`: 153 rules, 35 colour tokens, every ratio recomputed (PR #221, not yet merged) |
| INFRA-07 | Story scenarios | All pass (PR #223): 85 static, 43 Prometheus checks |
| ARCH-03 | Design review | Pending: alignment to DESIGN.md version one (action #238) |
| ARCH-04c | Design review | After G0: issue #250, starts after #221 merges |
| ARCH-06 | Design review (ADR amendments) | Approved by code review and security at `2cdf94f` after one fix round (PR #258) |

## Decisions taken during step 1

- 9 Dec 2026: INFRA-02 split into INFRA-02a (infrastructure) and INFRA-02b (app images, health
  endpoints, uploads through the api, after G0); PRIV-03 banner moved to TEN-01.
- 9 Dec 2026: IAM-05 tests against the contract's named public list; ARCH-02a's list extended.
- 9 Dec 2026: TEN-02 reuses ARCH-01a's three database-level scenarios; size L to M.
- 9 Dec 2026: P0 budget option A chosen ($180, Fable cap $90); Mohsin applies it in a meta PR.
- 9 Dec 2026: the sub-agent merge guard is narrowed to command position (Mohsin, meta PR), after
  it blocked two review comments that only mentioned the merge script.
- 9 Dec 2026: the repo copy of the PRD is the only master (PR #156); the Claude Docs copy is deleted.
  The G0 decisions are in the PRD (PR #155): SEC-01 ASVS 5, SEC-03 cipher, IAM-05 public list,
  TEN-02 size M, ticket numbers increasing (gaps allowed), search through a database function.
- 9 Dec 2026: ARCH-01a and ARCH-02c review follow-ups recorded on #13, #14, #19, #20, #21, #22,
  #25, #96, #113, #117 and #141.
- 9 Dec 2026: budget option A again: P0 $320, Fable cap $130 (Mohsin). P0 was $131 of $180 and Fable
  $46 of $90; forecast P0 about $320 and Fable about $100. No stories moved to P1.
- 9 Dec 2026: the architect always runs on its own model (Fable); budget is never a reason to
  switch it to another model (Mohsin). The Fable cap in the budget gate still applies; at the cap the
  orchestrator asks Mohsin.
- 9 Dec 2026: ARCH-01c (#162) added to P0 (Mohsin, G0 question 1, option A): migrations under
  forced RLS, from ARCH-01b security finding A. Closes open risk 5 when merged.

- 11 to 13 Dec 2026: step 2 decisions D1 to D14 (`docs/planning/step2-decisions.md`), among them
  one person row with our own two-factor (D1), sessions deleted with the audit log as the trail
  (D8, D9), the admin's second-factor reset as a POST (D10), a separate recovery-code key (D12),
  user events enqueued from step 2 (D13). P0 budget raised to $1,450 (D3).
- 13 Dec 2026: while the bot account is restricted, GitHub writes run from Mohsin's account through
  the queue he runs; PRs he opened are merged with his admin override after the agents' reviews.

## Cuts

None. P0 has nothing in the PRD cut order.

## Budget used

_From the Build spend dashboard on 13 Dec 2026, plus $7.34 of architect work and about $8 of orchestrator
work the dashboard did not record (a headless run, and a session that could not publish its spend)._
P0 budget $1,450, Fable cap $800. Used: about $656 (45%); Fable about $284 (36% of its cap).

| Agent | Model | Spent |
| --- | --- | --- |
| orchestrator | Opus | $226.52 (+ about $8 unrecorded, + $2.57 Haiku) |
| architect | Fable | $205.56 (+ $7.34 unrecorded, + $12.98 Opus) |
| product-designer | Fable | $71.50 |
| security-reviewer | Opus | $30.82 |
| test-engineer | Sonnet | $27.28 |
| devops-engineer | Sonnet | $24.64 |
| code-reviewer | Sonnet | $17.68 |
| backend-dev | Sonnet | $15.21 |
| product-researcher | Sonnet | $3.75 |
| realtime-dev, frontend-dev, ai-engineer, docs-writer | mixed | $2.18 |

The orchestrator's share is about 36%, too high for a coordinator (open risk 9). The step 2 forecast is
$467 to $910, most likely $690, against about $794 left.

## Open risks

1. Architect runs overrunning their step limit (twice in step 1). Mitigation: one deliverable per
   run, Node 26 for every agent, commit after each step.
2. Better Auth may not meet per-tenant customer accounts cleanly; the fallback in ADR 0001 costs
   more build time in IAM stories.
3. The local stack must fit in 8 GB of Docker memory on the Mac mini alongside Ollama.
4. On managed Postgres (G4) migration 0001 stops if an app role holds a grant the migrator cannot
   revoke. Runbook note needed (docs-writer); never grant roles to `helpdesk_api` or
   `helpdesk_worker`.
5. Found in the ARCH-01b fix round: with a migrator that owns the tables but is not a superuser (likely
   on managed Postgres at G4), adding or validating a foreign key on a tenant table with FORCE RLS
   sees no rows, so orphan rows pass and the key is marked valid. Harmless today (empty or demo
   data). Needs an ADR 0002 amendment and a migration-template rule before G4; story to be agreed
   with Mohsin.
   Closed by ARCH-01c (#162, merged as PR #171). Remaining lint gaps (L7, L8, N1, N2) are TEN-02 (#14)
   acceptance criteria before any migration that moves tenant rows and before G4 (Mohsin, option A).
6. G4 runbook (from the ARCH-01c security review): a dedicated migrator role with no superuser and no
   `BYPASSRLS`, never the host's admin login; no `pg_read_server_files`, `pg_write_server_files` or
   `pg_execute_server_program`; a backup before any destructive down migration.
7. The `tenant_id` match inside a migration's template block has no automated check; only review
   (checklist in the migration template) catches a statement that mixes tenants (G0 question 7).
8. GitHub flagged the `portfolio101-bot` account on 11 Dec 2026, probably after 15 issues were
   created within a minute; everything it created is hidden from everyone else (PRs #221, #209, #142,
   story and action issues). Mohsin asked GitHub Support for reinstatement. GitHub writes are paused
   and queued in `.plan/pending-github/` (run.sh spaces writes 30 s apart). Since 13 Dec 2026 Mohsin
   runs that queue from his own account; merging #221 and starting ARCH-04c still wait on the bot.
9. The orchestrator's share of P0 spend is about 36%. Mitigation: briefs that point to files instead of
   pasting them, delegation of drafting (story refinement went to backend-dev), no re-reading.
10. Accepted design trade-off (decision 26): under tritanopia the closest status pairs are
    Pending and Solved (ΔE 19.5) and Open and Pending (23.0); the badge words always tell them apart.
11. The hardening v2 (PR #230) was merged before its re-review. Closed: the post-merge review's
    findings were fixed in hardening v3 and v4 (#251, #255), both merged.
12. Schedule: P0 was planned as two weeks from 8 Dec 2026. With G0 on 20 Dec, step 2 (16.5 working
    days) ends around 13 Jan 2027, about three and a half weeks late; the MVP moves from early to late
    March unless later phases go faster or scope is cut.
13. Budget: the P1 to P6 budgets ($670 in total) were set before P0's real costs, about $25 to $45 a
    story plus the orchestrator's share. At that rate P1 alone (about 32 stories) needs well over
    $1,000. The orchestrator brings Mohsin a P1 forecast and options before P1 starts.
14. Spend telemetry: only the Claude Code process that holds port 9464 publishes its spend, so a
    second session (for example the desktop app) leaves the dashboard short and stops the budget gate.
    Mitigation: one session at a time until the telemetry set-up changes (Mohsin's settings).

    Signed: Mohsin Hussain, 13 December 2026. Approved
