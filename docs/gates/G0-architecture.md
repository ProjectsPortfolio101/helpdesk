# G0: Architecture (draft)

Status: **draft, not ready to sign.** The orchestrator fills each section as the P0 step 1 stories
merge. Do not sign until this line says "ready to sign".

Gate rule: no P0 step 2 story (TEN-01, TEN-02, IAM-01, IAM-02, IAM-05, IAM-07, INFRA-02b) starts
until `docs/gates/G0-architecture-SIGNED.md` is on `main`. Target date: 20 Dec 2026.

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
Not yet answered; asked one at a time.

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
    delivery time. Accept?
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

### ARCH-02b: real-time design

From ADRs 0009 to 0013 (Fable, four runs, PR #186). 60 questions (0009: 11, 0010: 11, 0011: 9,
0012: 15, 0013: 14). Copied here after the reviews, grouped for Mohsin as for ARCH-02a (security
advisory check first). Already raised: recovery recommended off for the MVP (0009 Q2, 0010 Q7).
Fix round 1 (security M1 to M6) reworded 0009 Q2, Q3, Q11; 0010 Q6, Q7; 0013 Q5, Q6, Q8, Q13.
Code review's should-fix A (ADR 0012 line ~471, scan scope) is carried on CHT-04a (#56), not
edited in the ADR; review follow-ups are on #43, #44, #46, #53, #56, #61, #62.

## Demo script (Mac mini)

_Filled when INFRA-02a and ARCH-01a merge:_ clean clone, `pnpm install`, `pnpm stack:up`, migrate,
run the leak test, open the "Build spend" dashboard, run a backup and a restore, open a PR and watch
`verify` go green.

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

## Cuts

None. P0 has nothing in the PRD cut order.

## Budget used

_From the Grafana "Build spend" dashboard at signing time._ P0 budget $180, Fable cap $90 (option A, pending Mohsin's meta PR).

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
