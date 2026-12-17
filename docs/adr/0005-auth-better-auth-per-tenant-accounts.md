# ADR 0005: Sign-in uses Better Auth 1.7 with one account per person per workspace, isolated by RLS

- Status: Proposed. Accepted when Mohsin signs gate G0.
- Deciders: Mohsin, on the architect's recommendation. Needs security review (CLAUDE.md rule 5).
- Story: ARCH-02c (#112). Closes the "auth spike" condition in ADR 0001.
- **Amended by ARCH-06 (11 Dec 2026):** one person table (`"user"`), no `membership`, our own
  tokens and two-factor, the unverified-owner rule. Accepted by Mohsin on 11 Dec 2026 (D1 (a),
  D4 (a)); effective when the amendment merges. **D4 (a) was replaced by D30 on 14 Dec 2026**
  (PRD PR #287): the owner is held from the first sign-in and there is no 24-hour window. K11,
  K12 and their checks are corrected where they stand (corrected 15 Dec 2026). Corrected on
  13 Dec 2026 after the code and security reviews of PR #258; each correction is dated where
  it stands, and K13 (the clean-up of ended sign-in rows) is new. See "Amendment" below.
  Lines it replaces are marked **Superseded (ARCH-06)** where they stand.
- **Changed by D63 (Mohsin, 17 Dec 2026; ARCH-09), and changed again by D74 and D77 the
  same day:** D63 took the password off the sign-up form. D74 puts it back: email address
  and password on one page, then a holding page until the address is verified. D77 says
  what the link does. K14 holds the whole rule, rewritten: the link alone opens nothing.
  K5, K6, K8, K11, K12 and their checks follow.
- **Changed by D67 to D73 and D79 (Mohsin, 17 Dec 2026; ARCH-09):** the address is typed
  once, with a suggestion for the part after the `@` only (D67, D68; they replace D66);
  the holding page can send the email again and change the address, within three emails
  per address in 24 hours and three changes per sign-up, and support is for what is left
  (D79, which replaces D70; K14.6 and K14.12); the third wrong password in a row locks
  the account until its holder sets a new password (D69 and D71; K6 item 4); the link
  lives 24 hours (D72); a password has at least 8 characters, with a capital letter, a
  number and a symbol (D73, K14.2). Questions 16, 18 and 20 are answered. Question 19 was
  told to Mohsin. Question 21 is open.
- **Changed by D82 and D84 (Mohsin, 17 Dec 2026; ARCH-09):** at the limit of three emails
  the holding page says so, and its two actions answer 422 and change nothing (K14.6,
  K14.12); the page is told what it needs by `SessionResponse.verification` (K14.3);
  changing the address there asks for no password, a named exception to ASVS 5.0.0
  requirement 7.5.1 (K14.6); the sign-in form after the link, and on a signed-out
  holding page, has the address filled in (K14.13). Question 22 is answered, except two
  points that stay proposed.
- Longer than one page on purpose: the spike code is deleted, so this file carries its evidence.

## Amendment (ARCH-06, 11 Dec 2026): one person table, our own tokens and two-factor, unverified accounts

Accepted by Mohsin on 11 Dec 2026 (decisions D1 (a) and D4 (a), and defaults 1 to 14 of the step 2
plan; D4 (a) was replaced by D30 on 14 Dec 2026, corrected 15 Dec 2026); effective when this
amendment merges. Longer than a page on purpose: it is the brief for
INFRA-10, TEN-01, IAM-01, IAM-02, IAM-05 and IAM-07 and their splits. Option A of this ADR (Better
Auth 1.7.29, per-workspace rows, RLS underneath) stands. What changes is how much Better Auth
does: password sign-in, session cookies and session lookup now, social sign-in in V1. Tokens,
two-factor, deactivation and the unverified-account rule are our own code.

**What this amendment records.** The step 2 answers are numbered A1 to A9 in the architect's plan
of 11 Dec 2026; Mohsin's decisions on it are in `docs/planning/step2-decisions.md` on `plan/P0`.
The rules here are numbered K1 to K14 so that no label is used twice across the ADRs (ADR 0006
already has rules A1 to A5). The stories build from the rules, not from the plan.

| Step 2 answer | Rules here | Also in |
| --- | --- | --- |
| A1: auth tables, no `auth_user`, no `membership`, our own two-factor | K1 to K4, K7, the stop rule | |
| A2: links, credentials and sessions | K5, K6, K8 | ADR 0008 E1 |
| A4: how "deactivated" is stored | K9, K10 | ADR 0009 amendment |
| A8: unverified accounts, with decision D30 (14 Dec 2026; it replaced D4 (a); corrected 15 Dec 2026) | K11, K12 | ADR 0008 E4 |
| A9: one transaction per use case, not per request | K6 | ADR 0008 E3 |
| Not a step 2 answer: the security review of PR #258, finding 3 (13 Dec 2026) | K13 | ADR 0006 J6 |
| Not a step 2 answer: finding 1 of the security review of PR #326, answered by D63 and then by D74 and D77 (17 Dec 2026): the link alone opens nothing | K14; K5.6, K11 and K12 | ADR 0007 (the actors), ADR 0008 E4 and E5, `tenancy-sequence.md` (the second diagram) |

**Findings.** F1: migration `0003_identity.sql` already has `"user"` with `role` (checked, four
values, no default), `email`, `is_verified`, primary key `(tenant_id, id)` and
`UNIQUE (tenant_id, email)`, and says the auth tables "will reference `"user"` (tenant_id, id)"
(read in the file). F2: the spike's schema kept recovery codes as one text column `backup_codes`
and `verified` defaulted to true (read in commit `2c80ab0`, Better Auth 1.7.29). F3: the plugin
signals a wrong code by throwing, and `withTenant` rolls back on a throw, so the plugin's failure
counter would be lost (inferred from decision 4 and `packages/db/src/tenant.ts`; not run). F4:
`withTenant` refuses nesting (read in `tenant.ts`), so a transaction "opened for the current
request" breaks on the first use case that opens its own. F5: no migration defines
`app_tenant_id()`; migrations `0001` to `0014` write the expression of ADR 0002 in full (searched
`packages/db/migrations/`, 12 Dec 2026). F6: `createWorkspace` answers on the apex host
(`base: 'apex'`, ADR 0008), and the session cookie is a `__Host-` cookie with no `Domain`
(K6 item 1), so the answer to a workspace sign-up cannot set the new workspace's session
cookie (read in both ADRs, 17 Dec 2026; not run).

**Options.**

| Decision | Option | For | Against |
| --- | --- | --- | --- |
| Sign-in data (D1) | (a) Map Better Auth onto `"user"`, no `membership`, our own two-factor (chosen) | One row per person, one home for the role; recovery codes hashed one per row; a lock that survives a refused request | About 1.5 dev-days more of our own code; one more key; a rotation runbook |
| | (b) This ADR as first written: `auth_user`, `membership`, the two-factor plugin | Least code of ours | Two rows per person kept in step by hand; two homes for the role; F2 and F3 |
| | (c) Drop Better Auth now | No upgrade risk | A stack change with no spike behind it. Kept as the fallback behind the stop rule |
| Email links | Our own single-use hashed tokens (chosen) | Single use, stored hashed, sent by POST: Mohsin's G0 condition | One table and about 80 lines of ours |
| | Better Auth's verification and reset | No code of ours | Reported as opened by GET and not single use. I could not verify either against 1.7.29 (check `node_modules/better-auth/dist` once INFRA-10 installs it); the choice does not depend on it |
| Unverified owner (D30, 14 Dec 2026; replaces D4) | (b) Held at once, like customers: only the verify screen until the email is verified (chosen, D30; corrected 15 Dec 2026) | No clock and no grace number; an unverified workspace can send nothing through our mail service; the PRD scenario was changed to match (PR #287) | A new owner cannot look round the admin area before opening their mail |
| | (a) Admin area for 24 hours, nothing public until verified (chosen on 11 Dec 2026 as D4 (a); **superseded by D30**, corrected 15 Dec 2026) | A faster first look | A clock, a grace number and a second state to test; an unverified owner could invite and reply for 24 hours |
| | (c) Full use for 24 hours, public pages included (rejected; no 24-hour window under D30, corrected 15 Dec 2026) | Fastest start | Fails the G0 condition |
| What the link needs before it opens the account (D74 and D77, 17 Dec 2026; K14) | (d) The password is typed at sign-up, and the link opens the account only together with a held session of that person, or with the password in the same sign-in request (chosen by Mohsin, D74 and D77; the second proof is the orchestrator's addition, told to him the same day) | One page to sign up; straight in from the browser that signed up; nobody chooses a password twice; a click by the address holder can never make a stranger's password work | A hand-over to give the signing-up browser its session; a token field on `signIn`; the page says "verified" before the server has recorded it; a sign-up password forgotten before verifying needs support |
| | (b) The password is chosen only after the email address is verified (D63; superseded by D74) | No password exists that a stranger could have chosen; one mechanism, the shape of an accepted invitation (K10) | Two pages to sign up, with nothing to wait on between them |
| | (a) The password is typed at sign-up and typed again on the verify page (the security reviewer's first proposal) | The smallest change to the first screens | The person types the password again even in the browser that signed up |
| | (c) Any use of the link verifies, or a "Yes, this was me" button | Cheapest | Finding 1 of the security review stays open: a stranger's password would work |
| How the browser that signed up gets its session (K14.3) | A single-use hand-over token in two halves, one in the 201 body and one in a five-minute cookie, exchanged on the workspace host (chosen) | Keeps the `__Host-` session cookie and the origin rule as they are; the hand-over cannot be passed to another browser | One token purpose, one public operation and one short-lived cookie for the base domain |
| | A cookie for the whole base domain; or a cross-origin sign-in from the apex page; or no session until the person signs in | Less code, each | Every workspace host receives the cookie; or credentialed CORS and an exception to the origin rule; or D74's holding page comes only after a second form |
| Where the count of wrong passwords is kept (D71; K6 item 4) | A column on the person's row, read and written under the row lock (chosen) | No window to expire; exact when attempts arrive together; a Valkey restart forgets nothing; nothing is stored for an unknown address | Sign-ins for one person take turns, so a lease is needed to keep that out of the timing |
| | A count in Valkey, as for the waits | No migration | A count with no window never expires there, a restart forgets it, and one would be kept for every address anyone types |
| A confirmation email that is lost, expired or sent to a wrong address (D79, 17 Dec 2026; it replaces D70; K14.6) | (c) Two actions of the held session on the holding page: send the email again and change the address, within 3 emails per address in 24 hours and 3 changes per sign-up (chosen by Mohsin, D79) | Self-service for the common cases; no public operation sends mail, because only a browser whose user typed the sign-up password can ask; six marks | Two session operations, one limit counted across workspaces, one column and one audit action; whoever holds a waiting session can move the sign-up to another mailbox |
| | (b) No resend and no correction: the person contacts support, who sends a link by a command (D70, superseded) | No count of emails to design, test or explain | Every lost email cost support's time, and a person waited for a human |
| | (a) A public "send the link again", limited to three emails a day per address (D65, superseded) | Works without a session | Anyone could have mail sent to an address they only know |
| After repeated wrong passwords (D69 and D71, 17 Dec 2026; K6 item 4) | (b) The account is locked at the third wrong password in a row until its holder sets a new password; no answer says so (chosen by Mohsin, D69 and D71; the silent answer is the architect's, question 17) | Guessing at one account stops after three tries, for good; no answer tells a stranger which addresses have accounts | A stranger can lock a known address with three requests (the remedy story, before G4); an honest person who mistypes three times must reset; a locked person learns it from one email and from a sentence the page shows everyone |
| | (a) Waiting only: each try is slower, up to 30 seconds (default 6, superseded) | Nobody is ever locked out | A patient guesser never stops; the holder is slowed for as long as it goes on |
| | (c) A lock that a clock ends after 15 minutes | No reset needed | Not what D69 says; a guesser gets three more tries every quarter of an hour |
| Where the lock is kept | A column on the person's row in Postgres (chosen) | Survives a Valkey restart; under the `"user"` policy already; read by the statement sign-in already runs | One column and a migration line |
| | A flag in Valkey beside the counts | No migration | A restart or an eviction unlocks every account |
| | A table of its own | Room for a history | A second policy, a leak test and a join, for one timestamp; the audit log is the history |
| Public surfaces before the owner verifies (K12) | Refused in the `tenant-context` plugin unless the operation's public-list entry is marked (chosen, 13 Dec 2026) | Default deny: an operation nobody marked is refused, and one test generated from the contract covers every later public story | One field, one branch in the plugin and one lint rule, in TEN-01 (about a quarter of a dev-day) |
| | Each public story adds its own check (as first written) | No code in TEN-01 | A story that forgets serves an unverified workspace, and a test that uses an activated workspace does not notice |

**Superseded in this ADR.** Each line below is also marked where it stands. Nothing else changes.

| Where | Said | Now |
| --- | --- | --- |
| Decision 1 | `auth_user` has `tenant_id` and `UNIQUE (tenant_id, email)` | K1: the person table is `"user"`. The rule itself (one account per person per workspace, email never unique globally) stands |
| Decision 2 | an agent is an account plus a `membership` row | K2: the role is `"user".role`. The rest of decision 2 stands (no organisation plugin; a person at two workspaces has two accounts) |
| Decision 3 | six tables including `auth_user`, `auth_two_factor` as the plugin's table, `membership`; `DEFAULT app_tenant_id()` | K4: the table list and the expression of ADR 0002 written in full. The RLS rules of decision 3 stand |
| Decision 4 | Better Auth runs inside "the transaction opened for the current request", found through `AsyncLocalStorage` | K6: the caller's `tx`, passed through the port. No request-wide transaction. The rest of decision 4 stands (tenant from the host first; the API role is `NOSUPERUSER NOBYPASSRLS`) |
| "How SEC-03 is met", TOTP row, and "Gap against the PRD wording" | the plugin's cipher (XChaCha20-Poly1305) | K7: our own AES-256-GCM. There is no gap left against SEC-03 |
| "Where the code lives" | `schema.sql` and `schema.ts` owned by ARCH-01a; the tenant-bound database by TEN-01; `auth.ts` and its helpers by IAM-01, IAM-02; `withTenant` in `packages/services`; `requireCapability()` loads the `membership` role | INFRA-10 owns the first three; `withTenant` is `@helpdesk/db/tenant` (ADR 0002); `requireCapability()` (IAM-05) reads `"user".role` from the principal (K9) |
| "What later stories build on" | the TEN-01, IAM-01, IAM-02 and IAM-07 lines | K3, K5, K7, K9, K10 |
| Consequences, "Our glue" | three pieces, re-tested on every upgrade | Re-tested on every upgrade: the three pieces and the port (K6). We own four pieces, not three: the fourth is two-factor (K7), which does not touch Better Auth |
| Consequences, G4 | "The `secrets` list" | The cookie-signing key, the two-factor key list and `RECOVERY_CODE_KEY` (K7), all from a secrets manager |
| Fitness check 1 | the 5 spike tests ported by TEN-01 and IAM-01 to IAM-03 | INFRA-10 ports test 1 and the tripwires. The two TOTP tests exercised the plugin and are replaced by IAM-02a's row below. The two linking tests port with IAM-03 (V1) |
| Fitness check 2 | "TEN-01 must add the check" | INFRA-03 adds it |
| "Not proven by the spike" | the list | the list at the end of this amendment |
| Questions 2, 3 and 6 | as asked on 9 Dec 2026 | what 11 Dec 2026 changed is at the end of this amendment |

**Rules (K1 to K14).**

- **K1. One person table.** Better Auth's user model is mapped onto the existing `"user"` table
  (`emailVerified` maps to `is_verified`). There is no `auth_user` table.
- **K2. One home for the role.** There is no `membership` table. The role is `"user".role`
  (`end_user`, `agent`, `admin`, `owner`). A customer is `end_user`; staff is any other value.
- **K3. Better Auth never inserts a person.** Its own sign-up is switched off. Our use cases
  insert the `"user"` row: TEN-01 (signup), IAM-07 (accepting an invitation), the ordinary
  create-user use case (ADR 0016), WEB-05 later. `"user".role` has no default, so a stray insert
  fails closed.
- **K4. Auth tables.** Raw SQL, never Drizzle features. Each has
  `tenant_id uuid NOT NULL DEFAULT nullif(current_setting('app.tenant_id', true), '')::uuid`
  (the expression of ADR 0002, written in full; `app_tenant_id()` is not created, F5), primary key
  `(tenant_id, id)`, a composite foreign key `(tenant_id, user_id)` to `"user"` wherever it has a
  `user_id`, RLS enabled and forced, the exact ADR 0002 policy with `USING` and `WITH CHECK`, a
  comment on the table and on the policy, a line in `TENANT_TABLES` and a row in
  `seedTwoTenants()`.

  | Table | What it holds | Built by |
  | --- | --- | --- |
  | `auth_session` | Better Auth's sessions; the token is stored as its SHA-256 (the wrapper of this ADR). Columns beyond Better Auth's own: `last_seen_at timestamptz NULL` with no default. No `ip_address` column: INFRA-10 sets `advanced.ipAddress.disableIpTracking: true`, and the one fallback shape allowed is in K13.5. No time column defaults to `now()` (added 15 Dec 2026; the `ip_address` sentence corrected 15 Dec 2026) | INFRA-10 |
  | `auth_account` | Better Auth's credential rows (the argon2id password hash; provider links in V1) | INFRA-10 |
  | `auth_verification` | Better Auth's own scratch table. The library and V1 social sign-in need it; no MVP flow writes it | INFRA-10 |
  | `auth_token` | Our single-use tokens (K5) | INFRA-10 |
  | `"user".deactivated_at timestamptz NULL` | K9 | INFRA-10 |
  | `"user".sign_in_locked_at timestamptz NULL`, no default | Set when the account is locked at the third wrong password in a row, cleared when a new password is set (K6 item 4; added 17 Dec 2026, D69 and D71). The column carries a comment saying so. No new policy: the `"user"` policy covers it | INFRA-10 |
  | `"user".failed_sign_in_count smallint NOT NULL DEFAULT 0`, with `CHECK (failed_sign_in_count BETWEEN 0 AND 3)` | The wrong passwords in a row since the last successful sign-in or new password (K6 item 4; added 17 Dec 2026, D71). It has no time window, so it is a column and not a count in Valkey. It carries a comment saying so | INFRA-10 |
  | `"user".signup_email_changes smallint NOT NULL DEFAULT 0`, with `CHECK (signup_email_changes BETWEEN 0 AND 3)` | How often the address was changed on the holding page (K14.6; added 17 Dec 2026, D79). It carries a comment saying so | INFRA-10 |
  | `"user".verification_email_queued_at timestamptz NULL`, no default | When the last verification email was queued for this sign-up, for the person's present address; null when none was (K14.3 and K14.12; added 17 Dec 2026, D82). Every operation that queues this email sets it, in the transaction that writes the outbox row and from the injected clock. It carries a comment saying so | INFRA-10 |
  | `auth_two_factor`, `auth_recovery_code` | K7 | IAM-02a |
  | `invitation` | One row per invitation, with `token_hash`; no person exists until it is accepted (K10) | IAM-07 |

- **K5. Our own tokens.** Email verification, password reset and the pending second step of
  sign-in use `auth_token (tenant_id, id, user_id, purpose, token_hash, expires_at, used_at,
  created_at)`, `UNIQUE (tenant_id, token_hash)`. `purpose` is `email_verification` (24 hours; decided by
  Mohsin, D72, 17 Dec 2026), `password_reset` (60 minutes, PRD IAM-01),
  `two_factor_pending` (5 minutes) or `signup_handover` (5 minutes, K14.3; added
  17 Dec 2026). An invitation's
  token is `invitation.token_hash` (7 days, PRD IAM-07).
  1. A token is 32 random bytes, base64url. Only its SHA-256 (hex) is stored.
  2. It is claimed by one statement:
     `UPDATE auth_token SET used_at = $now WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > $now RETURNING user_id`.
     `$now` comes from an injected clock, never from SQL `now()`.
  3. Issuing a token deletes that person's unused tokens of the same purpose, so a newer link
     kills the older one: a retry of the email job, a second reset request, a resend or
     a change of address on the holding page (K14.6), or a
     portal sign-up after the first link has expired (K14.1).
  4. A link carries the token in the URL fragment (`#token=`); the page sends it by POST. The
     host is built from the stored `tenant.subdomain` and `APP_BASE_DOMAIN`, never from a request
     header. The verification link also carries, in the same fragment, the address it was
     sent to; that value only fills a form field and proves nothing (K14.13; added
     17 Dec 2026, D84).
  5. Better Auth's `emailVerification`, `sendResetPassword` and `requireEmailVerification` stay
     unset.
  6. **An `email_verification` token never opens an account by itself, and never sets or
     changes a password** (D77, 17 Dec 2026). It is claimed only together with a held
     session of the same person or with that person's password, by the statement of
     item 2 with `AND user_id = $userId` added, and opening its link changes nothing
     (K14.4). A request never causes a `password_reset` token for a person whose
     `is_verified` is false; only support's command does (K14.6, K14.7).
- **K6. One port, and no request-wide transaction.** `packages/services/src/identity/auth-port.ts`
  defines the port (types only). `apps/api/src/auth/auth-port.ts` implements it.
  `apps/api/src/auth/**` is the only place that imports `better-auth`.

  ```ts
  export interface AuthPort {
    checkPassword(tx: TenantTx, email: string, password: string): Promise<{ userId: string } | null>;
    setPassword(tx: TenantTx, userId: string, newPassword: string): Promise<void>;
    createSession(tx: TenantTx, userId: string, meta: { userAgent?: string }): Promise<SessionCookie>;
  }
  ```

  Every method takes the caller's `tx` and binds Better Auth's database to it for that call.
  `checkPassword` runs a dummy argon2id check for an unknown email, and the same dummy check
  for a person who has no password yet, and returns `null` for both; `setPassword` creates the
  credential row when the person has none (a new sign-up, a customer record made from an
  email, or an owner after support's command, K14.6). A fourth method needs a
  change to this ADR. **There is no transaction per request:** the `tenant-context` plugin only
  resolves the tenant ID; the session hook runs one short `withTenant` to load the principal;
  the use case opens its own `withTenant`. **A backoff delay never holds a database
  connection. One argon2id run inside a port call does** (corrected 13 Dec 2026: `checkPassword`
  and `setPassword` hash inside the caller's `tx`, so the earlier sentence "or a password hash"
  was false as the port is designed). For one IP address it is bounded by `signin_ip` (20 per IP
  address per minute, IAM-01a, through INFRA-11) and the held-request cap (IAM-01a). A flood
  from many IP addresses is not bounded by either; the first `@perf` story measures it and decides whether
  concurrent hashes need a cap (corrected 15 Dec 2026). Cost: under a flood each in-flight
  hash holds one pool connection for the length of one hash; that length is not measured.
  Follow-up: the first `@perf` story measures it and sizes the pool.
  `packages/services/src/identity/` also holds
  `issueAuthToken`, `claimAuthToken`, `revokeSessions(tx, userId, reason, audit)` (K8) and
  `findActivePrincipal`, and
  `findValidAuthToken(tx, hash, purpose, now)`, which IAM-02a adds: it reads a token without
  claiming it (the pending second step survives a wrong code and is claimed on success).
  Each auth table is written from one repository file (added 15 Dec 2026): `auth_token` from
  `auth-token.repository.ts`, `auth_two_factor` and `auth_recovery_code` from
  `two-factor.repository.ts`. A use case that needs a delete calls that file's function
  (`deleteAuthTokensForUser`, `deleteSecondFactor`); the clean-up job of K13 does too.

  **The session cookie, and what a full backoff answers** (added 17 Dec 2026, IAM-01a: the
  story proposed three values and no ADR held them).
  1. **Name and attributes.** The session cookie is `__Host-helpdesk-session`, with `Secure`,
     `HttpOnly`, `SameSite=Lax`, `Path=/` and no `Domain`. The name and the attributes are
     constants in `apps/api/src/auth/`, and no setting weakens them (ADR 0008 E8.2, which
     ARCH-08 adds and which names the CSRF cookie `__Host-helpdesk-csrf`).
     `SessionCookie.name` is that constant,
     not a name read back from Better Auth. The handler writes `Set-Cookie` itself from the
     `SessionCookie` the use case returns (ADR 0008 E1), and the session hook reads this
     name only, so the name on the wire is ours whatever Better Auth calls the cookie
     inside. I could not verify whether Better Auth 1.7 puts a prefix of its own before a
     custom cookie name when secure cookies are on: its cookie documentation, read on
     17 Dec 2026, does not say. The check row reads the exact name from the response
     header, so it fails if that happens.
  2. **`Max-Age` is the absolute limit for the person's role**, in whole seconds, from the
     constants of IAM-01a's session-lifetime rule in `packages/domain/src/auth/`: 604800
     (7 days) for staff and 7776000 (90 days) for a customer today. No `Expires`. The cookie
     is set when the session is created and never sent again to extend it: the idle limit
     is the server's, read from the row on every request (K8 rule 3). So the browser never
     holds the cookie longer than a session can live, and a person who closes the browser
     is still signed in when they return, until the idle limit passes.
     **Only `signOut` clears it** (added 17 Dec 2026, code review of PR #326, finding 6):
     a `Set-Cookie` with the same name and attributes, an empty value and `Max-Age=0`. No
     other response clears it, a 401 included, so the 401 for a dead cookie or another
     workspace's cookie is the same as the 401 for no cookie (ADR 0008 E2 row 2). A dead
     cookie left in the browser opens nothing; the next sign-in overwrites it.
  3. **What limits sign-in attempts** (rewritten 17 Dec 2026, D71: the waits per account
     are gone, because an account now locks at its third wrong password, item 4; the
     waits per IP address stay).
     - **Per IP address: the waits, counted when an attempt arrives.** IAM-01a's schedule
       (PRD IAM-01: attempt 6 waits 1 s, then doubling up to 30 s) is counted per
       workspace and IP address over 15 minutes, beside `signin_ip` (20 per IP address
       per minute, INFRA-11). Before the delay and before the password is read, one
       atomic step in Valkey reads that count, works out the place this attempt would
       take (the count plus one) and its delay, and does exactly one of two things. When
       the delay is above zero and three requests are already waiting on that IP
       address's key, it adds nothing, and the request answers 429 `rate_limited` with
       `Retry-After` set to the delay it would have waited, in whole seconds and never
       under 1 (not INFRA-11's formula, which here could say 15 minutes). Otherwise it
       adds the attempt to the count and, when the delay is above zero, to the waiting
       requests, and the request waits that delay, holding no database connection. An
       attempt takes its own entry out of the count only once its transaction has
       committed a session or a pending second step; a wrong password, a right password
       that is refused (K9, item 4) and a failed transaction stay counted. A waiting
       place has its own expiry, so a process that dies leaves none taken for good. An
       email address with no account is counted and delayed like any other. (Counting on
       arrival is from the security review of PR #326, findings 2 and 4: counted after
       the check, attempts sent together all read the same low count.)
     - **Per account: one sign-in at a time.** After the wait and before its transaction,
       the handler takes a lease in Valkey for the workspace and the SHA-256 of the
       email address in lower case (`SET` with `NX` and a 30-second expiry), and gives it
       back when the request ends. If the lease is taken, the request answers 429
       `rate_limited` with `Retry-After: 1`; no password is checked for it and it is not
       audited (ADR 0007 section 3). The lease is the same for an address with no
       account. It exists because attempts for one person take turns in Postgres
       (item 4): without it, attempts sent together would take longer for a real person
       than for an unknown address, and each would hold a pool connection while it
       waited. **It is not what holds the lock at three:** if Valkey loses a lease, or
       all its data, the count is still exact (item 4).

     G4: the first step touches two keys of one workspace at once; on a clustered Valkey
     they must share a hash slot. I could not verify whether INFRA-11's
     `buildRateLimitKey` writes a hash tag; IAM-01a checks it and says so in its PR.

  4. **The lock: the third wrong password in a row locks the account until its holder
     sets a new password** (decided by Mohsin, D69 and D71, 17 Dec 2026; D71 replaces
     the ten in 15 minutes proposed here before). "In a row" has no time window: a
     successful sign-in or a new password starts the count again, and nothing else does
     (the orchestrator's reading, told to Mohsin the same day). The number is one
     constant, `SIGN_IN_LOCK_AT = 3`, in `packages/domain/src/auth/`.

     1. **Where the count and the lock live.** Two columns on the person's row (K4;
        INFRA-10's migration): `"user".failed_sign_in_count`, a `smallint NOT NULL
        DEFAULT 0` checked to lie between 0 and 3, and `"user".sign_in_locked_at
        timestamptz NULL` with no default. They are in Postgres because a count with no
        window never expires: a Valkey restart ends no lock and forgets no wrong
        password. They are on the person's row, so the `"user"` policy of ADR 0002
        already keeps them to one workspace. Neither is ever on the wire: no schema in
        `packages/api-spec` gains a field. **An address with no account has no row, so
        nothing is stored for it**, however often it is tried, and it gets the generic
        answer for ever (rule 3).
     2. **What `signIn` does**, after the steps of item 3, in its one transaction and in
        this order: `lockPersonForSignIn` (K8.4), which returns the row and holds it
        `FOR NO KEY UPDATE`, so sign-ins for one person take turns and each sees what the
        one before it committed; then `AuthPort.checkPassword`, **called exactly once for
        every attempt, whatever the row says**, so a locked, a deactivated and an unknown
        person each cost one hash. Then:
        - **A session or a pending second step is created only when all three hold:**
          `checkPassword` returned the person, `deactivated_at` is null and
          `sign_in_locked_at` is null. The same transaction sets `failed_sign_in_count`
          to 0 when it is above 0.
        - **Every other attempt gets the generic failure** (the 401 of rule 3) and a
          `session.failed` row. **The right password of a locked person is refused
          exactly as a wrong one is.**
        - **A wrong password is counted** when the row exists and its `deactivated_at`
          and `sign_in_locked_at` are null:
          `UPDATE "user" SET failed_sign_in_count = failed_sign_in_count + 1, sign_in_locked_at = CASE WHEN failed_sign_in_count + 1 >= $lockAt THEN $now END WHERE id = $1 RETURNING sign_in_locked_at`.
          When the value that comes back is set, the same transaction writes the
          `sign_in.locked` audit row and, for a person whose `is_verified` is true, one
          `auth.sign_in_failures_noticed` outbox row (rule 7). So one lock has one audit
          row and at most one email.

        **Attempts sent together cannot pass the third.** The row lock puts them in an
        order, so the fourth reads the `sign_in_locked_at` that the third set and is
        refused whatever its password. This holds in Postgres alone, with Valkey empty
        or away.
     3. **No answer says that an account is locked, or that it exists.** A locked person
        gets the 401 any wrong password gets, with the same headers, at every attempt
        and for as long as the lock lasts. An address with no account and a deactivated
        person get that same answer throughout, and neither is ever locked (there is no
        row to lock, or no way in to protect). The person learns of the lock from the
        email (rule 7) and from the page. **After three failed tries, counted by the
        sign-in page itself in its own memory, the page shows everyone: "After three
        wrong passwords, an account is locked. Reset your password to sign in."**, with
        the link, whether or not an account exists. (The wording was told to Mohsin on
        17 Dec 2026 and he did not object; he has not decided it.) The page reads no
        field of a response to decide this. One difference is left and is accepted: a
        wrong password for an unlocked account does one update more than the same attempt
        for an unknown address, and the third also two inserts, at most three times per
        lock; sign-in has no response-time floor. Options: (a) the generic answer always,
        and the page's own count (chosen); (b) a "locked" answer for real accounts only,
        which tells a stranger which addresses have accounts, for as long as the lock
        lasts; (c) a "locked" answer for every address after three failures, which needs
        a lasting record for each address a stranger types, a table anyone can fill.
        Cost of (a): the page shows its sentence also to people whose account is not
        locked, for example after three tries at an address that has no account.
     4. **A new password ends the lock, and only that does.** One function,
        `setPersonPassword(tx, userId, newPassword, audit)` in
        `packages/services/src/identity/`, is the only caller of `AuthPort.setPassword`
        (a source test). Its caller already holds `lockPersonForCredentialChange`
        (K8.4), or has just inserted the person. It sets the password, then runs
        `UPDATE "user" SET sign_in_locked_at = NULL WHERE id = $1 AND sign_in_locked_at IS NOT NULL RETURNING id`,
        writes the `sign_in.unlocked` audit row with the `audit` actor when a row comes
        back, sets `failed_sign_in_count` to 0 when it is above 0, and returns
        `{ unlocked }`. So the lock and the count end in the transaction that changes
        the password, in every use case that sets one:

        | Use case | Why it may end a lock |
        | --- | --- |
        | `confirmPasswordReset` (IAM-01b) | The way out D69 names: the link went to the holder's mailbox |
        | `acceptInvitation`, for an existing person (K10) | An admin's invitation and the invitee's mailbox; every earlier credential is deleted |
        | `changePassword` (WEB-04) | **It counts.** The person holds a live session, which a lock does not end, and gives the current password; the password strangers were guessing no longer exists |
        | `createWorkspace` and `signUp` (K14.1) | The first password. A portal sign-up for an existing record replaces a password that somebody else may have typed and been locked on |

        No count is kept in Valkey for an account, so nothing is deleted there.
        **Nothing else ends a lock:** no clock, no successful second step, no verified
        email address, no admin operation in the MVP. An admin helps by telling the
        person to use "Forgot password". For an owner who has
        not verified, support's command removes the password and the lock together
        (K14.6). **A lock ends no session**, and the session hook, the second-step use
        cases and `findActivePrincipal` do not read the column: a person signed in, or
        past the password step, before the lock goes on working.
     5. **Per account, never per IP address.** The lock is decided from the account's
        own count alone, for staff and customers alike, in one workspace: the same address
        at another workspace is another row and another count. The count per IP
        address delays and never locks, so one sender trying a password or two on each
        of many accounts is `signin_ip`'s job and locks nobody. The second-step lock
        (15 minutes after five wrong codes, K7) is unchanged and separate.
     6. **A stranger cannot block the way out.** Both reset operations treat a locked
        person exactly as any verified person: neither reads the two columns before
        `setPersonPassword`. `reset_email` (IAM-01b: 3 per workspace and address per
        hour, `report` mode; links live 60 minutes) gains one requirement: **a request
        over the limit is not counted**, so requests that send nothing cannot keep the
        limit full. A `confirmPasswordReset` that commits also empties that
        address's `reset_email` count, after its commit and with no transaction open. So
        the holder has a live, unused reset link in the mailbox, whoever asked for it,
        or can ask for one and get it. If emptying the count fails, the wait is at most
        one hour. `reset_email` is keyed on the exact address in lower case, never on
        the counting key of K14.12. The orchestrator
        confirmed on 17 Dec 2026 that INFRA-11 (#328) counts only the requests it
        allows; IAM-01b's check below proves it.
        **Known limit:** a newer reset link kills the older one (K5.3), so a stranger
        can replace the link the holder is about to use, at most three times an hour;
        each replacement arrives in the same mailbox, and the newest email always
        works.
     7. **One email per lock.** `auth.sign_in_failures_noticed { user_id }` keeps its
        name and payload (ADR 0006 J1, unchanged) and now means "this account was
        locked": it is written only by the transaction that sets the lock, at the third
        wrong password, and only for a person whose address is verified (rule 2;
        K14.5), and the 15-minute notice flag in Valkey is not built. The email says that the
        account was locked after repeated failed sign-ins and that nobody got in, and
        links to the workspace's reset page, built as K5.4 says. It carries no token,
        no IP address and no device. **A second lock needs a new password first**, which
        only the holder can set, so a stranger alone causes one such email and no
        more, however long they go on.
     8. **Which story builds what.** INFRA-10: the two columns, and `lockPersonForSignIn`
        returning them. TEN-01: `setPersonPassword`, as the only caller of
        `AuthPort.setPassword`. TEN-01 also adds the `verification_token` branch of
        `signIn` (K14.4). The order is IAM-01a, IAM-05, TEN-01, IAM-01b.
        IAM-01a: the two steps of item 3, and `signIn` with its
        three conditions; it counts no wrong password, sets no lock and builds no
        notice. **IAM-01b switches the lock on**, in the one change that also ships the
        way out: the counting statement of rule 2, the clearing in `setPersonPassword`,
        both audit actions, the lock email, and the `reset_email` requirement (accepted
        by the orchestrator, 17 Dec 2026). So no build has a lock without a reset.
        Between the two stories a build limits guesses per IP address only; both are in
        P0. **Nothing is shown over the internet before IAM-01b has merged, whatever
        else is ready.** IAM-07 and WEB-04 call `setPersonPassword` from the start.

     **Known limit** (rewritten 17 Dec 2026, D71; first added after the security review
     of PR #326, finding 3). A stranger who knows an address can lock its account with
     three requests. It shows no data, opens nothing and ends no open session. A
     stranger who keeps going can lock the account again after a reset and before the
     holder has signed in, so a person who is not already signed in can be kept out for
     as long as it goes on. A session opened in between lasts. OWASP ASVS 5.0.0 requirement 6.1.1 asks that the defence against a
     lock-out made on purpose be written down; this paragraph is that record, and the
     defence is not built yet. For an IP address the older sharing still holds: people
     behind one office address share its count and its three waiting places, so
     mistyped passwords there can slow every new sign-in from that office at that
     workspace (security review, round 2, finding 5); that never locks anyone. **The
     remedy is a follow-up story due before G4, "Strangers cannot hold up a real
     person":** a browser that has signed in to the account before is not locked out
     by others. It covers the first sign-in after a reset, and the one-at-a-time lease,
     which a stranger's attempts can also hold. It is not designed here.

  Forecast: items 1 to 3 prevent a cookie that outlives its session or loses `__Host-`,
  and a client told to come back at a time the backoff does not mean; all three are cheap
  to change, and a new cookie name signs everyone out once. Item 4 prevents unlimited
  guessing at one account's password: three guesses, then none until the mailbox holder
  acts. Cost of changing it later: the number is cheap (one constant and the column's
  check); the columns are cheap before G4 and a migration after; a "locked" answer in
  place of the page's own count (rule 3) is a screen change and a new decision. Cost
  now: two columns, one `UPDATE` for each wrong password, two audit actions, and
  IAM-01b grows by about half a day while IAM-01a loses its notice and its waits per
  account. **Cost in operations:** a locked
  person who cannot reach their mailbox has no way in; that is the same person a
  forgotten password already stops. No cost in money. Nothing here rests on one process
  or a local path: the counts are in Valkey and the lock is a row, so G4 is not
  affected. Revisit item 2 if Mohsin wants a closed browser to sign a person out
  (question 10), and item 4 when real people are locked out by their own mistakes
  (question 16) or by strangers before the remedy story ships.
- **K7. Two-factor is our own code and tables** (IAM-02a). The Better Auth two-factor plugin is
  not enabled. `auth_two_factor`: the secret under AES-256-GCM from `node:crypto`, a key version,
  `verified` default false, `last_used_step`, `failed_count`, `locked_until`.
  **The IV and what the ciphertext is bound to** (added 13 Dec 2026, security review of
  PR #258, finding 4). The IV (the value that must never repeat under one key) is 12 fresh
  random bytes from `crypto.randomBytes(12)` for every encryption, never a counter and never
  derived from the row. `secret_enc` stores IV, ciphertext and the 16-byte authentication tag
  together, in that order. The additional authenticated data (bytes that are not secret but
  must match for decryption to succeed) is the UTF-8 text
  `<tenant_id>:<user_id>:<key_version>`, with both UUIDs in lower case and the version in
  decimal, so a ciphertext copied to another person's row, another workspace or another key
  version fails to decrypt. The key rotation run (IAM-02b) decrypts with the old version and
  encrypts again with a new IV and the new version in the bound text. A decryption failure is
  an error that refuses the code; it is never treated as "no second factor".
  `auth_recovery_code`: one row per code, a keyed hash (HMAC-SHA-256 under `RECOVERY_CODE_KEY`),
  `key_version`, `used_at`. `RECOVERY_CODE_KEY` is a separate key that is never rotated in
  normal operation (D12, 13 Dec 2026): a keyed hash cannot be re-hashed when the two-factor key
  list rotates. `key_version` is kept (always 1), so a later change is possible by
  regenerating the codes. The code check is RFC 6238
  with `node:crypto`; no new dependency. `last_used_step` makes a code single use (PRD IAM-02,
  "A code cannot be used twice"). Five wrong codes lock the second step for 15 minutes (PRD
  IAM-02), and the counter is committed although the request is refused. The two-factor key list (`TWO_FACTOR_KEYS`), the recovery-code key and the cookie-signing key are
  three separate settings; `config/env.ts` refuses to start if any two-factor key equals the
  cookie-signing key, or if `RECOVERY_CODE_KEY` equals the cookie-signing key or any two-factor
  key.
- **K8. Ending sessions.** `revokeSessions(tx, userId, reason, audit: { actor, request })` is a
  plain `DELETE FROM auth_session WHERE user_id = $1` returning the count, run after the
  function has taken the person lock itself (rule 4; added 15 Dec 2026). `audit` carries who
  ended the sessions and from where: the `actor` and `request` values of `recordAuditEvent`
  (ADR 0007 section 3), passed through unchanged (corrected 13 Dec 2026, code review of
  PR #258, finding 1; the three-argument form could not name the actor). `request` is
  required: the request's IP address and user agent, or an explicit `null` from a caller that
  has no HTTP request (corrected 15 Dec 2026, IAM-01a: an optional field let a caller inside a
  request lose both without an error). Only code under `apps/worker/**` writes that `null`;
  in `apps/api` one helper builds the value (ADR 0007 section 3; added 15 Dec 2026). It is
  safe because the cookie cache is off (decision 5) and no secondary storage is set, so every
  request reads the row. Rules 1 to 3 make it the one way a session ends (corrected
  13 Dec 2026 with decision D9; under D8 the audit log is the only record of an ended
  session); rule 4 is the lock rule (corrected 15 Dec 2026: this line counted three rules
  above a list of four):
  1. **Every ending is audited.** Every `revokeSessions` call writes one `session.revoked` row
     in the same transaction, with the details `reason` (the fixed code its caller passed:
     `password_reset`, `role_changed`, `deactivated`, `two_factor_reset`,
     `two_factor_enabled`, `recovery_codes_regenerated`, `admin`, `invitation_accepted`,
     `email_verified`, `verification_reissued` or `signup_email_changed` (the last three
     added 17 Dec 2026, K14.4 and K14.6); the list, with the stories, is in ADR 0007's amendment) and `sessions_revoked` (the count
     deleted). The row's
     target is the person whose sessions ended (`target_type: 'user'`, `target_id: userId`).
     **Its actor, IP address and user agent are those of `audit`, which every caller passes:
     the same actor and request as the row of the action that caused the ending.** An admin
     who deactivates Aisha is the actor and Aisha is the target; a person who confirms their
     own second factor is both. For a password reset, where nobody is signed in, the actor is
     the person whose password was reset, as `user` (D29, 14 Dec 2026; corrected 15 Dec 2026):
     the link went to their address. The function reads nothing from an
     ambient request context (K6), and `audit` is required, so a call without it does not
     compile. The parameter and the write arrive together, in the story that adds the write
     (IAM-01a by its refinement, once INFRA-12's `recordAuditEvent` exists); until then the
     function is INFRA-10's delete, with no production caller. The row is
     written inside the function, so no caller can leave it out; the action that caused the
     ending (`password.reset`, `user.role_changed`, `user.deactivated`, `two_factor.reset`)
     keeps its own row. A sign-out ends one session, not all of them: `signOut` runs
     `DELETE FROM auth_session WHERE id = $sessionId` in its use case (plain SQL; no fourth
     port method) and writes the same row with `reason: signed_out` and `sessions_revoked: 1`,
     the person as actor and target, and the request's IP address and user agent.
  2. **Replace, never a partial delete.** There is no "all but this one". "Keep this device
     signed in" (after two-factor enrolment is confirmed, after recovery codes are
     regenerated) is `revokeSessions`, then `AuthPort.createSession` in the same transaction,
     and the handler sets the new cookie. Every other device is signed out.
     **A new session ends the one the browser presented** (added 17 Dec 2026, security
     review of PR #326, finding 6: a copy of the older cookie kept working after its
     holder signed in again). It applies to every use case that creates a session on a
     public operation: `signIn`, the two second-step use cases, `startSignUpSession` (K14.3)
     and `acceptInvitation`. (`verifyEmail` was the fifth until D77, 17 Dec 2026: it is
     now a session operation, and replaces its own session by the paragraph above.) The
     handler passes the ID of the live session that the request's
     cookie names at this workspace, found with the session hook's own lookup; a dead
     cookie or another workspace's cookie names none. **These five operations are the one
     exception to ADR 0008 section 5** ("a public operation never reads the session
     cookie"; added 17 Dec 2026, code review finding 2 and security review finding 6 of
     PR #326): the cookie is read only to find the session to end, never to let anyone
     in, and it changes no answer. In the transaction that creates the
     new session, the use case deletes that one session by its ID, as `signOut` does
     (rule 1: plain SQL, no person lock), and writes one `session.revoked` row with reason
     `signed_out` and `sessions_revoked: 1`. The row's target is the person the old
     session belonged to; its actor is the person who has just signed in, who may be
     someone else on a shared computer. If the delete removes no row, because
     `revokeSessions` already ended it in this transaction, no row is written. A refused
     sign-in ends nothing. This delete and `signOut` are the only two that end one session
     by its ID; everything else goes through `revokeSessions`. Cost: one lookup and one
     delete per sign-in that arrives with a cookie. Cheap to change.
  3. **An expiry deletes the row and writes nothing.** The session hook treats a session past
     its idle or absolute limit as no session (401) and deletes it; no audit row is written, so
     the access log (PRV-04) cannot show "session expired". Mohsin accepted this (D9);
     recording it would be a new audit action and a new decision. Idle time is counted from
     `coalesce(last_seen_at, created_at)` (added 15 Dec 2026): `last_seen_at` is NULL until
     the session is first presented (K4).
  4. **A sign-in and a credential change for one person never overlap** (added 15 Dec 2026,
     from the security consult of 14 Dec 2026). Two functions in
     `packages/services/src/identity/principal.repository.ts`; no other code locks a `"user"`
     row for these purposes.
     - `lockPersonForSignIn(tx, { email } | { userId })`:
       `SELECT id, role, is_verified, deactivated_at, sign_in_locked_at, failed_sign_in_count FROM "user" WHERE ... FOR NO KEY UPDATE`
       (`signIn` decides from this row, K6 item 4. **The lock mode changed on
       17 Dec 2026, D71, from `FOR KEY SHARE`:** the count of wrong passwords is on the
       row, so each sign-in for a person must see the one before it, and the `UPDATE`
       that counts must not have to raise a weaker lock, which could deadlock against a
       credential change). Every use case that creates a session
       from a credential calls it **before the credential is read**: `signIn` before
       `checkPassword`; the two second-step use cases after the pending token is found and
       before the second factor is read. An unknown email locks nothing and goes on to the
       dummy hash.
     - `lockPersonForCredentialChange(tx, { email } | { userId })`:
       `SELECT id, role, is_verified, deactivated_at, sign_in_locked_at, failed_sign_in_count FROM "user" WHERE ... FOR UPDATE`
       (the same columns as the sign-in lock; `is_verified` added 17 Dec 2026, code review finding 6 and security review
       finding 5 of PR #326: `verifyEmail` and `confirmPasswordReset` check it under the
       lock, from this row and from no earlier read). Every use case that
       changes a credential or ends all of a person's sessions calls it before its first
       write for that person. The list (corrected 15 Dec 2026, security review:
       `changePassword` and erasure were missing, and `signOut` was not ruled out):
       `confirmPasswordReset`; `verifyEmail`, and a `signIn` that carries
       `verification_token`, which takes it after the sign-in lock, and only once the
       password is right and the row says `is_verified` false (K14.4; both end the
       person's sessions when they verify); `changePassword` (WEB-04; the same use case serves staff,
       whichever story gives them the screen); `acceptInvitation` (K10); `deactivateUser`; a
       role change; `resetTwoFactor` (the target); `confirmTwoFactor`;
       `regenerateRecoveryCodes`; `endUserSessions`; `resendVerificationEmail` and
       `changeSignUpEmail` (TEN-01; added 17 Dec 2026, D79, K14.6); erasure (PRV-02a: the transaction
       that removes the person's credentials and sessions); and `reissueVerificationLink`
       (INFRA-33; added 17 Dec 2026, D70: it deletes the person's tokens and may change
       the address, K14.6). **`signOut` is not on the list:**
       it deletes one session by its ID and changes no credential (rule 1), so it takes no
       lock.
     - **`signIn` raises its own lock** (added 17 Dec 2026, security review of PR #326,
       round 4, finding 1). A `signIn` that carries `verification_token` holds
       `FOR NO KEY UPDATE` on the row and then takes `FOR UPDATE` on it. That is safe
       because a credential change that is waiting holds nothing on the row, and because
       no use case writes a row that refers to a person before it takes that person's
       lock. If Postgres ever cancels one of the two, the whole transaction is undone and
       the link stays unused. This is a reading of Postgres's row locking, not a run:
       check (m) of the row "The link opens the account" settles it in TEN-01, and if
       (m) cannot pass, TEN-01 stops and reports.
     - **The list cannot fall behind** (added 15 Dec 2026, security review). `revokeSessions`
       calls `lockPersonForCredentialChange(tx, { userId })` as its first statement. A row
       lock the transaction already holds is taken again without a wait, so the use cases
       above pay one statement and nothing else, and a use case nobody listed still locks
       before its sessions are deleted. This is the backstop, not the rule: each use case
       still takes the lock itself, first, because its own writes (the new password, the
       role) must come after the lock, and because of the lock order below.

     `FOR UPDATE` must be written out: a plain `UPDATE` of `role` or `deactivated_at` takes
     the weaker `FOR NO KEY UPDATE`, which does not wait for `FOR KEY SHARE`. Sign-ins for
     one person wait for each other (corrected 17 Dec 2026, D71; the lease of K6 item 3
     keeps that wait out of an answer's timing); sign-ins for different people never
     do. A credential change waits for the sign-ins in flight and then
     deletes their sessions. A sign-in that waited reads the password and the second factor
     after the change committed: `withTenant` opens every transaction at `READ COMMITTED`,
     written into the `BEGIN` (ADR 0002 decision 4), so each statement sees what was
     committed before it began (corrected 15 Dec 2026: this relied on the database default,
     which a managed Postgres at G4 may set stricter).

     **One lock order, for every use case** (corrected 15 Dec 2026, security review; it read
     "one person row per transaction, taken before any ticket or conversation lock"):
     (1) `invitation` rows, in `id` order when a use case takes more than one (added
     15 Dec 2026; K9), (2) the one `"user"` row, (3) tickets and conversations, which keep
     their own order among themselves (ADR 0014 R12 and R13: the conversation row first). A
     use case that needs fewer starts further down the list and never goes back
     up; no use case locks two `"user"` rows. Four use cases hold invitation rows and a
     person together: `acceptInvitation` (K10), `deactivateUser` and a role change (K9), and
     erasure (D17). An `auth_token` row claimed first (`startSignUpSession`,
     `confirmPasswordReset`) is outside this order; the worst case is one aborted request,
     and the link works again (added 17 Dec 2026, security review of PR #326).
     Postgres ends a deadlock by aborting one transaction (`40P01`), so a breach of the order
     costs a failed request and no data; the order is what keeps it from happening. Cost: one
     statement per sign-in; a credential change waits at most one password hash. Cheap to
     change.
- **K9. Deactivated.** `"user".deactivated_at`; `active` on the wire is `deactivated_at IS NULL`.
  IAM-07 deactivates by setting the column and calling `revokeSessions` in the same transaction.
  One repository function, `findActivePrincipal(tx, userId)`, is used by the session hook, by
  sign-in and by the socket handshake (ADR 0009); it returns nothing for a deactivated person.
  No principal means 401 with the same body as "no cookie". `can()` is never called, and the
  capability matrix has no "deactivated" input. Sign-in for a deactivated person gives the
  generic failure; a reset request sends nothing. The role, group memberships and tickets are
  kept.
  **Open invitations go with the person** (added 15 Dec 2026, security review).
  `deactivateUser` and a role change revoke, in the same transaction, every open invitation
  to the person's address, in two statements (corrected 15 Dec 2026, security review: it was
  one `UPDATE`, which locks its rows in no stated order). The first locks the rows in `id`
  order:
  `SELECT id FROM invitation WHERE email = $email AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > $now ORDER BY id FOR UPDATE`.
  The second ends the rows it returned, and is skipped when it returned none:
  `UPDATE invitation SET revoked_at = $now WHERE id = ANY($ids) RETURNING id`,
  with one `invitation.revoked` audit row for each, the admin as actor (ADR 0007). The row's
  `reason` is `person_deactivated` from `deactivateUser` and `role_changed` from a role change
  (added 15 Dec 2026; the four codes are listed in ADR 0007's amendment). PRD section 14
  allows one open invitation per address, so the first statement normally locks one row or
  none; the order is stated so that the rule does not depend on that. Without the revoke, a
  link sent before the removal lets the removed person reactivate themselves with the
  invitation's role (K10). Order (K8.4): the use case reads the person's address with a plain
  `SELECT`, runs these two statements, and only then calls `lockPersonForCredentialChange`.
  `invitation.email` is stored in lower case, as `"user".email` is (migration `0003`:
  `CHECK (email = lower(email))`); IAM-07's migration carries the same check. Two MVP use
  cases change `"user".email`: `changeSignUpEmail` and `reissueVerificationLink`, each for
  an owner who has not verified, in a workspace that holds nobody else and no invitation
  (K14.6; D68 and D79). No use case changes the address of a verified
  person; the story that adds one (IAM-11, D76; what it needs is in the follow-ups) joins
  the K8.4 list and reads the address again under the lock.
- **K10. Invitations** (corrected 15 Dec 2026: the lock, the two deletes and a fixed order).
  An account is created when an invitation is accepted, not when it is sent. An invitation
  accepted by a deactivated person, or by an existing customer, updates that person's row and
  leaves no credential made before it: role set, `deactivated_at` cleared, `is_verified` set,
  a new password, every other `auth_account` row deleted, sessions ended (`revokeSessions`,
  reason `invitation_accepted`), the two-factor rows and every recovery code deleted, and
  every `auth_token` row of the person deleted, used or not (verification, reset, pending
  second step). The security reviewer confirmed inviting an existing customer on 14 Dec 2026,
  with the lock and the two deletes (security consult, question 3). The order is fixed:
  1. Before the transaction: the name and the password policy, so a refused password never
     burns a link.
  2. **Claim**, one statement:
     `UPDATE invitation SET accepted_at = $now WHERE token_hash = $1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > $now RETURNING id, email, role, group_id`.
     No row: one read of the link's state, and nothing else runs (corrected 15 Dec 2026,
     security review: "422, and nothing else runs" forbade the read the messages need):
     `SELECT accepted_at IS NOT NULL AS accepted, expires_at <= $now AS expired FROM invitation WHERE token_hash = $1`.
     `accepted`: 422 "This invite has already been used". Otherwise `expired`: 422 "This
     invite has expired". Anything else, a revoked link or no row at all: 422 "not valid"
     (IAM-07 words it). Nothing is written and nothing else is returned: no email, role,
     group or name. Only the holder of the 256-bit link can ask, so the three answers tell a
     guesser nothing. The claim comes first because the invitation is the only place the
     address is known, and its row lock makes two accepts of one link take turns.
  3. **Lock the person:** `lockPersonForCredentialChange(tx, { email })` (K8.4).
  4. **A row came back:** a row whose role is `owner`, or an active staff row, is refused
     409, and the refusal **ends the invitation** (corrected 15 Dec 2026, security review; it
     read "the transaction rolls back, claim included", which left the link live):
     `UPDATE invitation SET accepted_at = NULL, revoked_at = $now WHERE id = $id`, one
     `invitation.revoked` audit row with the actor the `invitation.accepted` row would have
     had (ADR 0007 section 1) and `reason` `acceptance_refused` (added 15 Dec 2026), and the
     transaction **commits**. Nothing of the person is
     changed. The use case returns the refusal as a value and the handler answers 409: a
     throw would make `withTenant` roll back (F3) and hand the link back. Otherwise the
     changes above, the deletes last.
  5. **No row came back:**
     `INSERT INTO "user" (...) ON CONFLICT (tenant_id, email) DO NOTHING RETURNING id`. A row
     back: it is ours and nobody else can see or lock it; continue as a new person, with
     nothing to delete. No row back: another transaction committed the same address while the
     insert waited on the unique index; run step 3 once more, which now finds the row, and
     take step 4. A second miss is 409, and the invitation is ended and committed as in
     step 4, with actor `anonymous` because no person was found (corrected 15 Dec 2026).

  **Every 409 from this use case ends the invitation** (added 15 Dec 2026). A 422 (step 2)
  and a refused password (step 1) write nothing.

  When no person exists there is nothing to lock: `UNIQUE (tenant_id, email)` is the guard,
  and `ON CONFLICT DO NOTHING` turns it from an error that aborts the transaction into a wait
  followed by the existing-row path. Deactivation, a role change and erasure also hold
  `invitation` rows and a `"user"` row together (K9, D17); all four take the invitation rows
  first, which is the one lock order of K8.4 (corrected 15 Dec 2026: this sentence said that
  no other use case held both and that the order could not deadlock).
- **K11. Unverified accounts are held** (D30, 14 Dec 2026; the normal path again since
  D74 and D77, 17 Dec 2026, which end D63's "an unverified person has no password and
  cannot sign in"). An unverified owner or customer gets a session in two ways: the
  sign-up hand-over (K14.3) and a sign-in with the right password (K14.5); a change of
  address on the holding page replaces it with another (K14.6). These sessions
  are held until the address is verified, and verification ends them and creates a new
  one (K14, the second invariant). **No use case makes a verified person unverified
  again:** `is_verified` is never cleared. That includes a change of email address
  (IAM-11, D76): the address changes only when the link sent to the new address is used,
  so the new address is proven at the moment it becomes the address (corrected
  17 Dec 2026: this rule said such a change would make a signed-in person unverified).
  `SessionUser` gains `email_verified`. A pure rule,
  `isHeldForVerification({ isVerified })` in `packages/domain/src/auth/`, says whether
  the session is held: it is true for every person whose `isVerified` is false, whatever the
  role. An invited agent or admin is never in that state, because acceptance sets
  `is_verified`. It takes no clock, no role and no creation time. A held session gets 403
  `email_verification_required` on every session operation except those the contract marks
  `allowed_while_unverified`: `getSession`, `signOut`, `verifyEmail`,
  `resendVerificationEmail` and `changeSignUpEmail` (five; the last two since D79,
  17 Dec 2026, K14.6; ADR 0008 E4.1). For a
  held session `getSession` answers 200 with `email_verified: false` and sets the CSRF
  cookie (ADR 0008 E8.2), and `signOut` ends the session with its `session.revoked` row
  (K8 rule 1). Default deny: a
  new operation is held unless marked. The hold is not for session operations only: on an
  optional-session operation a held session counts as no session, and the `/staff` socket
  refuses a held person (ADR 0008 E4.3, ADR 0009; corrected 13 Dec 2026). The ARCH-02c review asked for `requireEmailVerification`.
  The hold gives the same protection, and the PRD scenario "Unverified owner is held at
  verification" tests it end to end. The option stays unset (K5.5); the security reviewer
  confirms on the TEN-01 PR that the hold protects equally.
- **K12. Who is held, and when (D30, 14 Dec 2026; it replaced D4 (a); corrected 15 Dec 2026).**

  | Who | Rule |
  | --- | --- |
  | Owner, email not verified | **Held at once, from the first request of any session** (D30; the normal path again since D74 and D77, 17 Dec 2026). The owner has a password from sign-up and gets a session by the hand-over or by signing in (K14.3, K14.5); only the five operations marked `allowed_while_unverified` answer (K11), and the only screen is the holding page, which can send the email again and change the address (D79, K14.6). No clock is involved. **A held owner cannot enrol a second factor:** the enrolment operations are not marked `allowed_while_unverified`, and the hold answers before the two-factor gate (ADR 0008 E3). Verification gives the owner a new session (K14.4); the owner is then staff with no second factor, so only the operations marked `allowed_without_two_factor` answer until they enrol (ADR 0008 E4.2) |
  | The owner's workspace | **Nothing public works until the owner's email is verified**: help centre, web form, widget and inbound email. `tenant.activated_at` (the global table) is set when the owner verifies, by `activate_tenant()`, and is returned by the host lookup, `resolve_tenant_by_subdomain(text)`. **Default deny** (corrected 13 Dec 2026; "each public surface checks it" and "each later public story adds its check" are superseded): the `tenant-context` plugin refuses, by the rules "Nothing public before activation" below. TEN-01 builds the column, the five tenant functions (below), the mark and the refusal |
  | Customer (`end_user`) | Held at once, by the same rule. How a customer's browser gets its session at sign-up is WEB-05's to choose (K14.1, question 21) |
  | Invited agent or admin | Never held: the invitation token proves the mailbox, and acceptance sets `is_verified` (K10) |

**Nothing public before activation (K12, TEN-01; corrected 13 Dec 2026, code review of PR #258,
finding 5).** The hold on a workspace is default deny, like the two holds on a session (ADR
0008 E4): a public operation nobody marked is refused, so no later story can forget a check.

1. **The refusal.** For a request on a workspace host whose `activated_at` is null, the
   `tenant-context` plugin lets a `session` operation through and refuses every other
   operation (`public`, with or without `session: 'optional'`, and `visitor_token`: every
   operation on the named public list) unless its public-list entry is marked
   `allowed_before_activation`. The answer is the 404 of an unknown host, byte for byte (ADR
   0008 E2 row 1): that answer does not say that the workspace exists. The workspace's
   existence is still not a secret: the marked operations of item 2 answer on its host
   (corrected 17 Dec 2026, a note in the security review of PR #326). The plugin already holds
   `activated_at` from the host lookup, so the refusal costs no query.
2. **The mark** is a field on the entry in `publicOperations` (ADR 0008 section 5), so it is
   under security review. Marked, exactly six (**the number decided by Mohsin, D60 and
   D70, 17 Dec 2026; one name changed the same day with D74 and D77, told to Mohsin,
   question 19**): `signIn`, `verifySignInTwoFactor`, `verifySignInRecoveryCode`,
   `startSignUpSession`, `requestPasswordReset`, `confirmPasswordReset`.
   `startSignUpSession` (K14.3) takes the place of `verifyEmail`, which is now a session
   operation (K14.4). Rule 1 lets every session operation through, so `verifyEmail`,
   `getSession` and `signOut` need no mark here; the hold of K11 decides what a held
   session may call. The six are what the owner needs to get in
   and verify (corrected 15 Dec 2026, D30: there is no 24-hour window); none
   shows a customer anything. **What each does before activation** (rewritten
   17 Dec 2026, D74 and D77): the workspace then holds one person, the owner, who has a
   password and has not verified. `startSignUpSession` and `signIn` give that owner a
   held session, and `signIn` with the link's token verifies (K14.4).
   `requestPasswordReset` answers its 202 and sends nothing (K14.7).
   `confirmPasswordReset` does work only with the link support sends (K14.6). The two
   second-step operations can only refuse, because no pending second step can exist;
   they stay marked as the cushion D60 chose. The spec lint compares the set of marked operations with this
   list, name by name, and fails on any difference: a mark added, removed or moved to another
   operation. Changing the list is a change to this ADR (corrected 15 Dec 2026, security
   review: the lint counted the marks, and a count lets a swap through).
   **Why six, not eight or four,** is in question 7 (decided by Mohsin, D60).
   `inspectInvitation` and `acceptInvitation` are not marked. The two second-step marks let
   nobody past a hold: a second step that succeeded would create the session `signIn`
   creates, and K11 holds that session. Removing the two later is a decision and a story
   change: this list, and the lines of TEN-01 and IAM-02a that name it.
   `verifySignInRecoveryCode` enters the contract with IAM-02a. **Until then it is the lint's one named exception** (corrected 17 Dec 2026,
   security review finding 5 and code review finding 3 of PR #326: the exception had no
   end, and TEN-01's refinement had widened it to any listed name). A constant in the lint
   holds that one name. Any other listed name with no entry in `publicOperations` fails
   the lint, so a lost `startSignUpSession` entry breaks the build instead of leaving new
   owners without a session. The exception itself fails once an entry for that name exists, so IAM-02a removes
   it in the change that adds the entry, and the entry must carry the mark. In TEN-01 five
   of the six names have an entry. **Whatever the count:** if
   `inspectInvitation` and `acceptInvitation` are ever marked, IAM-07's invite creation
   refuses in a workspace whose `activated_at` is null, with its own check and its own test,
   because the mark would then let an invitation created too early be accepted into an
   unverified workspace.
3. **Outside the plugin's reach.** Operations with `base: 'apex'` or `base: 'root'` are not
   on a workspace host, so there is nothing to refuse: `createWorkspace` and the health checks.
   One of them finds a workspace another way: `receiveInboundEmail` (apex) takes it from the
   recipient's address. Its use case treats a workspace whose `activated_at` is null exactly
   as an unknown address. **This one check is not default deny by construction**; it is one
   named row below, in a lane that is always security-reviewed
   (`apps/api/src/routes/inbound/**`).
4. **Sockets.** A `/visitor` socket needs a JWT from `bootstrapWidget`, which rule 1 refuses,
   and `activated_at` is never cleared, so no visitor credential exists for an inactive
   workspace. The `/staff` socket is a session surface and is not refused by this rule.

**The tenant functions (K12, TEN-01).** From TEN-01 the app roles no longer read or write the
global `tenant` table directly (the G0 condition on ADR 0002 question 1); five `SECURITY DEFINER`
functions do it, each with `EXECUTE` revoked from PUBLIC and granted to the named roles only,
`SET search_path = pg_catalog, pg_temp` (the temporary schema named, and last) and the
table written as `public.tenant` in its body (corrected 13 Dec 2026, security review of
PR #258, finding 2). ADR 0002 ("The `tenant` table is reached only through five functions")
holds the full rule.

| Function | Returns, and what it refuses | Granted to |
| --- | --- | --- |
| `resolve_tenant_by_subdomain(text)` | `(id, activated_at)`: the host lookup | api, worker |
| `current_tenant()` | `(id, subdomain, activated_at)` for `app.tenant_id`; raises when the setting is unset. The email job builds every link host from it (K5.4) | api, worker |
| `register_tenant(uuid, text)` | Inserts the registry row at signup; refuses a duplicate subdomain, and refuses when `$1` differs from `app.tenant_id` | api |
| `activate_tenant()` | No argument: sets `activated_at` for the tenant in `app.tenant_id`, once, only while it is null | api |
| `list_tenants()` | `SETOF uuid`, for `forEachTenant` (ADR 0006 J6) | worker |

- **K13. Ended sign-in rows are deleted by a clean-up job** (added 13 Dec 2026, security
  review of PR #258, finding 3). K8.3 deletes an expired session only when its cookie comes
  back; a session on a lost device, a used or expired token and an ended invitation are never
  touched again. Those rows hold a user agent, token hashes and an invitee's email address, and
  with no rule they are kept for good. One system job, `auth-cleanup`, on `SYSTEM_JOBS`, runs
  once a day through `forEachTenant` (ADR 0006 J6): one `withTenant` per workspace, as
  `helpdesk_worker`, calling one use case, `purgeEndedSignInRows(tx, now)` in
  `packages/services/src/identity/`. It deletes:

  | Table | A row is deleted when | Kept after that |
  | --- | --- | --- |
  | `auth_session` | it is past its idle or absolute limit for its owner's role, by the same rule and the same constants the session hook uses (IAM-01a's session-lifetime rule in `packages/domain/src/auth/`), with idle time counted from `coalesce(last_seen_at, created_at)` in both (added 15 Dec 2026; `last_seen_at` is NULL until the session is first presented, K4); one statement that joins `"user"` for the role | not at all: gone at the first run after the limit |
  | `auth_token` | `used_at` is set, or `expires_at` has passed | not at all |
  | `invitation` | it was accepted, revoked or has expired | **30 days** after `accepted_at`, `revoked_at` or `expires_at`, whichever ended it (**decided by Mohsin, D15, 13 Dec 2026**; corrected 15 Dec 2026). Until then the Team page can show what became of it, and a used link still answers "already been used" (IAM-07); after it the link answers "not valid" |

  1. `now` is the injected clock, never SQL `now()`. The job is safe to run twice.
  2. **It is silent, like an expiry (K8.3, D9):** no audit row, no outbox event, no socket
     kick. An expired session already opens nothing; the job only removes the row.
  3. An open invitation and an unused, unexpired token are never deleted by it.
  4. `auth_verification` (K4) is not covered: no MVP flow writes it. The V1 story that first
     writes it adds it to this job.
  5. **A session row holds no IP address** (corrected 15 Dec 2026, to agree with K4).
     `AuthPort.createSession` takes none (K6), INFRA-10 sets
     `advanced.ipAddress.disableIpTracking: true` in the Better Auth options, and
     `auth_session` has no `ip_address` column. The address of a sign-in is in the audit row
     only, and is blanked at 30 days (ADR 0007). **One fallback, and only one:** if proof P1
     cannot pass without the column, its only allowed shape is
     `ip_address text NULL CHECK (ip_address IS NULL)` (INFRA-10): the column exists and can
     never hold a value. Any other shape is a change to this ADR. The option is in Better
     Auth's options reference (better-auth.com, read 15 Dec 2026), which says it also turns
     off the library's built-in HTTP rate limiter; nothing here relies on that limiter (the
     limits are INFRA-11's, K6). I could not verify either point against 1.7.29 itself, which
     is not installed yet: P1 and the two check rows below settle them in INFRA-10.
  6. The job's story grants `helpdesk_worker` `SELECT` and `DELETE` on the three tables where
     INFRA-10's and IAM-07's migrations did not.

  Options: one daily system job (chosen; the retention job of PRV-03 has the same shape, and
  the rows are small); delete on the next write to the same table (no job, but a workspace
  nobody signs in to keeps its rows for good); `pg_cron` (a stack change, and it would need a
  role that crosses workspaces). Owner: IAM-09 (#291). Recommended: beside
  PRV-03 in P6; **it must merge before G4**, when real personal data first arrives. Until then
  the data is demo data (CLAUDE.md rule 7).
- **K14. Sign-up takes the password, and the link alone opens nothing** (decided by Mohsin,
  D74 and D77, 17 Dec 2026; they replace D63, "the password is chosen only after the email
  address is verified"). Email address and password are typed on one sign-up page, and the
  person then waits on a holding page until the address is verified. A verification link
  proves who holds the mailbox. It cannot prove who typed the password at sign-up (finding 1
  of the security review of PR #326). So the link is never enough: **an account opens only
  when proof of the mailbox and proof of the sign-up password arrive in one transaction.**
  The rule covers workspace sign-up (`createWorkspace`, TEN-01) and, as far as item 1
  settles it, the customer portal account (`signUp`, WEB-05). It is longer than the other
  rules on purpose: it is the brief for TEN-01, IAM-01a, IAM-01b and WEB-05.

  **Two invariants** (they replace "a person whose `is_verified` is false has no
  password", which D74 ended).

  - **`is_verified` is set by one function, with both proofs present.**
    `markEmailVerified(tx, userId, audit)` in `packages/services/src/identity/` runs
    `UPDATE "user" SET is_verified = true WHERE id = $1 AND is_verified = false RETURNING role`.
    When a row comes back it calls `activateTenant(tx)` for an `owner` (ADR 0002 item 4)
    and writes the `email.verified` audit row and the `user.updated` outbox row
    (`changed_fields: ['is_verified']`). A source test keeps it the only caller of
    `activateTenant` and, with `acceptInvitation` (K10), the only code that sets
    `is_verified`. Three use cases call it:

    | Use case | Proof of the mailbox | Proof of the password |
    | --- | --- | --- |
    | `verifyEmail` (item 4): the browser that signed up | The link's token | A held session of that same person. Only the sign-up hand-over (item 3) and a sign-in with the right password (item 5) create one |
    | `signIn` with `verification_token` (item 4): any other browser | The link's token | The password, checked in that same request |
    | `confirmPasswordReset` (item 7) | A reset token, which only support's command issues for an unverified person (item 6) | None is needed: it replaces the password, whoever typed it, and ends every session |

  - **A held session never becomes a full one.** Each of the three ends every session the
    person has (`revokeSessions`, K8), and the first two then create one new session, in
    the browser that brought both proofs. Every other browser signs in again.

  **No migration beyond K4's** (read in migration `0003_identity.sql`: `"user"` has no
  password column): the password is a row in `auth_account`. A person can still be without
  one, as a customer record made from an inbound email is, or an owner after support's
  command (item 6). INFRA-10 proves the two ends of the port for such a person (K6):
  `checkPassword` returns `null` after the dummy hash, and `setPassword` creates the row.

  1. **Sign-up writes a person, a password and one link.** `CreateWorkspaceRequest` keeps
     `owner_password` and `SignUpRequest` keeps `password` (both read in
     `packages/api-spec/src/schemas/auth.schema.ts`). Before any transaction: the schema
     (400), then the password rule and the breached-password list (item 2: 422, and nothing
     is created).
     - `createWorkspace`, in one `withTenant`: `register_tenant`, the `tenant_settings` row,
       the `"user"` row (`role = 'owner'`, `is_verified = false`), `setPersonPassword`
       (K6 item 4), the starter pack, the `workspace.created` audit row, the outbox rows
       `user.created` and `auth.email_verification_requested`, and one `signup_handover`
       token (item 3). It answers 201 `WorkspaceResponse`, which gains `handover_token`,
       and sets no session cookie (item 3 says why). **The
       sign-up queues its confirmation email here, once, and only when the address has a
       place left** (item 12): otherwise the use case writes no
       `auth.email_verification_requested` row and the 201 is the same. With a place,
       the same transaction sets `verification_email_queued_at`; without one it stays
       null, and that is how the holding page knows (item 3). No public
       operation queues another; the two actions of the holding page can (item 6, D79).

       **The email address is typed once, and the page may suggest a correction for the
       part after the `@`** (decided by Mohsin, D67 and D68, 17 Dec 2026; they replace
       D66, the second field).
       1. The format is checked by the schema (`Email`, `z.email().max(254)`, read in
          `auth.schema.ts`), and by the page before it sends. The page trims the field and
          sends the trimmed value; the address is stored in lower case (migration `0003`).
       2. When the part after the `@` is not on a short fixed list of common mail domains
          and differs from one of them by a letter or two, the page shows "Did you mean
          gmail.com?". Accepting it replaces the part after the `@` and nothing else. The
          page never suggests anything for the name before the `@`.
       3. The suggestion never blocks: the form sends whatever is in the field. The list
          ships with the page (`apps/web`; TEN-01 fixes its entries), and no request
          carries the address before the form is submitted. No outside service is
          called: the email verification tool of D67 comes in V1 (D68).
       4. The holding page (item 3) shows the address the link was sent to, read from
          `getSession` and never from its URL, and the support contact (item 8). Its
          two actions are in item 6.

       **Known limit** (rewritten 17 Dec 2026, D79). An address that exists and belongs
       to someone else is not caught. Its holder receives at most three emails in
       24 hours (item 12) and can open nothing with them by themselves, because they do
       not have the password (item 4). The person who signed up changes the address on
       the holding page (item 6).
     - **The portal account (`signUp`, WEB-05, phase P4).** Settled here, and binding on
       WEB-05:
       1. `signUp` answers 202 with no body and the same headers whatever it finds, cookies
          included, after the response-time floor of `requestPasswordReset` (500 ms from
          the start of the request, through the injected `sleep`, with no transaction open
          while it waits; IAM-01b). **Its answer may depend on the access mode and on the
          workspace's allow and block lists (PRD TEN-05), never on whether a person with
          that address exists** (security review finding 3 and code review finding 7 of
          PR #326). A known customer whose address the lists do not allow gets the refusal
          a stranger gets.
       2. What it writes, in access mode Open:

          | The address at this workspace | Written | Email sent to the address |
          | --- | --- | --- |
          | Unknown | One `"user"` row (`role = 'end_user'`, `is_verified = false`, the typed name), by `INSERT ... ON CONFLICT (tenant_id, email) DO NOTHING` (the race rule of K10 step 5), `setPersonPassword`, and the outbox row `user.created` | The verification link (one `auth.email_verification_requested` outbox row) |
          | A person whose role is `end_user` and whose `is_verified` is false: an earlier sign-up never finished, or a customer record with no account yet | **Only the password** (`setPersonPassword`), after `lockPersonForCredentialChange` and `revokeSessions` (reason `signed_up_again`) have ended any held session. The typed name is dropped: a stranger must not rename a customer the staff already know | The verification link; issuing it kills the older link (K5.3) |
          | A verified person (a customer with an account, or staff) | Nothing | The "you already have an account" email with a link to the sign-in page (PRD WEB-05, unchanged) |
          | A deactivated person (K9), or any other unverified person | Nothing is written | Nothing is sent |

       3. **Whose password stands: that of the sign-up whose link is live.** `signUp` has
          two `subject` rules of ADR 0008 E2, in `report` mode, keyed as `signup_email` is
          (item 12): 1 per workspace and address in the life of a link (24 hours, K5), and
          3 per address in 24 hours across all workspaces (both numbers proposed; WEB-05's
          refinement puts them to Mohsin). Every request that passes validation is counted.
          A request over either limit writes nothing, queues nothing and answers the same
          202 after the same floor. So while a link lives, a second sign-up changes
          nothing: the first one's password, link and held sessions stand. Once the link
          has expired, a new sign-up replaces all three, with nobody's help. A stranger's
          password on a customer's record opens nothing: the customer has the link and not
          the password, the stranger the password and not the link.
       4. **Left to WEB-05, as a product choice (question 21): how the browser that signed
          up gets its proof.** If `signUp` set a session cookie for a new address and not
          for a known one, or if the page signed in with the typed password after the 202,
          whoever sends a sign-up could tell whether the address already had an account.
          The options and the recommendation are in question 21. **Whichever option is
          chosen, nothing stored about a person is shown before they verify.** Until
          WEB-05 ships, no unverified
          customer has a password, so IAM-01a builds one sign-in rule for every role
          (item 5).

       **Known limit:** a stranger who signs up first with someone's address holds that
       address's portal sign-up for a day at a time: the holder's own sign-up sends
       nothing while the stranger's link lives. It opens nothing for the stranger. Who
       helps a business's own customer is WEB-05's to settle; INFRA-33 is for owners
       only.

  2. **The password rule** (decided by Mohsin, D73, 17 Dec 2026; it replaces "at least 12
     characters"). One pure function, `checkPasswordPolicy(password)` in
     `packages/domain/src/auth/password-policy.ts`, is called by every use case that sets a
     password (`createWorkspace`, `signUp`, `confirmPasswordReset`, `acceptInvitation`,
     `changePassword`) before its transaction, and by every page that asks for a new
     password, so the API and the page cannot disagree. A password passes when all five
     hold. The patterns carry the `u` flag.

     | Rule | Exactly |
     | --- | --- |
     | Length | 8 to 128, counted as JavaScript counts a string (`password.length`), on the page and in the API alike |
     | A capital letter | At least one character that matches `\p{Lu}`, so `É` counts as `E` does |
     | A number | At least one character that matches `\p{Nd}` |
     | A symbol | At least one character that is neither a letter, a combining mark nor a number: `[^\p{L}\p{M}\p{N}]`. A space counts, and so does an emoji |
     | Not breached | Not on the bundled breached-password list (PRD TEN-01), compared without regard to case: the list is kept in lower case and the typed password is put in lower case for the comparison only. The list is built only from breached passwords that would pass the other four rules once case is ignored (8 to 128 characters, with a letter, a number and a symbol), at least 3,000 of them, the most common first. `Password1!` is refused; the check fails if the list lacks it |

     No lower-case letter is required. The password is used as typed: not trimmed, not
     changed in case and not normalised. `NewPassword` in `packages/api-spec` becomes
     `z.string().min(1).max(128)`, so only a password over 128 is a 400. Every other
     failure is a 422 `unprocessable` on the password field: code `password_policy` with
     one message for the first four rules (proposed: "Use at least 8 characters, with a
     capital letter, a number and a symbol"; the PRD change words it), or code
     `breached_password`, "Choose a different password". A password that existed before
     this rule still signs in: `signIn` checks no rule.

     **A named exception to PRD SEC-01.** OWASP ASVS 5.0.0 requirement 6.2.5 (Level 1;
     read in the ASVS repository, tag `v5.0.0`, on 17 Dec 2026) says there must be no
     requirement for upper-case letters, numbers or special characters. D73 requires all
     three. 6.2.4 and 6.2.12 (common and breached passwords) are met once the list is
     built that way (TEN-01). The exception is
     Mohsin's, and the PRD change records it beside SEC-01 (follow-ups).
  3. **The browser that signed up gets a held session, by a hand-over** (finding F6,
     17 Dec 2026: `createWorkspace` answers on the apex host, and the session cookie is a
     `__Host-` cookie of the workspace host, K6 item 1, so that answer cannot set it).
     1. `createWorkspace` issues one `signup_handover` token in its transaction (K5:
        5 minutes, single use, only its hash stored). **The token has two halves**, each
        32 random bytes in base64url. One is returned once, as `handover_token` in the 201
        body. The other is set by the same response as a cookie,
        `__Secure-helpdesk-signup`, with `Domain=<the host name in APP_BASE_DOMAIN,
        without a port>; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=300`. The stored hash is the SHA-256 of
        `<body half>.<cookie half>`. The cookie is not a session and no other operation
        reads it.
     2. The sign-up page goes to
        `https://<subdomain>.<APP_BASE_DOMAIN>/check-email#handover=<token>`. That page
        copies the token into memory, removes the fragment from the address bar and the
        history (`history.replaceState`), and sends `startSignUpSession`:
        `POST /auth/sign_up/session`, public, protection `rate_limit`, marked
        `allowed_before_activation` (K12), body `{ handover_token }`.
     3. The handler joins the body half and the cookie half; a request without the cookie
        is the 422 below, and every answer of this operation clears the cookie. The use
        case, in one `withTenant`: claims the token (the statement of K5.2); no
        row back is the 422 "This link is no longer valid."; `lockPersonForSignIn(tx,
        { userId })` (K8.4), whose row must have `is_verified` false and `deactivated_at`
        null, or the use case throws and the answer is the same 422;
        `AuthPort.createSession`; the `session.created` audit row (method `sign_up`). It
        answers 200 `SessionResponse` and sets the session cookie (K6), ending any session
        the browser presented (K8 rule 2).
     4. That session is **held** (K11): the five operations marked there answer, and
        nothing else does. If the hand-over fails (the page was closed, or five
        minutes passed), the page shows the sign-in form, and signing in gives the same
        held session (item 5).
     5. **The holding page** ("Check your email", D74) shows the address (item 1), the
        two actions of item 6, the support contact and a sign-out.
        **What the page is told** (added 17 Dec 2026, D82 and D84). `SessionResponse`
        gains `verification`: null for a verified person, otherwise
        `{ email_sent, resend_wait_seconds, email_changes_left }`. `email_sent` is false
        while `verification_email_queued_at` is null. `resend_wait_seconds` is what is
        left of the 60 seconds after that time, worked out by the server and rounded
        up, from 60 to 0; it is 0 when `email_sent` is false. `email_changes_left` is 3
        less `signup_email_changes`. So the page is right after a reload and on another
        device. All three are read from the person's own row: `getSession` makes no
        Valkey call for them, and the wait comes from this sign-up's own last email,
        never from the count of `verification_mail`. The minute is the page's own rule
        (D82): the server does not refuse an earlier press. When `email_sent` is false
        the page shows the limit text in place of "We sent a link", and **keeps** "Send
        the email again", or nobody could press it the next day. `email_sent` is false
        only for a sign-up that had no place and has queued no email since: a change
        with no place is refused (item 6), so after a change it is always true.
        While the page is visible it calls `getSession` when it
        gains focus and every 15 seconds. A 401 means the session was ended, by a
        verification or a change of address in another browser (items 4 and 6) or by
        support (item 6); the page then
        shows the sign-in form with the address it was showing filled in (item 13), and
        does not say which: the server gives no reason, so the page claims none
        (changed 17 Dec 2026, D84; the words are the screen spec's). A 200 with `email_verified: true` means
        the link was opened in another tab of this browser: the page goes on into the app.

     The token opens only a held session, for the person the sign-up just made, so by
     itself it opens nothing; with the link it is the proof that this browser typed the
     password. **That is why it has two halves** (added 17 Dec 2026, the architect's own
     read-through): the address of step 2 can be sent to anybody, and a browser that
     took a stranger's held session from it would then verify the stranger's sign-up
     when its user opened the confirmation email. The cookie half exists only in the
     browser that ran the sign-up form, and `createWorkspace` refuses a request from
     another site (ADR 0008 E2). **So a held session exists only in a browser whose user
     typed the password, at sign-up or on the sign-in page**; no link and no other site
     can put one there. This needs the apex host and the workspace hosts to share a
     registrable domain, in development too; I could not verify the local value of
     `APP_BASE_DOMAIN`, so TEN-01 checks it and reports if the cookie is not sent. Known
     limit: script running on any host under the base domain could set that cookie; no
     such host serves script a workspace wrote, and a story that adds one must say so
     here. The options are in the table at the top. Cost: one token purpose and one public
     operation, about half a dev-day in TEN-01. The 201 body is in no `Idempotency-Key`
     record (ADR 0008 section 3: answers of public operations are never stored); TEN-01
     proves with a marker token that no log line or error report holds it.
  4. **The link, and the two ways it opens the account.** The link is
     `https://<subdomain>.<APP_BASE_DOMAIN>/verify-email#token=<token>&email=<address>`
     (K5.4; the address was added 17 Dec 2026, D84, and item 13 says what it may do). The
     fragment never reaches a server. The page copies the token and the address into
     memory and at once removes the whole
     fragment from the address bar and the browser history (`history.replaceState`;
     security review finding 7 of PR #326). It then calls `getSession`, a request that
     carries no token.
     - **A held session answers: the browser that signed up, or one that has signed in
       since.** The page sends `verifyEmail` at once, with no button. `POST
       /auth/verify_email` is a **session operation** (it was public), marked
       `allowed_while_unverified` and `allowed_without_two_factor` (ADR 0008 E4), body
       `{ token }`, with the CSRF header like any session operation. In one `withTenant`:
       `lockPersonForCredentialChange(tx, { userId })` for the session's person (K8.4),
       whose row must have `is_verified` false and `deactivated_at` null. Under that lock
       it reads its own session row again by its ID; if the row is gone the answer is 401
       and nothing is written. Then the claim of
       K5.2 with `AND user_id = $userId` added, so another person's link is neither
       accepted nor used up; `markEmailVerified`; `revokeSessions` (reason
       `email_verified`); `AuthPort.createSession`; the `session.created` audit row
       (method `email_verification`). No row from the lock check or the claim: the use
       case throws, nothing is written, and the answer is 422 "This link is no longer
       valid.". Otherwise 200 `SessionResponse` and the new session cookie. The page that
       follows names the email address now signed in, with a sign-out beside it. An owner
       is then staff with no second factor and meets the two-factor gate (ADR 0008 E4.2).
     - **No session answers: any other browser or device, a mail scanner, a preview.**
       The page says "Email address verified" (Mohsin's words, D77) and shows the sign-in
       form, with the address from the link filled in (item 13). **Nothing has been sent
       and nothing has changed.** When the person submits
       the form, the page sends `signIn` with `{ email, password, verification_token }`;
       `SignInRequest` gains that optional field. `signIn` treats the request as any
       sign-in, with the same limits, count and lock (K6 items 3 and 4). It takes
       `lockPersonForSignIn` like any sign-in, and does not read the token until
       `checkPassword` has returned the person and the row is neither locked nor
       deactivated, **so a wrong password is an ordinary failed sign-in and leaves the
       link usable.** Only when the password is right and the row says `is_verified` false
       does it take `lockPersonForCredentialChange`, before it claims the token as above. A row back:
       `markEmailVerified`, `revokeSessions` (reason `email_verified`), and the new
       session is a full one. No row back (expired, used, or another person's): the
       token is ignored and the answer is that of a sign-in without it, a held session
       (item 5), and the page shows the dead-link text of item 8. For a verified person
       the token is never read.
     - **A full session answers** (`email_verified: true`: the link was opened a second
       time, or someone is already signed in here). The page sends nothing, discards the
       token and opens the app, which names the account signed in.
     - **A scanner or a preview changes nothing and uses up nothing**, scripts included.
       Without the session cookie the page sends only `getSession`. With it, the mailbox's
       link has reached the browser that holds the proof of the password, which is all
       the rule asks; so the same browser needs no button.
     - Opened without a token (a reload, for example), the page says to open the link in
       the email again. The token never reaches error reporting or a log line (ADR 0001
       has tokens scrubbed); TEN-01 proves it with a marker token.

     **Known limits.** The page says "verified" before the server has recorded anything
     (the heading is Mohsin's wording, D77, and stays). And a person who opens their mail in a browser
     that holds somebody else's held session for their address, on a shared computer,
     completes that person's sign-up; the page that follows names the account. A held
     owner's session ends after 12 idle hours (IAM-01a), and the link lives 24. After
     that the same browser shows the sign-in form, and signing in leads back to the
     holding page (item 8).
  5. **Signing in before verifying gives a held session** (the hold of D30 is the normal
     path again, K11). For an unverified owner or customer, `signIn` with the right
     password creates a session as for anyone, with the same limits, count, lock and
     audit rows (K6), and `isHeldForVerification` holds it: the person sees the holding
     page on that device too. A wrong password gets the generic failure and counts
     towards the lock like anyone's. **A locked person who has not verified is sent no
     lock email** (K6 item 4): an unproven address is sent verification emails only,
     within its limit (item 12). Their way out is the link, in a browser whose held
     session is still alive (a lock ends no session, and that browser can send the email
     again), or support (item 6).
  6. **The holding page can send the email again and change the address; support is for
     what is left** (decided by Mohsin, D79, 17 Dec 2026; it replaces D70's "no resend"
     and the "no correction" of D66 to D68). **Both are operations of a held session,
     never public ones:** only a browser whose user typed the sign-up password can call
     them (item 3), so nobody can have mail sent to an address they merely know. The six
     public operations of K12 stay six, and the operations a held session may call become
     five (K11). Both are marked `allowed_while_unverified` and
     `allowed_without_two_factor` (ADR 0008 E4), carry the CSRF header like any session
     operation, and are counted by `holding_page_ip` (item 12) before anything else. The
     words on the page are the product designer's; this rule states the answers.

     **Common to both.** In one `withTenant` the use case takes
     `lockPersonForCredentialChange(tx, { userId })` for the session's person (K8.4) and,
     under that lock, reads its own session row again by its ID. If the row is gone (a
     verification or a change in another browser ended it), the answer is 401. If the
     person's row says `is_verified` true (a full session called it), the answer is 422
     `unprocessable`, code `already_verified`. Either way nothing is written. Every
     refusal and every failed transaction gives back the place the request took in
     `verification_mail` (item 12). **The refusal for no place comes last, after every
     other refusal here** and after those of each action below, so a verified person,
     or a sign-up that has used its three changes, cannot go on asking about addresses
     (rewritten 17 Dec 2026, D82 and D84, on both round 4 reviews: until then a
     request with no place answered as if an email had been queued).

     **Send again:** `resendVerificationEmail`, `POST /auth/verify_email/resend`, no body.
     - The handler asks `verification_mail` for a place for the session's address.
     - With a place, the use case checks under the lock that the row's address is still
       the one the place was taken for (if not, the answer is 401), deletes the
       person's unused `email_verification` tokens, writes one
       `auth.email_verification_requested` outbox row, sets
       `verification_email_queued_at` and answers 202 with no body. **So a 202 means an
       email was queued**, and every earlier link is dead from that commit; the email
       job issues the new one (K5.3).
     - With no place, the use case makes the checks common to both, writes nothing and
       answers 422 `unprocessable`, code `verification_email_limit`, `field` `""`. An
       earlier link that is still live goes on working.
     - **The limit is said plainly, and nothing more is said.** The answer holds no
       count, no time, no `Retry-After` and no workspace, because other sign-ups that
       named the address use the same places, and the exact wait would tell when
       somebody else used the address. The caller has typed the address into a sign-up
       of their own, and `signup_email` already refuses out loud on nearly the same
       fact. The portal never uses this count (item 12).
     - It writes no audit row (item 11).

     **Change the address:** `changeSignUpEmail`, `POST /auth/sign_up/email`, body
     `{ email }` (the `Email` schema of item 1; anything else is 400).
     - The handler asks `verification_mail` for a place for the **new** address.
     - Under the lock, in this order. The new address, in lower case, must differ from
       the row's: 422 `unprocessable`, code `email_unchanged`. Then one statement counts
       and changes:
       `UPDATE "user" SET email = $new, signup_email_changes = signup_email_changes + 1 WHERE id = $1 AND is_verified = false AND signup_email_changes < 3 RETURNING signup_email_changes`.
       No row back is 422 `unprocessable`, code `email_change_limit`. The count is the
       column `"user".signup_email_changes`, a `smallint NOT NULL DEFAULT 0` checked to
       lie between 0 and 3 (K4; INFRA-10's migration). It is in Postgres because a limit
       with no time window must survive a Valkey restart, and it is on the wire only as
       `email_changes_left` (item 3).
     - **With no place for the new address,** the use case makes the same checks in the
       same order, reading the count instead of raising it. Where it would have
       written, it answers 422 `unprocessable`, code `verification_email_limit`, on the
       field `email`, and writes nothing: the address, the count of changes, every
       session and every earlier link stand. So a refused change uses none of the three
       changes. The answer holds no count, no time and no `Retry-After`, as for "send
       again".
     - Then, in the same transaction: `deleteAuthTokensForUser`, so **every earlier link
       is dead**; `revokeSessions` (reason `signup_email_changed`), which ends **every
       session of the person, in every browser**; `AuthPort.createSession` for this
       browser, as after "keep this device signed in" (K8), with its `session.created`
       row (method `email_change`); the `signup_email.changed` audit row (item 11); a
       `user.updated` outbox row (`changed_fields: ['email']`); and one
       `auth.email_verification_requested` outbox row, with
       `verification_email_queued_at` set.
     - It answers 200 `SessionResponse` with the new address, `email_verified: false` and
       a new session cookie. That session is held. **So a 200 means the address was
       changed and an email was queued for it.**
     - **The password and the 7 days do not change:** the sign-up keeps its password, its
       subdomain and its `tenant.created_at` (item 10).
     - **The link used at the same moment.** The person lock puts the two in an order
       (K8.4). If the verification commits first, the change finds its session row gone
       and answers 401, and the address that was verified stays. If the change commits
       first, the link's token is gone: `verifyEmail` from another tab finds its session
       row gone (401), and a `signIn` that carries the token ignores it and gives a held
       session (item 4). So the address that becomes verified is always the one its link
       was sent to.
     - **A request still queued for the old address sends nothing.** The payload of
       `auth.email_verification_requested` gains `address_version`, the value of
       `signup_email_changes` when the row was written. The email job takes
       `lockPersonForCredentialChange`, reads the address under it, and issues a token
       and sends only when the person's `signup_email_changes` equals that value,
       `is_verified` is false and the person has an `auth_account` row (the last added
       17 Dec 2026, security review, round 4, finding 4: after support's command the
       person has no password, and a confirmation email queued before it must not go
       out). (ADR 0006 J1.)
     - For an owner the new address cannot belong to another person of the workspace:
       before activation the owner is its only person (K12).

     **Known limits.** Whoever holds a waiting session can move the sign-up to a mailbox
     of their own and verify there without typing the password again: on a shared
     computer that is the next person at the keyboard. What they get is a workspace that
     is still empty. Asking for the password with the change would close it, at the cost
     of one more field on the page (question 22). One sign-up can cause mail to at most
     four addresses, each within its three in 24 hours.

     **A named exception to PRD SEC-01.** OWASP ASVS 5.0.0 requirement 7.5.1 (Level 2)
     asks for full re-authentication before an email address is changed. This action
     does not ask for it, because the workspace is empty and no address is proven yet.
     The exception is Mohsin's (D84, 17 Dec 2026; question 22), ends at verification,
     and does not cover IAM-11. The PRD change records it beside SEC-01, next to the
     exception of item 2 (follow-ups).

     **The portal (WEB-05).** Its own refinement decides whether a customer gets the same
     two actions. One trap: a change to an address the business already knows meets
     `UNIQUE (tenant_id, email)`, and any answer that differs from the usual one tells
     whoever asked that the address is a customer's (PRD WEB-05, "Existing account does
     not leak"). Under question 21's recommended option a customer has no held session
     before verifying, so the actions would need another proof. The plain limit answer
     above is for owners: a portal sign-up never touches `verification_mail` (item 12),
     and WEB-05 does not reuse that answer for customers without its own security
     review (added 17 Dec 2026, security review, round 4).

     **What support does** (INFRA-33 builds it and its runbook, before G3). Support is
     for what the page cannot do: a sign-up password forgotten before verifying, an
     account locked before verifying, and limits that are used up. Support sends
     one link that lets the person set a new password, to the same address or to a
     corrected one, and **never marks an address as confirmed**.
     - One use case, `reissueVerificationLink(tx, { correctedEmail? })` in
       `packages/services/src/identity/`, started only by a command under
       `apps/worker/src/commands/`. It runs as `helpdesk_worker` inside one `withTenant`
       for the workspace the command names by its subdomain, so RLS keeps it to that
       workspace. No contract operation reaches it.
     - It takes `lockPersonForCredentialChange` for the workspace's owner (K8.4) and
       **refuses, changing nothing, when `is_verified` is true** or the person is
       deactivated: a confirmed owner's address is changed by the owner transfer runbook
       (PRD section 20), never by this.
     - Otherwise, in that transaction: with `correctedEmail`, `UPDATE "user" SET email`
       (lower case) and a `user.updated` outbox row (`changed_fields: ['email']`);
       `revokeSessions` (reason `verification_reissued`); a delete of the person's
       `auth_account` rows and `deleteAuthTokensForUser`; `failed_sign_in_count` set to 0
       and `sign_in_locked_at` to null (K6 item 4); one `auth.password_reset_requested`
       outbox row; and the `verification_link.reissued` audit row (ADR 0007: actor
       `system`, `request: null`, details `address_changed`).
     - **So after support's act the account has no password, no session and no live link
       until the new link is used, whether or not the address changed.** The browser that
       signed up and the password typed there open nothing more. The new link is a reset
       link (K5: 60 minutes); using it sets a password, verifies and, for an owner,
       activates (item 7). The command sets no password, creates no session and leaves
       `is_verified` and `tenant.activated_at` as they were; `helpdesk_worker` cannot call
       `activate_tenant()` at all (ADR 0002). It counts under neither `signup_email` nor
       `verification_mail`, leaves `signup_email_changes` and
       `verification_email_queued_at` as they are (no waiting session can exist to read
       them until the new link is used, and then the person is verified), and does not
       move the 7 days of item 10.
     - The corrected address is an argument of the command, never a job payload, an
       output line or a log line.

     **If the caller lies.** A link to the same address is safe whoever asks: only that
     mailbox can use it, and it ends every earlier password. If that mailbox belongs to
     somebody else because the address was mistyped, its holder gets the unfinished
     workspace. A changed address hands the workspace to whoever asked: its name, the
     typed names, and the IP address and user agent of the sign-up in the audit log. So
     support changes an address only after the caller has proved that they made the
     sign-up (INFRA-33 says how, under security review); otherwise the answer is to sign
     up again. Cost: a person helped by support chooses a password a second time
     (question 19).
  7. **A reset request before verifying sends nothing.** `requestPasswordReset` applies
     its own limits and floor as for any address (IAM-01b) and answers the same 202. For
     a person whose `is_verified` is false it writes no outbox row of any type, so the
     only reset token such a person can hold is the one support's command caused
     (item 6). `confirmPasswordReset` accepts it: after its lock, `setPersonPassword` and
     `revokeSessions`, it calls `markEmailVerified` when the row's `is_verified` is false
     (corrected 17 Dec 2026, D74: it refused such a person). It creates no session; the
     person signs in with the new password. A person who forgot the sign-up password or is
     locked before verifying goes to support (D79; question 20): an unproven address is
     sent verification emails only.
  8. **An expired link needs no support.** The link lives 24 hours (decided by Mohsin,
     D72, 17 Dec 2026). After that `verifyEmail` answers its 422 and a sign-in that
     carries the token gives a held session. The holding page then says that the link
     no longer works, and sends a new one (item 6). A browser whose held session is
     still alive gets there from `verifyEmail`'s 422; any other browser gets there by
     signing in with the sign-up password. **Before that sign-in the link's page cannot
     tell a dead link from a live one**, because no request has carried the token
     (item 4), so it shows the same page for both (corrected 17 Dec 2026, code review,
     round 4, finding 1). Support remains for a forgotten password, a locked
     account and used-up limits before verifying (item 6). The support contact is one
     configured value (`SUPPORT_EMAIL` in `.env.example`, added by TEN-01), never text in
     a component. The person's row, and for an owner the workspace and its subdomain, are
     still there for the 7 days of item 10.
  9. **The verification email carries no free text typed at sign-up.** It names the
     workspace by its host (`<subdomain>.<APP_BASE_DOMAIN>`), and for a customer account
     also by the workspace's own name from its settings. It never shows the typed person
     name or, in the owner's email, the typed workspace name. **Two values a sender can
     choose still reach the mailbox** (corrected 17 Dec 2026, security review finding 8
     and code review finding 12 of PR #326: this said that no words of a stranger's
     choosing could be delivered): the subdomain, which is lower-case letters, digits and
     hyphens only, and, for a customer account, the workspace's name, because a proven
     mailbox is not a trusted one. The name is put in as plain text, cut to 60 characters,
     and only when it holds none of `.`, `/`, `:` and `@`, the characters a mail client
     needs to make a link; otherwise the email names the host alone. The email says that
     someone signed up with this address, and that ignoring it changes nothing.
  10. **What an unfinished signup holds, and how it ends.**

      | Signup | Held until the link is used | Ends when |
      | --- | --- | --- |
      | Workspace (`createWorkspace`) | The subdomain (nobody else can take it), the `tenant` and `tenant_settings` rows, the starter pack, the typed name and email address on the owner's `"user"` row, the password's hash, any held session and unused token, the audit row with the request's IP address and user agent | **The clean-up job releases it** (IAM-09, #291): a workspace whose `activated_at` is still null **7 days** after `tenant.created_at` (read in migration `0002_tenancy.sql`) is deleted whole, registry row included, and the subdomain is free again. 7 days (accepted by Mohsin, D65) |
      | Portal account (`signUp`), unknown address | One `"user"` row with the typed name and email address, which the staff can see in the customer list, and the password's hash | Not decided here. WEB-05's refinement decides whether the same job deletes a never-verified row that has no request and no conversation; it needs a way to tell such a row from a customer an agent created |
      | Portal account, existing record | The typed password's hash, on the existing record | The next sign-up after the link has expired replaces it (item 1) |

      How the `tenant` row and that workspace's append-only audit rows are deleted is
      IAM-09's to decide, by an amendment to ADR 0002 (its item 5). Whatever it decides,
      the statement that removes the `tenant` row re-checks `activated_at IS NULL` itself,
      so a workspace whose owner verifies while the job runs is kept, and the job can
      never remove an active workspace (added 17 Dec 2026, security review of PR #326).
      **Until IAM-09 merges, an unfinished
      signup keeps its subdomain for good.** That is accepted for demo data only: IAM-09
      must merge before G4 (K13).
  11. **Who the audit rows name** (ADR 0007):

      | Moment | Row | Actor |
      | --- | --- | --- |
      | Workspace signup | `workspace.created` | `anonymous`, with the request's IP address and user agent. Nobody is proven at signup: the person named as owner has not yet shown that the address is theirs (corrected 17 Dec 2026; TEN-01's refinement said "the new owner") |
      | The sign-up hand-over (item 3) | `session.created`, method `sign_up` | The person, as `user` with their ID: the session is theirs, and it is held |
      | A sign-in before verifying | `session.created` (method `password`) for a right password, `session.failed` for a wrong one | The person, as `user`, for the first; `anonymous` for the second, as for every failed sign-in |
      | The address is changed on the holding page (item 6) | `session.revoked` (reason `signup_email_changed`), `session.created` (method `email_change`), then `signup_email.changed`, details `change_number` (1 to 3) | The person, as `user` with their ID, with the request's IP address and user agent. Here that means the holder of a waiting session: someone who typed the sign-up password in that browser, with no mailbox proven. The action's name says so, and the row holds no address, old or new |
      | Support sends its link (item 6) | `session.revoked` (reason `verification_reissued`), then `verification_link.reissued`, details `address_changed` | `system`, with no IP address and no user agent: a command run by hand has no request, and the MVP has no operator identity inside a workspace (ADR 0007 section 6). The row holds no address, old or new |
      | The link is used with its second proof (item 4) | `email.verified`, `session.revoked` (reason `email_verified`), then `session.created` (method `email_verification` from `verifyEmail`, `password` from `signIn`) | The person, as `user` with their ID: they presented a single-use token sent to their own address (D29's rule) |
      | Support's link is used (item 7) | `password.reset`, `session.revoked` (reason `password_reset`), `email.verified` | The person, as `user` (D29) |

      A portal sign-up, a reset request, a resend and a refused link (the 422 of item 4)
      write no audit row.

  12. **The limits on sign-up mail** (rewritten 17 Dec 2026, D79: a sign-up can send more
      than one email again, so the count of emails per address returns). What bounds the
      mail an unproven address can be sent:

      | Rule | How it works | Why |
      | --- | --- | --- |
      | `verification_mail`: 3 emails per address per 24 hours across all workspaces, the first email of every sign-up and of every change included (Mohsin, D79; the 24 hours and "the first included" are the orchestrator's reading, told to him). Only `createWorkspace`, `resendVerificationEmail` and `changeSignUpEmail` for an owner use it. A portal sign-up neither takes a place nor reads the count; `signUp` has its own two rules (item 1) | A `subject` rule of ADR 0008 E2 in `report` mode: it never answers 429. The handler asks for a place after the schema and before its use case opens a transaction. A request over the limit takes no place and is not counted. The place is given back when no `auth.email_verification_requested` row was committed. No Valkey call is made while a transaction is open. **With no place left, `createWorkspace` goes ahead, queues no email and answers its usual 201; the two actions of the holding page answer 422 `verification_email_limit` and change nothing** (item 6; rewritten 17 Dec 2026, D82 and D84). The waiting session is told whether an email went out (item 3) | One mailbox gets at most three such emails in 24 hours, whoever asks and from however many workspaces. **Known limits:** whoever holds a waiting session learns that an address has had its three emails, also for an address they only typed; it does not say who asked or where, and holds no count and no time. A stranger who signs up with someone's address can use its three places each day; the holder's own sign-up then sends nothing, and the holding page says so, until a place is free, when "send again" works. Support's link is not counted (item 6) |
      | `signup_email`: 3 created workspaces per owner email address per 24 hours across all workspaces, mode `refuse`: the 4th `createWorkspace` answers 429 `rate_limited` with `Retry-After` and creates nothing | **Kept** (Mohsin, D65 and D70). A `subject` rule with one addition: **only a sign-up that created a workspace counts.** The handler takes this place first, then asks `verification_mail`, and gives both back when no workspace was created (a 422 for a taken subdomain, or a failed transaction) | `verification_mail` does not replace it: a sign-up whose address has no email place left still creates a workspace, so without this rule one address could be named in any number of unfinished workspaces. Its 429 depends only on earlier sign-ups that named the address. A change of address is not counted here: it can name an address in further unfinished workspaces, but `verification_mail` still bounds the mail (added 17 Dec 2026, security review, round 4, finding 5). **Known limit:** a stranger can use an address's three up, and its holder is then refused a new workspace for as long as that goes on |
      | `holding_page_ip`: 10 requests per IP address per hour across all workspaces, for `resendVerificationEmail` and `changeSignUpEmail` together, mode `refuse`: 429 `rate_limited` with `Retry-After` (the number is proposed; TEN-01's refinement puts it to Mohsin) | It counts every request, before the use case | It bounds what one sender can cause from the holding page: ten emails an hour at most |
      | TEN-01's sign-up limit per IP address | **Kept**, unchanged. It counts every attempt | It limits how many sign-ups, and so how many first emails and how many addresses, one sender can cause |
      | `"user".signup_email_changes` (item 6) | At most 3 changes in the life of one sign-up, counted in Postgres under the person lock | One sign-up reaches at most four addresses, each within its three emails in 24 hours |
      | The two rules per address on `signUp`, and its limit per workspace and IP address | WEB-05 (item 1) | The same, for the portal |
      | `reset_email` and `reset_ip` (IAM-01b) | **Kept.** A reset request for an unverified person is counted like any other and sends nothing (item 7). K6 ("The lock", rule 6) adds its requirements to `reset_email` | They limit reset links, which a request sends only to verified addresses; support's command sends the one other (item 6) |

      **The counting key** of `verification_mail`, `signup_email` and the two `signUp` rules (corrected
      17 Dec 2026, security review of PR #326, round 2, finding 3) is the SHA-256 of the
      address in lower case with everything from the first `+` to the `@` removed; for
      `gmail.com` and `googlemail.com` the dots before the `@` are removed as well, and
      both count as `gmail.com`. It is for counting only: the email goes to the address
      on the person's row, and the key holds no workspace ID. **Known limit:** a domain that
      delivers every address to one mailbox is not caught; the limits per IP address
      hold that.

      **Not limited here** (added 17 Dec 2026, security review, round 2, finding 6): reset
      links and the lock email (IAM-01b), invitations (IAM-07), and automatic replies to
      a web form or an email (WEB-01, EML-01). Each of those stories states its own
      limit per address before G4. Forecast: prevents one mailbox being filled through
      sign-up. Cheap to change. Cost: a person whose address has no place left gets no
      email, and the page says so. Revisit when that happens to honest people often.
  13. **The sign-in form that follows the link, or a signed-out holding page, has the
      email address filled in** (decided by Mohsin, D84, 17 Dec 2026: the link was sent
      to exactly that address).

      | Where the form is shown | Where the address comes from |
      | --- | --- |
      | The holding page, after `getSession` answered 401 (item 3) | The address the page was showing, kept in the page's memory |
      | The link's page, when no session answers (item 4) | The link: `#token=<token>&email=<address>`, the address percent-encoded. The email job writes the address it sends to, read under the lock (item 6) |

      1. **The address never reaches a server through the link.** It is in the fragment,
         beside the token, and the page removes both from the address bar and the
         history in one step (item 4). No request carries the address before the person
         submits the sign-in form, which sends it as `signIn` always has.
      2. **It only fills the field, and it proves nothing.** The value is untrusted plain
         text. The page sets the field's value and nothing else, never writes it into the
         page as markup, and drops a value that is not a well-formed address of at most
         254 characters (the format check of item 1). The field stays editable. No answer
         and no other text on the page depends on it: the server learns an address only
         from the submitted form, and checks the password as for any sign-in.
      3. **It is kept in the page's memory only**, never in `localStorage`,
         `sessionStorage` or a cookie. After a reload that has lost it the field is
         empty.
      4. **Logs and error reports.** The address is personal data. No server, proxy or
         access log of ours can hold it from the link, because none receives a fragment.
         The page passes neither the fragment nor the value to error reporting or a log
         line (ADR 0001: email addresses and tokens are scrubbed from error reports, and
         the fragment is gone before anything else runs).
      5. **Click tracking stays off for this email.** A mail provider's click tracking
         rewrites a link to pass through the provider's own server, which would then
         receive the token and the address in a URL. Every `auth.*` email is sent with
         link tracking off. Mailpit and the SMTP provider track nothing; the story that
         builds the Postmark provider (before G4) sets it per message and checks the
         request it builds (follow-ups). The provider already holds the recipient's
         address and the message, so the link adds nothing to what it has.

      Options: the address in the fragment (chosen: the same screens, and no request);
      the page asks the server which address a token belongs to (a new public answer
      about a token, sent before the person acts, which item 4 rules out); the address in
      the query string (it would reach access logs and proxies); an empty field (D84
      rules it out). **Known limits.** Whoever has the link has the address, as whoever
      has the email already does. A made-up link can show any address in the field; a
      sign-in with it is an ordinary sign-in. After a change of address in another
      browser, the signed-out holding page fills in the old address, and a sign-in with
      it gets the generic failure. Forecast: prevents an address reaching a server log
      by way of a link, and a value from a link being trusted. Cheap to change (one
      line of the email template and one page rule). Cost now: about a quarter of a
      dev-day in TEN-01, and nothing in money or operations. G4: nothing here rests on
      one process or a local path. Revisit when a link-borne address
      is found in a log or an error report.

  **Forecast.** Prevents a click by the address holder making a stranger's password work, an
  account that a mail scanner verified, a held session that turns into a full one, and
  an API and a page that disagree about what a password must contain. Cost of changing
  later: the password rule is cheap (one function); the two-proof rule is cheap before G4
  (two use cases, one operation, two screens) and expensive after, because every real
  account would have been made this way and the emails and help pages describe it. Cost
  now: TEN-01 grows by about three quarters of a dev-day (the hand-over, the holding page
  and the token on `signIn`) and by about one more for D79 (two operations, the count of
  emails, one column, one audit action and their checks); INFRA-33 is a small story; the
  PRD and the account screens change (follow-ups below). D79 prevents a person being
  stuck for want of a human when an email is lost, a link has expired or an address was
  mistyped; it is cheap to change before G4 (two operations and one rule) and its
  numbers are constants. **Cost in operations:** a sign-up password forgotten before
  verifying, an account locked before verifying and used-up limits are requests to
  support, answered by hand; a lost or expired email no longer is. No new table,
  dependency or service, and no cost in money. G4: nothing here rests on one process or
  a local path: the count of emails is in Valkey and the count of changes is a column.
  Passkeys (D75) are not blocked by it (follow-ups). Revisit when sign-ups are lost
  between the form and the link (measure once real sign-ups exist), when honest people
  meet the limit of three emails often, or when a waiting session is
  used to move a sign-up to somebody else's mailbox (then ask for the password).

**Stop rule (INFRA-10).** INFRA-10 writes three proofs before anything else: (P1) Better Auth
signs in a `"user"` row through the mapping under RLS; (P2) a password set through the port signs
in; (P3) a session can be created for a known person without a password (needed after the
second step and after accepting an invitation). If any proof needs an undocumented Better Auth
internal, the dev agent stops and the orchestrator calls the architect. A new ADR then proposes
dropping Better Auth for option B (our own sessions), and takes effect only when Mohsin signs
it. Nobody works around a failed proof.

**Defaults that waited for the security reviewer: answered 14 Dec 2026** (security consult;
corrected 15 Dec 2026). The subdomain look-alike rule was changed: the `skeleton(s)` rule,
written in TEN-01. Invitations to an existing customer (K10) were confirmed with the lock and
the two deletes, now in K10.

**Forecast.** Prevents two rows per person drifting apart, a second home for the role, recovery
codes that can be read back, a removed agent signing in again as a customer, and a public help
centre run from an unproven mailbox. Cost of changing later: the table shapes (K1, K2, K4) are a
**one-way door** once real accounts exist; the transaction rule (K6) is expensive after the
first ten routes; the port's methods, the token module, K9, the hold rule (K11, K12; corrected
15 Dec 2026) and the clean-up job with its 30 days (K13) are cheap. K13 prevents a user agent,
a token hash or an invitee's address being kept with no time limit; it costs one daily job of
three deletes per workspace. Cost
now: about 1.5 dev-days more of our own code than the plugin route, two more keys (the two-factor
key list and `RECOVERY_CODE_KEY`, D12) and a rotation runbook for the first. G4: nothing here blocks the move. Sessions and tokens are rows
and there is no per-process state; all three keys come from a secrets manager. Revisit when a Better
Auth upgrade breaks the port twice, or INFRA-10 fails a proof.

**How it is tested.** Time uses the fake clock of `packages/testing`, never a real wait.

| Check | Story | Fails when |
| --- | --- | --- |
| The same email at workspaces A and B is two `"user"` rows; each signs in with its own password; A's session reads and updates nothing of B (the spike's test 1, ported) | INFRA-10 | a sign-in at B succeeds with A's password, or a row crosses |
| Two-tenant leak test for each new table: B's context reads and changes none of A's rows; with no tenant set, reads return nothing and an insert is refused (`42501`) | INFRA-10, IAM-02a, IAM-07 | any row crosses, or a write succeeds with no tenant |
| The catalog has no table named `auth_user` or `membership`; the built Better Auth options have sign-up off, no two-factor plugin, cookie cache off, no secondary storage, `advanced.ipAddress.disableIpTracking` true (added 15 Dec 2026, K13.5), and none of `emailVerification`, `sendResetPassword`, `requireEmailVerification` | INFRA-10 | a table appears, or an option changes on an upgrade |
| P1, P2 and P3, as three integration tests written first | INFRA-10 | any cannot pass with a documented API |
| Tokens: reset works at 59 min and is refused at 61 min; verification works at 23 h 59 min and is refused at 24 h 01 min; a hand-over token works at 4 min 59 s and is refused at 5 min 01 s; two parallel claims give exactly one success; a second issue makes the first link fail; a token issued at A and claimed at B returns nothing, changes nothing at B and leaves A's token unclaimed | INFRA-10 | a used, expired or foreign token is accepted |
| No raw token in `auth_token`, `outbox_event`, `audit_event` or a captured log line after a verification, a reset and an invitation | INFRA-09, IAM-01b, IAM-07 | the raw value is found anywhere |
| After `revokeSessions` the next request with the old cookie is 401; the same person's account at B stays signed in | INFRA-10 | a deleted session opens a request, or B's session ends |
| Every `revokeSessions` call, and a sign-out, leaves exactly one `session.revoked` row with `reason` and `sessions_revoked`, committed with the delete; the row's actor is the admin, and its target the person, when an admin ended the sessions (deactivation, role change, two-factor reset, the admin's session end), and its IP address and user agent are the admin's request's; after "keep this device signed in" every old cookie is 401 and the new one opens a request; a session past its limit (fake clock) is 401, its row is gone and no audit row was written; none of it touches the same person's sessions or audit rows at B | IAM-01a (sign-out, expiry), IAM-02a (replace), IAM-07 (a spy over every caller; the admin as actor), IAM-02b (the admin as actor of a reset) | an ending has no row or two, a row names the person as the actor of an admin's action, a caller deletes sessions another way, an old cookie survives a replace, an expiry is audited, or B changes |
| With a pool of one connection, a sign-in held in its backoff (injected sleep) does not block a second request | IAM-01a | the second request waits |
| A new session ends the one the browser presented (K8 rule 2; added 17 Dec 2026). A browser that holds session S1 of person P signs in again as P: S1's cookie is then 401, the new cookie opens a request, and exactly one `session.revoked` row exists with reason `signed_out` and `sessions_revoked: 1`. Signing in as Q in the browser that holds P's S1: S1 is ended, the row's target is P and its actor is Q, and P's session on another device still opens a request. A wrong password sent with S1's cookie ends nothing and writes no `session.revoked` row. A's `signIn` sent with a cookie issued at workspace B ends nothing at B | IAM-01a (`signIn`, all four cases); IAM-02a (the second steps) and TEN-01 (`startSignUpSession`, with S1 a held session of the same owner) repeat the first case for their use case; IAM-07 (`acceptInvitation`) repeats the second case, and in the first case, where the invitee is P, its one `session.revoked` row has reason `invitation_accepted`, because `revokeSessions` has already ended S1 (corrected 17 Dec 2026, code review finding 4 of PR #326) | the older cookie still opens a request after a new sign-in, a refused sign-in ends a session, another device is signed out, or B's session ends |
| The session cookie and the full backoff (added 17 Dec 2026, K6; fake clock and injected sleep, never a real wait). After a staff sign-in the response carries one `Set-Cookie` named `__Host-helpdesk-session` with `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/` and `Max-Age=604800`, and no `Domain` and no `Expires`; a customer's has `Max-Age=7776000`; no `Set-Cookie` in the response has another session cookie name (none starts `better-auth` or `__Secure-`). A request that presents the cookie 11 hours later gets no `Set-Cookie` for it. `signOut` answers with one `Set-Cookie` of the same name and attributes, an empty value and `Max-Age=0`; the 401 for a session past its limit and the 401 for workspace B's cookie carry no `Set-Cookie` for this name and are byte-identical to the 401 for no cookie (added 17 Dec 2026, code review finding 6). **The waits per IP address** (rewritten 17 Dec 2026, D71: no wait is per account any more). With 5 failures counted for one IP address, each for a different email address, three more sign-ins from it are waiting (places 6, 7 and 8: the injected sleep was asked for 1, 2 and 4 s and has not returned); a fourth answers 429 `rate_limited` with `Retry-After: 8` (IAM-01a's schedule: the ninth attempt waits 8 s), `checkPassword` is not called for it, and the count is still 8 afterwards. The run gives the same answers whether the addresses have accounts or not. Ten wrong passwords sent together from one IP address, for ten addresses: five reach `checkPassword` with no delay, three wait 1, 2 and 4 s, two answer 429 with `Retry-After: 8`, and the count is 8. Five wrong passwords for one address, each from a different IP address, are asked to wait nothing. **One sign-in at a time for one address:** while one sign-in for an address is inside its transaction (the test holds `checkPassword` open), a second for it from another IP address answers 429 with `Retry-After: 1`, `checkPassword` is not called for it and no `session.failed` row is written; the same pair for an address with no account gives the same two answers; once the first has answered, a third is handled; a lease left by a process that died is gone after 30 seconds (fake clock); a sign-in for another address is not held up. An attempt whose transaction is made to fail answers 500 and stays counted for its IP address; a sign-in that commits a session, or a pending second step, leaves that count as it was before it; the right password of a deactivated person answers the generic failure and leaves the count one higher, as a wrong one does. Two workspaces: the cookie A issued is 401 at B, failures at A leave a sign-in at B undelayed, and a lease at A does not hold up the same address at B | IAM-01a | the name, an attribute or the lifetime differs, the cookie is sent again, `Retry-After` is not the delay or differs between a real and an unknown account, attempts sent together share a place, a wait is asked for an account's own failures, two sign-ins for one address run at once or that refusal differs for an unknown address, a failed or refused attempt is miscounted, or A's counts or leases reach B |
| The lock (K6 item 4; rewritten 17 Dec 2026, D71; fake clock, never a real wait; each sender has its own IP address unless a case says otherwise). (a) **Set once.** Three wrong passwords for Aisha at workspace A, one after another: after the second `failed_sign_in_count` is 2 and `sign_in_locked_at` is null; after the third the lock is set, and exactly one `sign_in.locked` audit row (actor `anonymous`, target Aisha, the third request's IP address) and one `auth.sign_in_failures_noticed` outbox row exist. A hundred more wrong passwords over two days add `session.failed` rows and no second audit or outbox row, and the count stays 3. With `INSERT` on `outbox_event` revoked in the test's own database, the third wrong password answers 500 and leaves the count at 2, the lock null and no `sign_in.locked` row. (b) **The right password while locked** answers the 401 of a wrong one, byte-identical in status, headers and body, with `checkPassword` called once and no `auth_session` or pending-step row. The right password with a live `verification_token` for a locked, unverified owner answers the same 401, leaves `is_verified` false and the token unclaimed. (c) **No hint, and no window.** Three subjects each get four wrong passwords, then the clock moves 30 days, then one wrong password and one more attempt (Aisha's right password; any password for the others): Aisha, an address with no account, and a deactivated person. Request by request, the three answers are byte-identical in status, headers and body, and `checkPassword` was called once. Only Aisha's row has the lock set and only she has an outbox row; no table holds a row for the address with no account. (d) **Attempts sent together, with the lease switched off** (the test's limiter always grants, so only Postgres puts them in order). Five wrong passwords for one unlocked account arrive together: all five answer the 401, the count ends at 3, and the lock is set once, with one audit row and one outbox row. While the test's own connection holds a `signIn` transaction for Aisha open, a second `signIn` for her is waiting on her row (read from `pg_locks`, not from a timeout). With two failures counted, a wrong password that commits first locks the account and the right password after it is refused; the right password that commits first signs in, sets the count to 0, and the wrong one after it leaves the count at 1 and no lock. (e) **In a row.** Two wrong passwords, the right one, then two more wrong: no lock. Two wrong, 30 days, then one wrong: locked. (f) **The way out.** For locked Aisha, `requestPasswordReset` writes one `auth.password_reset_requested` row. `confirmPasswordReset` with its link leaves the lock null and the count 0, and one `sign_in.unlocked` row whose actor is Aisha. Her sign-in with the new password then succeeds. With `setPassword` made to throw, the lock stands and the link still works. (g) **The reset limit cannot be kept full.** Three reset requests for Aisha at minute 0 and one a minute until minute 59: the first three write one outbox row each, the rest answer 202 and write none, and the third link still confirms a reset at minute 59. In a second run without that reset, a request at 60 min 1 s writes one row. Three requests, the third link used, three more wrong passwords: a fourth request at once writes one row. (h) **A second lock needs a reset.** After (f), three more wrong passwords lock again, with a second audit row and a second outbox row. (i) **Valkey is not part of it.** With two failures counted, the test empties Valkey; one more wrong password locks. (j) **Scope.** The same address at workspace B signs in with B's password throughout, B's row is never counted or locked and B's log gains no row. Thirty wrong passwords from one IP address, one for each of thirty accounts, lock none. A session Aisha opened before the lock still answers `getSession` after it. A source test finds `AuthPort.setPassword` called from one file only. `acceptInvitation` for an existing person and `changePassword` each clear a seeded lock and count and write `sign_in.unlocked`. The catalog shows both columns, each with a comment: the count `NOT NULL DEFAULT 0` with its check, the lock nullable with no default. Playwright: after three failed tries the sign-in page shows the sentence of rule 3 with the reset link, for an address with an account and for one without, and after two tries it does not | IAM-01b (#322): (a) to (j) and the Playwright case, except as follows. INFRA-10: the catalog case. TEN-01 (#13): the source test. IAM-07 (#25): the `acceptInvitation` case. WEB-04: the `changePassword` case | a locked account answers differently from an unknown address at any attempt, time unlocks an account or forgets a wrong password, the right password opens a locked account, attempts sent together get a fourth guess, a lock has no audit row or more than one email, a reset leaves the lock or the count, requests that send nothing keep the reset limit full, losing Valkey's data gives more guesses, a lock ends a session, the count per IP address locks an account, anything is stored for an address with no account, or B changes |
| The two-factor cipher: two encryptions of one secret for one person give different bytes (a fresh IV each time); `secret_enc` copied from person P to person Q in the same workspace, from A's row to the same person's row at B, or kept while `key_version` is changed, fails to decrypt and the code is refused, never accepted and never read as "not enrolled"; after the rotation run every row decrypts under the new version and its IV has changed | IAM-02a (the cipher), IAM-02b (the rotation run) | an IV repeats, a moved ciphertext decrypts, or a failed decryption opens the gate |
| RFC 6238 appendix B vectors pass; one code in two parallel requests succeeds once; locked at 14 min 59 s and open at 15 min 00 s; the counter is committed although the request is refused; a recovery code works once under two parallel uses; A's code and A's recovery code presented at B for the same email are rejected and B's counter does not move | IAM-02a | a code is accepted twice, a refused attempt is not counted, or B's row changes |
| A person marked deactivated while a session row still exists gets 401 on every session operation, generated from the contract; the same email at B is unaffected | IAM-05 | any operation answers other than 401, or B's session ends |
| After `deactivateUser`: sign-in gives the generic error, a reset sends no mail, the old cookie is 401, six open tickets are unchanged | IAM-07 | any side door opens |
| `isHeldForVerification`: an unverified owner is held however long ago they signed up (no time is passed in); a verified owner is not; an unverified customer is held; an unverified agent or admin is held too, although no use case makes one (acceptance sets `is_verified`, K10) | TEN-01 | the rule takes a time or a role, or any of the four answers changes |
| The hold (rewritten 17 Dec 2026, D74 and D77). A session made by `startSignUpSession` for an owner who has not verified gets 403 `email_verification_required` on every session operation not marked `allowed_while_unverified`, generated from the contract; `getSession` answers 200 with `email_verified: false`, `signOut` ends the session, and `verifyEmail`, `resendVerificationEmail` and `changeSignUpEmail` answer. The spec lint compares the marked set with the five names of K11 and fails on a mark added, removed or moved. A held owner at A changes nothing for a verified owner at B | TEN-01 | an unmarked operation answers a held session, a sixth operation is marked, or B is held |
| Sign-up takes the password and gives a held session (K14.1 to K14.3; rewritten 17 Dec 2026, D73 and D74; fake clock). (a) After `createWorkspace` the workspace has one `"user"` row with `is_verified` false, one `auth_account` row whose hash starts `$argon2id$`, one unused `signup_handover` token and no `auth_session` row; `activated_at` is null, and the response sets exactly one cookie, `__Secure-helpdesk-signup` with the attributes of K14.3, and no session cookie. (b) The password rule, as one table-driven unit test of `checkPasswordPolicy` and again through the API: `Abcdef1!` passes; `Abcde1!` (7 characters), `abcdef1!`, `Abcdefg!` and `Abcdefg1` are each 422 `password_policy`, a breached password is 422 `breached_password`, as are `Password1!` and `PASSWORD1!`, and none creates a `tenant` or `"user"` row; `Éabcde 1` (a capital outside A to Z, a space as the symbol) passes; a password of 129 characters is 400. A unit test of the bundled list: every entry is in lower case and passes the other four rules once case is ignored, and there are at least 3,000 entries. The page test imports the same table and shows the same verdict for every row. (c) `startSignUpSession` with both halves of the token answers 200, sets the cookie of K6 and clears the sign-up cookie, and that session is held. **The hand-over cannot be passed on:** the live body half with no sign-up cookie, and with the sign-up cookie of a second sign-up, each answer the 422, create no session and leave the token claimable by the request that holds both halves; in Playwright, a second browser context that opens the first one's hand-over address sees the sign-in form, and the confirmation link opened there then leaves `is_verified` false. The same token again, a token 5 min 01 s old and a made-up token answer the one 422, set no session cookie and clear the sign-up cookie; two parallel submits give one session; a token issued at workspace A and posted to B is refused at B and stays unclaimed at A. (d) For a person already verified (seeded), a live hand-over token answers the 422 and creates no session. (e) With a marker as the hand-over token, no captured log line, error report or stored idempotency record holds it. (f) Playwright: after the form is sent the browser is on the holding page of the new workspace's host; the address bar and the history hold no token; the page shows the address, the two actions of K14.6, the support contact and a sign-out; an admin page leads back to it | TEN-01 (#13): `createWorkspace`, all cases. WEB-05 (#52), for `signUp`: (b); the four rows of K14.1's table, with answers byte-identical in status, headers (cookies included) and body, and the floor asserted on the `sleep` spy; in Restricted mode the refusal of PRD TEN-05, the same for an unknown address and a known customer; a second `signUp` inside 24 hours leaves the first password and the first link working; one at 24 h 01 min makes the first password fail and ends the first held session; the same address at workspace B is a second, separate row | a weak password is accepted, the page and the API disagree, sign-up sets a cookie on the apex host, the hand-over opens more than a held session or works twice, the token is stored or left in the address bar, an answer of `signUp` depends on whether the address is known, or A's row is reused at B |
| The link opens the account only with a second proof (K14.4; rewritten 17 Dec 2026, D77; fake clock). **The link alone.** (a) `verifyEmail` with a live token and no session cookie is 401; with the session of a verified admin of the same workspace it is 422. Each leaves the token unclaimed, `is_verified` false and `activated_at` null. **The same browser.** (b) With the held session from `startSignUpSession` and the token, one transaction leaves `is_verified` true, for an owner `activated_at` set, and one `email.verified`, one `session.revoked` (reason `email_verified`) and one `session.created` audit row whose actor is the person; the old cookie is 401, and the new one opens `getSession` with `email_verified: true`. (c) With `activateTenant` made to throw, nothing is committed and the token still works. (d) The same token again, a token 24 h 01 min old and a made-up token answer the one 422 and change nothing; two parallel submits give one success. (e) Person Q's held session with person P's token (two unverified customers, seeded) answers 422, and P's token stays unclaimed. **Another browser.** (f) `signIn` with the right password and the token, and no cookie: the end state of (b), and the session in the response is a full one. (g) A wrong password with the token answers the generic 401, is an ordinary failed sign-in (one `session.failed` row; `failed_sign_in_count` moves only once IAM-01b is built) and leaves the token unclaimed; the right password with the token then succeeds. (h) The right password with a used, an expired or another person's token answers 200 with a held session and verifies nothing. **A stranger's held session.** (i) S holds a held session for the address. In a second browser context with no cookie the link's page is opened, and one wrong password is sent with the token: `is_verified` is false, S's `getSession` still says `email_verified: false`, and an admin operation with S's cookie is 403. (j) After (f) in another browser, S's cookie is 401: the held session was ended, never raised. (k) A token issued at workspace A, sent to B with B's right password for the same address, is ignored at B and leaves A unverified and A's token unclaimed. **The row lock.** (l) While the test's own connection holds `FOR KEY SHARE` on the owner's row, a wrong password with the token answers the 401 without waiting; the right password with the token waits on the row (read from `pg_locks`, not from a timeout) and verifies when the test commits. (m) Added 17 Dec 2026 (security review, round 4, finding 1; K8.4). While the test holds `checkPassword` open for a sign-in with the right password and the token, a `changeSignUpEmail` is waiting on the row (read from `pg_locks`). When the test lets go, the sign-in verifies, the change answers 401, and Postgres reports no deadlock (`40P01`). A source test: `activateTenant` is called only from `markEmailVerified`, and `is_verified = true` is written only there and in `acceptInvitation` | TEN-01 (#13): (a) to (m) and the source test. It ships after IAM-01a and adds `verification_token` to `signIn`. WEB-05 (#52) repeats (b), (f) and (g) for a customer, where the account is the existing record and one `"user"` row exists for the address | the link alone verifies or activates, a held session becomes a full one or outlives verification, a wrong password uses up the link or takes the stronger row lock, a sign-in that verifies deadlocks with a waiting change of address, a used, expired or foreign token is accepted, or B is changed by A's link |
| Opening the link changes nothing (K14.4; rewritten 17 Dec 2026, D77). Playwright, in a browser context with no cookie, opens `/verify-email#token=<a live token>` and waits for the sign-in form: the browser sent no request whose URL or body holds the token, and no request with an unsafe method; the `auth_token` row is unclaimed and `is_verified` is false; `location.hash` is empty, and going back in the history does not bring the token back. Then the form is sent with the sign-up password: the person is signed in, and the page names the address and shows a sign-out. In the context that signed up, opening the link signs the person in with no click, and its one unsafe request is `verifyEmail`. A link that has expired (the test moves the token's `expires_at`, not the clock, so the held session is still alive): in the context that signed up, the holding page follows and says the link no longer works, and its "send again" leads to a link that verifies. In the context with no cookie, the page is the one a live link shows, and signing in with the sign-up password leads to the holding page with that same text. The holding page and the link's page both show the support contact from `SUPPORT_EMAIL`. The page opened with no token says to open the link in the email again. The link opened again after it was used, in the browser that is now signed in, opens the app and sends no `verifyEmail`; the holding page left open in another tab of that browser goes on into the app. With a marker token in the link, no request to the error-reporting endpoint and no captured log line holds the marker | TEN-01 (#13; e2e): all cases | a fetch of the page changes any row, the page sends the token before the person acts in a browser that holds no session, the token stays in the address bar or the history or reaches error reporting, the person cannot see which account the link opened, or a dead link leaves the person with no way to a new one |
| The address in the sign-in form (K14.13; added 17 Dec 2026, D84). Playwright, with a listener on every request the page makes, the error-reporting endpoint included. (a) **From the link.** The link in the message captured in Mailpit ends `#token=<token>&email=<the address the email went to, percent-encoded>`; the owner's address in this test holds a `+`. A context with no cookie opens it: the sign-in form's email field holds that address and can be edited; `location.hash` is empty, and going back in the history brings back neither the token nor the address; `localStorage`, `sessionStorage` and the cookies hold no address; until the form is submitted no request holds the address in its URL, a header or its body, and no request to the error-reporting endpoint holds it at any time. Submitting the form with the sign-up password signs the person in. (b) **A made-up address.** The same link with `email=` set to an address that has no account: the field shows it and no row has changed; submitting it with the owner's password answers the generic 401, and the token is unclaimed and `is_verified` false. With `email=` set to markup, and to a string of 300 characters: the field is empty, the document has gained no element and no script ran. A link with no `email` part shows an empty field. (c) **The signed-out holding page.** With the holding page open, the test deletes the session row; after the page's next `getSession` (the page's timers are faked) it shows the sign-in form with the address it was showing, and its URL holds no address. After a reload the field is empty | TEN-01 (#13; e2e): all cases | the address reaches a server through the link or before the person submits, stays in the address bar, the history, storage or an error report, a made-up value does more than fill the field, or a reload brings the address back |
| Signing in before verifying (K14.5; rewritten 17 Dec 2026, D74). For an owner who signed up and has not used the link, `signIn` with the right password answers 200 with a session that is held (an admin operation is 403 `email_verification_required`). A wrong password answers the 401 of any wrong password, byte-identical in status, headers and body to the answer for an unknown email address, with one `session.failed` row. Three wrong passwords lock that owner (K6 item 4) and write no `auth.sign_in_failures_noticed` outbox row; a held session the owner already had still answers `getSession`, and `verifyEmail` with it and the link succeeds. A person with no credential row (seeded) gets the same 401. The same address at workspace B is not affected | IAM-01a (#19): the generic answers, and that the right password of an unverified person made by a factory gives a session whose `getSession` says `email_verified: false`. TEN-01 (#13): that this session is held, for an owner who signed up. IAM-01b (#322): the lock case | an unverified person gets a full session, the wrong-password answer differs from an unknown address, an unproven address is sent a lock email, or a lock ends a held session |
| The two actions of the holding page (K14.6 and K14.12; added 17 Dec 2026, D79; fake clock; each sender has its own IP address unless a case says otherwise). (a) **Only a held session.** `resendVerificationEmail` and `changeSignUpEmail` with no cookie answer 401, and without the CSRF header the refusal of any session operation; with the session of a verified owner each answers 422 `already_verified`. None of these writes an outbox row, a token or an audit row. The place taken in `verification_mail` is given back on every refusal: `already_verified`, `email_unchanged`, `email_change_limit` and a 401 found under the lock (the limiter spy shows it). In the contract both are session operations and neither is on the public list. (b) **Send again.** After a sign-up and the email job, a resend answers 202: from that commit the first link is refused (`verifyEmail` answers 422, and `is_verified` stays false), and after the job runs the new link verifies. (c) **The fourth email.** A sign-up and two resends, each answering 202, then a fourth request: 422 `verification_email_limit` with no `Retry-After`, no count and no time, no outbox row, `verification_email_queued_at` unchanged, and the third link then verifies. In a second run nobody verifies: at 24 h 1 min the owner signs in again (the held session ended after 12 idle hours) and a resend answers 202 and writes one row (corrected 17 Dec 2026, code review, round 4, finding 2: one run could not do both). (d) **Across two workspaces.** `priya@example.com` signs up at A and resends once, and `priya+x@example.com` signs up at B: a resend at A, the fourth email to that mailbox, and a resend at B each answer 422 `verification_email_limit` and queue nothing, with the same `type`, `code` and `field` and with no `Retry-After`, count, time or workspace in either. A third sign-up naming `priya@example.com` answers its usual 201 with no `auth.email_verification_requested` row, and its holding session's `getSession` says `email_sent: false`; a sign-up for another address is sent its email. Three portal sign-ups for an address leave its `verification_mail` count at 0 (WEB-05). (e) **Change.** A change to a new address answers 200 with that address, `email_verified: false` and a new cookie. Afterwards the row holds the address in lower case and `signup_email_changes` is 1; the old link is refused (`verifyEmail` with the new session answers 422, and `signIn` with the right password and the old token gives a held session); **a second browser's held session of that owner is 401**, the first browser's old cookie is 401 and its new one opens `getSession`; one `signup_email.changed` row exists with actor `user`, `change_number: 1` and no address; the sign-up password still signs in; `tenant.created_at` is unchanged; one email goes to the new address and none to the old. (f) **The fourth change** answers 422 `email_change_limit` and changes no row; the same address again answers 422 `email_unchanged`, and a malformed one 400. A change to an address with no place left answers 422 `verification_email_limit`: the address, `signup_email_changes`, both browsers' sessions and the old link are as they were, and `getSession` still says the same `email_changes_left`. After three changes the same request answers `email_change_limit`, and from a verified owner each action answers `already_verified`, whether or not the address has a place. (g) **After verification.** For an owner who verified in another browser, a change sent with the older cookie answers 401. While the test's own connection holds `FOR UPDATE` on the owner's row, a change is waiting (read from `pg_locks`); the test sets `is_verified` and deletes the session rows, and commits: the change answers 401 and the address is as it was. The other way round, a `verifyEmail` sent with the cookie that a change has just replaced, and the old link's token, answers 401 and leaves `is_verified` false. (h) **A queued request.** A resend commits, then a change, then the email job runs both rows: exactly one email is captured, to the new address. In a second run a resend commits, the test deletes the owner's `auth_account` row (the state support's command leaves, K14.6), and the job runs: no email is captured and no token is issued (added 17 Dec 2026, security review, round 4, finding 4). (i) **Per IP address.** The eleventh request to either operation from one IP address inside an hour, over sessions of two workspaces, answers 429 with `Retry-After`; at 1 h 1 s it answers. (j) **Two workspaces.** A change at A leaves the same address's sign-up at B as it was: B's link and B's held session still work. (k) **What the page is told** (added 17 Dec 2026, D82; fake clock). After a sign-up `getSession` says `email_sent: true`, `resend_wait_seconds: 60`, `email_changes_left: 3`; 59 s later the wait is 1, and at 60 s it is 0; a change makes it 60 again, with 2 left; a verified person gets `verification: null`. The wait does not move when another workspace's sign-up for the same address queues an email. Playwright: a reload keeps the wait and the used-up change limit. A sign-up with no place shows the limit text, not "We sent a link", and the send button is there | TEN-01 (#13): all cases, except as follows. INFRA-10: the catalog shows `signup_email_changes`, `NOT NULL DEFAULT 0` with its check and a comment, and `verification_email_queued_at`, nullable with no default and with a comment. WEB-05 (#52): the portal sentence of (d) | an action answers without a held session, a fourth email reaches one address in 24 hours from one workspace or two, an action says an email was sent when none was queued, a refusal changes anything, a limit answer holds a count, a time or a workspace, the limit answers before another refusal, a portal sign-up moves the count, the page says a link was sent when none was or loses the wait or a limit on reload, a fourth change is accepted, an old link works after a change or a resend, an address is changed after verification, a change leaves another browser's session open, a request queued before a change sends mail to either address, a confirmation email goes to a person with no password, or B changes |
| Support's link (K14.6; rewritten 17 Dec 2026, D74 and D79; fake clock). (a) A source test finds `auth.email_verification_requested` enqueued in the listed files only: `createWorkspace`, `resendVerificationEmail` and `changeSignUpEmail` in TEN-01, with WEB-05 adding one name. After a sign-up, three `signIn` requests for the owner leave exactly one such outbox row and no other `auth.*` row. (The reset request is in IAM-01b's row below.) (b) `reissueVerificationLink` for workspace A's unverified owner, who has a password, a held session, a set lock and an unused verification link, with no corrected address. Afterwards the old cookie is 401; `signIn` with the old password and the old link answers the generic 401; `sign_in_locked_at` is null and `failed_sign_in_count` 0; no `auth_account` row exists and one `auth.password_reset_requested` outbox row does; `is_verified` is false and `activated_at` null. After the email job runs, `confirmPasswordReset` with the new link sets the password, leaves `is_verified` true and `activated_at` set, and sets no cookie; the owner then signs in with the new password. (c) With a corrected address: the owner's row holds it in lower case, the link goes to it, the old address is sent nothing, and the `verification_link.reissued` row has actor `system`, `address_changed: true` and no address. (d) For an owner who has verified: the use case refuses, and no row, token, session or outbox row changes. (e) Workspaces A and B both wait with the same mistyped address: the command for A changes nothing at B, and B's link and B's held session still work. (f) As `helpdesk_worker`, `SELECT activate_tenant()` fails with `42501`. (g) The command's output and captured log lines hold no email address; a source test finds the use case imported only under `apps/worker/src/commands/**` | TEN-01 (#13): (a). INFRA-33: (b) to (g) | a confirmation email is queued from any other place, support's act confirms an address or activates a workspace, an earlier password, session or link survives it, a confirmed owner is changed, B is touched, or an address is printed |
| A reset before verifying (K14.7; rewritten 17 Dec 2026, D74). For a waiting owner, and for a customer record with no account, `requestPasswordReset` answers the 202 of any address after the same floor (the `sleep` spy), writes no outbox row of any type, and no `password_reset` token exists for that person afterwards. With a `password_reset` token seeded for an unverified owner who has a password and a held session (support's link), `confirmPasswordReset` sets the new password, ends that session (its cookie is 401), leaves `is_verified` true and `activated_at` set, writes `password.reset` and `email.verified`, and sets no cookie; the old password then fails. The same request at workspace B for that address writes nothing at A | IAM-01b (#322): both operations. TEN-01 ships first and has no reset operation | a reset request sends mail to an unverified address, a confirmed reset leaves an older password or session working, or it verifies without replacing the password |
| The verification email holds no typed text (K14.9; added 17 Dec 2026). After a signup whose owner name and workspace name are two marker strings, the message captured in Mailpit contains neither, in subject, text part or HTML part, and names the workspace by its host; the same for `signUp` with a marker name. For a customer account: a workspace name of 80 letters appears cut to 60, and a workspace named `Visit evil.example now` does not appear at all, the host standing alone (added 17 Dec 2026, security review finding 8) | TEN-01 (owner), WEB-05 (customer) | free text chosen by whoever signed up reaches the mailbox, or a workspace name arrives uncut or able to become a link |
| Workspace sign-ups for one address are bounded (K14.12; fake clock; the count of emails is in the row "The two actions of the holding page"). (a) `signup_email`: four `createWorkspace` requests naming one owner address, each from a different IP address and with a different subdomain: three answer 201, each with exactly one `auth.email_verification_requested` outbox row, and the fourth 429 `rate_limited` with `Retry-After`, with no `tenant` or `"user"` row for it; at 24 h 1 min a fifth succeeds; a sign-up naming another address is not counted with them. Three sign-ups refused with `subdomain_unavailable`, and one whose transaction is made to fail, leave the count at 0, and a spy on the limiter shows no call between the transaction's `BEGIN` and its end. (b) The key: `priya+a+b@example.com` shares the count of `priya@example.com`, and `p.riya@gmail.com` and `priya@googlemail.com` share the count of `priya@gmail.com`; each email goes to the address on the person's row, never to the key (corrected 17 Dec 2026, security review, round 2, finding 3, and code review, round 4, finding 3: the outbox row holds no address). (c) Portal (K14.1): `signUp` twice for one unknown address at workspace A writes one person row and one outbox row; at 24 h 1 min a third writes a second outbox row, and its link works. Another address signed up at A, B and C: a `signUp` at D writes no person row and no outbox row. All of these answers are 202, byte-identical, with the floor asserted on the `sleep` spy. A's count for the address does not stop the same address at B | TEN-01 (#13): (a) and (b). WEB-05 (#52): (c), and (b) for its two rules | a fourth workspace sign-up email reaches one address in 24 hours, a sign-up that created nothing is counted, Valkey is called inside the transaction, a spelling of one mailbox has a count of its own, a second portal sign-up sends a second email while the first link lives, an address gets a fourth portal email in a day, or an answer differs when a limit was reached |
| The email address is typed once, with a suggestion for the domain only (K14.1, D67 and D68; rewritten 17 Dec 2026). Playwright, on the workspace sign-up form, with a listener on every request the page makes: there is one email field; `priya@gmial.com` shows "Did you mean gmail.com?", and no request has left the page; submitting without accepting sends `owner_email: priya@gmial.com`; accepting changes the field to `priya@gmail.com` and the name before the `@` is untouched; `pria@gmail.com` and an address at a domain not near any on the list show no suggestion; an address typed with a trailing space is sent trimmed. The "Check your email" page shows the address sent, its URL holds no address, and it shows the support contact and the two actions of K14.6; after a change of address it shows the new one. API: a `createWorkspace` request with a second address field is 400 (the schema is strict) | TEN-01 (#13) | a suggestion blocks the form or touches the name before the `@`, the address leaves the browser before submit, or the holding page shows an address other than the one on the person's row |
| An unfinished signup is released (K14.10; fake clock). Workspace A, `activated_at` null: at 6 days 23 h the clean-up leaves it, at 7 days 1 min every row of A and its `tenant` row are gone and `createWorkspace` with A's subdomain succeeds. Workspace B, activated, of the same age, and workspace C, unverified for 6 days, are untouched. Workspace D, 7 days 1 min old, whose owner verifies after the job has read its list and before its delete (the test commits `activate_tenant()` in between), is untouched (added 17 Dec 2026) | IAM-09 (#291), after its ADR 0002 amendment | an activated workspace is deleted, an abandoned one keeps its subdomain, or a run for A changes B |
| The host lookup reports a workspace not active until its owner verifies | TEN-01 | a public surface is served before verification |
| For workspace A with `activated_at` null, a test generated from the contract over every operation on the named public list with `base: 'api'` (test handlers on the real contract operations, as in ADR 0002's testing note): each unmarked one answers 404, byte-identical to an unknown host; every marked one that exists answers its own response, never that 404 (five in TEN-01; `verifySignInRecoveryCode` joins in IAM-02a); `acceptInvitation` answers the unknown-host 404, and so does `inspectInvitation` once IAM-07 adds it (six marks, D60; the resend of D79 is a session operation and carries no such mark; corrected 15 Dec 2026, D30; corrected 17 Dec 2026, code review finding 3: it read "the six marked ones answer", which TEN-01 could not pass); a session operation (`getSession`) answers the owner's held session. After `activate_tenant()` every one answers. Workspace B, active, answers throughout. The spec lint compares the set marked `allowed_before_activation` with the list of K12 item 2, name by name: the test adds a mark, removes one and moves one to an unmarked operation, and each of the three fails (corrected 15 Dec 2026, security review). The named exception (added 17 Dec 2026): with the entry of `startSignUpSession` taken out of the list under test the lint fails; with an entry for `verifySignInRecoveryCode` added while the exception still stands the lint fails; with the exception removed and that entry marked it passes | TEN-01 (the lint and its exception), IAM-02a (removes the exception) | an unmarked public operation answers for an inactive workspace, the 404 differs from an unknown host, B is affected by A, the lint passes a marked set that differs from the list, or a listed name other than the one exception may be missing |
| Mail for an address of a workspace with `activated_at` null is handled exactly as mail for an unknown address: no ticket, no row in that workspace; the same mail after activation creates the ticket; mail for active workspace B is unaffected | the first inbound email story (EML-01) | mail reaches a workspace before its owner verified |
| A held session of an unverified owner (corrected 17 Dec 2026, D74: sign-up gives one, K14.3) gets 403 `email_verification_required` on `startTwoFactorEnrolment`, on `confirmTwoFactor` and on an admin operation (the hold answers before the gate). After `verifyEmail`, with the session it created and no confirmed second factor, the admin operation is 403 `two_factor_enrolment_required` and the operations marked `allowed_without_two_factor` answer 2xx (ADR 0008 E4.2); after confirming a code the admin operation answers. No clock is involved (corrected 15 Dec 2026, D30) | IAM-02a (TEN-01 owns the hold) | an unverified owner enrols or reaches the admin area, or a verified owner reaches it with one factor |
| Only `apps/api/src/auth/**` imports `better-auth` | INFRA-03 | any other file imports it |
| The catalog shows no `ip_address` column on `auth_session`; or, in the fallback shape of K13.5 only, the column is NULL after `createSession` and after a sign-in through the route, and an `UPDATE` that sets it fails with `23514`. The same holds for a session at workspace B (corrected 15 Dec 2026, K13.5) | INFRA-10 (the catalog, the port), IAM-01a (the route) | the column exists in any other shape, or an address is stored on a session row |
| `purgeEndedSignInRows` with a fake clock, run inside `withTenant(A)`: an agent's session idle for 12 h 01 min is deleted and one idle for 11 h 59 min is kept; a session past the absolute limit is deleted although it was used a minute ago; a customer's session follows the customer limits; a used token and an expired token are deleted, an unused unexpired one is kept; an invitation accepted, revoked or expired 31 days ago is deleted, one ended 29 days ago is kept, an open one is kept. No `audit_event` and no `outbox_event` row is written. Workspace B's rows of the same ages are all still there, and running it for B then deletes B's only. `auth-cleanup` is in `SYSTEM_JOBS` | IAM-09 (#291), the clean-up story (K13) | a live row is deleted, an ended row survives a run, the job writes an audit row or an event, or a run for A changes B |
| Pre-invite hijack, extended (added 15 Dec 2026, K10; the test seeds this state, because portal sign-up arrives with WEB-05, after IAM-07): a customer account for Aisha's address exists with a password Mallory knows, a session, a pending second-step token and an unused reset token; after Aisha accepts, Mallory's password, session and both tokens are refused and no recovery code of the old account works. An acceptance whose insert meets a row committed meanwhile (the test's own connection inserts the customer row after the claim) ends on the existing-row path with one `"user"` row. The same address at workspace B is untouched | IAM-07 | any credential made before acceptance still works, two rows exist for one address, or B changes |
| Two connections, no timers (added 15 Dec 2026, K8.4): while connection 1 holds `lockPersonForCredentialChange` for P, `lockPersonForSignIn` for P on connection 2 is waiting (read from `pg_locks`, not from a timeout) and returns when connection 1 commits; for person Q, and for the same email at workspace B, it returns at once; a second `lockPersonForSignIn` for P waits for the first, read from `pg_locks` in the same way (changed 17 Dec 2026, D71: it read "do not wait on each other") | INFRA-10 | the two locks can be held together for one person, two sign-ins for one person hold the row together, or one person's lock delays another person or workspace B |
| The test's own connection plays the other transaction (added 15 Dec 2026, K8.4). (a) It holds `FOR UPDATE` on P; a sign-in with P's correct password is waiting; the test changes P's password and commits; the sign-in answers the generic failure and no session row exists. (b) It holds `FOR KEY SHARE` on P and inserts a session row for P; `confirmPasswordReset` (and, in IAM-07, `acceptInvitation` and `deactivateUser`) is waiting; the test commits; the use case completes and that session row is gone | IAM-01a (a), IAM-01b (b), IAM-02a (the second step, as a), IAM-07 (b) | a session made from an old credential survives the change |
| A spy over `AuthPort.setPassword` and `revokeSessions`, run through every use case that reaches either (added 15 Dec 2026, K8.4). At the moment of each call, before the function's own first statement, a second connection in workspace A's context runs `SELECT 1 FROM "user" WHERE id = $1 FOR KEY SHARE NOWAIT` for that person: it fails with `55P03` (the caller holds the lock), or returns no row because the calling transaction inserted the person (a new invitee, or a sign-up, which sets the first password since D74); it never returns a row. For the same email at workspace B the statement returns B's row at once. `signOut` reaches neither function. A last case calls `revokeSessions` in a transaction that took no lock: when it returns, the same statement fails with `55P03` | IAM-07 (the spy, over every use case that exists then); WEB-04 adds `changePassword` and PRV-02a adds erasure to its list | a use case sets a password or ends sessions without holding the lock, `revokeSessions` deletes without locking, or B's row is locked |
| Invitations ended by a refusal or a removal (added 15 Dec 2026; K9, K10, K8.4; fake clock). (a) Bob is active staff and holds an open invitation: accepting it answers 409; after the commit the row has `revoked_at` set and `accepted_at` null, one `invitation.revoked` audit row exists with `reason` `acceptance_refused`, Bob's role, password and sessions are unchanged, and the same link again answers 422 "not valid". (b) With an open invitation to Bob's address, `deactivateUser(Bob)` sets its `revoked_at`; the link then answers 422 and Bob stays deactivated. The same after a role change: Bob keeps the role the admin gave. The audit row's `reason` is `person_deactivated` in the first case and `role_changed` in the second. (c) Order: while the test's connection holds that invitation row `FOR UPDATE`, `deactivateUser(Bob)` is waiting on it (read from `pg_locks`) and a third connection's `FOR UPDATE NOWAIT` on Bob's `"user"` row succeeds. (d) A failed claim: a used link, a link 7 days and 1 minute old and a revoked link answer "already been used", "expired" and "not valid"; the response holds no email, role or group, and no row changed. (e) An open invitation to the same address at workspace B is untouched throughout and still accepts. (f) Added 15 Dec 2026 (K9): the statements `deactivateUser(Bob)` and a role change send, read from the test database client's query log, include one on `invitation` that holds `ORDER BY id` and `FOR UPDATE`, and it runs before the `UPDATE` of `invitation` | IAM-07 | a refused or removed person's link still works, a refusal changes the person, the person row is locked before the invitation rows, a failed claim returns or writes anything else, B changes, an `invitation.revoked` row has no `reason` or the wrong one, or the invitation rows are locked without `ORDER BY id` |

**Not proven by the spike: the list now.** Owned, each with a check above: email verification,
password reset, lockout, recovery codes, TOTP code reuse, invitations. Still open: session
expiry (IAM-01a), key rotation (IAM-02b), admin reset of a second factor (IAM-02), argon2id cost
under load (one hash holds one connection, K6; measured by the first `@perf` story), rate
limits (SEC-08, INFRA-11), the Socket.IO handshake (ADR 0009), the V1 linking items, and a customer's session on staff operations (403 by the audience check of ADR 0008
section 5, tested by IAM-05; there is no `membership` to be missing).

**Follow-ups this amendment causes.**

| Follow-up | Where it goes |
| --- | --- |
| PRD section 14: `user` still lists `password_hash` and `totp_secret_enc`; `session` lists `ip_hash` and `revoked_at` (K8 deletes the row); `deactivated_at`, `tenant.activated_at` and the tables of K4 are not listed | Mohsin's step 2 PRD pull request (decision D2). Not settled here |
| How `tenant.activated_at` is written: the API role has no UPDATE on `tenant` (migration `0002`) | TEN-01, under ADR 0002: `activate_tenant()` (the tenant functions, above) |
| The socket kick for every way a session ends (corrected 13 Dec 2026, code review of PR #258, finding 4: sign-out had no owner). `revokeSessions` enqueues `access.revoked` with `kind: 'user'` and the person's ID; `signOut` enqueues it with `kind: 'session'` and the session's ID; each in the same transaction as its delete (ADR 0010 section 8). The delete that ends the session a browser presented at a new sign-in (K8 rule 2) enqueues it with `kind: 'session'` as well (added 17 Dec 2026). Until then the 60-second re-validation is the bound (ADR 0009 section 7) | IAM-10 (#292), the realtime enabler before the first socket story (ADR 0009), adds all three enqueues, in one change to `packages/services/src/identity/` |
| Public routes check `tenant.activated_at` (**superseded 13 Dec 2026:** the `tenant-context` plugin refuses by default, "Nothing public before activation") | TEN-01 builds the refusal, the mark and the generated test; the first inbound email story (EML-01) builds the one check outside the plugin; the KB, web form and widget stories add nothing |
| Measure how long one argon2id hash holds a pool connection under a sign-in flood, and size the pool from it (K6) | the first `@perf` story |
| G4 checklist: the cookie-signing key, the two-factor key list and `RECOVERY_CODE_KEY` come from a secrets manager; the clean-up job of K13 is running (it purges ended sessions, tokens and invitations) | G4 gate file |
| The clean-up job for ended sign-in rows (K13): `auth-cleanup`, `purgeEndedSignInRows`, the grants and the fitness row above | IAM-09 (#291), beside PRV-03 (P6), and before G4 without exception. It also releases unfinished signups (K14.10) |
| Erasing a person also deletes, at once, the `invitation` rows sent to that person's address (**decided by Mohsin, D17, 13 Dec 2026**; corrected 15 Dec 2026; an invitee who never accepted has no `"user"` row, so erasure must look in `invitation` by address). Erasure takes the invitation rows first and then `lockPersonForCredentialChange`, the order of K8.4 (added 15 Dec 2026) | PRV-02a's refinement, with its PRD line in a `prd/*` PR (orchestrator) |
| **D71 to D77 (17 Dec 2026): what follows outside this ADR.** They overtake, in the rows below, every mention of sign-up without a password, of a password chosen on the link's page, of ten failures, of 12 characters and of a fresh confirmation link from support. (1) The PRD, by a `prd/*` PR that Mohsin approves: TEN-01 and WEB-05 keep the password on the sign-up form; the password rule of D73 in TEN-01, WEB-04 and WEB-05, with the exception to SEC-01 (ASVS 5.0.0 requirement 6.2.5) named beside it; "Unverified owner is held at verification" and "Unverified accounts see nothing" keep "with a resend option" (D79) and gain the change of address; new scenarios for the link in the same browser and in another; IAM-01 "Repeated failures are slowed down" and its Backoff row become the lock at three and the waits per IP address; section 15 gains `POST /auth/sign_up/session` and the token on sign-in. (2) Story lines. TEN-01 (#13): the password, `checkPasswordPolicy`, the hand-over, the holding page, `verifyEmail` as a session operation, `setPersonPassword`, `verification_token` on `signIn`, five hold marks, the two actions of the holding page with `verification_mail` and `holding_page_ip` (D79), and seeds whose staff have `is_verified` true (K11). IAM-01a (#19): the held session, the lease, no waits per account. IAM-01b (#322): the count and the lock at three, and the reset that verifies. INFRA-10: `failed_sign_in_count`, the lock mode and the columns of both person locks, the `signup_handover` purpose, `signup_email_changes` (D79), `verification_email_queued_at` (D82). INFRA-33: one kind of link, for a forgotten password, a lock or used-up limits; proof before an address is changed (K14.6). WEB-05 (#52): question 21, and whether a customer gets the two actions. IAM-02a (#20): seven marks in ADR 0008 E4.2. (3) **A new story, proposed ID IAM-11, "Change my own email address" (D76).** It needs: a place for the new address until the link is used (`auth_token` has no column for it); a purpose `email_change` and its lifetime; the link used together with the person's own session or password, as in K14.4, so that a mail scanner changes nothing; the current password asked before the link is sent; `UNIQUE (tenant_id, email)` checked again when the link is used, with an answer that does not say the address is taken; a place on the K8.4 list, with the address read again under the lock (K9); a ruling on open invitations to either address (K9), on ending the person's other sessions, and on a notice to the old address; an audit action that holds no address (ADR 0007 keeps addresses out of the log, so the row records who, when and that it changed); the `user.updated` outbox row; a limit per address on the email; and whether an owner may use it or keeps the owner transfer runbook (PRD section 20). It never clears `is_verified` (K11). (4) **Passkeys for customers (D75; V1, D78; not designed here).** Nothing in this ADR blocks them. They will need: a table for the public keys, under RLS like the tables of K4; more methods on `AuthPort`, which is a change to this ADR (K6); a decision on the name a passkey is bound to, because one made for a workspace's host stops working if that subdomain changes; `lockPersonForSignIn` before the credential is read (K8.4); and a ruling on whether a locked account (K6 item 4) may still sign in with a passkey. (5) The screens (ARCH-04d): the password field and its rule on sign-up; the holding page; the link's page in both browsers; the sign-in page's sentence after three tries | The orchestrator: the `prd/*` PR, the story issues and IAM-11. The architect's proposed lines were returned on 17 Dec 2026 and are not in this repository |
| **D67 to D69 and D79 (17 Dec 2026): what follows outside this ADR.** They overtake every mention of a second email field, of seven marks, of "no resend" and of one email per sign-up (D70, which D79 replaced); where the row for D71 to D77 above says otherwise, that row stands. (1) The PRD, by a `prd/*` PR that Mohsin approves: the two "with a resend option" lines (TEN-01, WEB-05) are right again and stay; the change of address on the holding page, three emails per address in 24 hours and three changes per sign-up, with support for what is left; the address typed once with the domain suggestion; the email verification tool on the V1 list (D68); IAM-01 "Repeated failures are slowed down" and its Backoff row gain the lock (D69, K6). (2) A new story, **INFRA-33**, "Help someone whose sign-up email went wrong, by runbook": the use case and command of K14.6 and the runbook, due before G3; no issue number yet. (3) A new story before G4, "Strangers cannot hold up a real person" (K6, "Known limit"); no issue number yet. (4) Story lines: TEN-01 (#13) builds no second field, and gains the suggestion, the support contact, the two actions of the holding page and the dead-link state that leads to them; IAM-01a (#19) builds no failures notice; IAM-01b (#322) builds the lock, its email and the way out, and sends nothing for an unverified person; INFRA-10 adds `"user".sign_in_locked_at`; WEB-05 (#52) the two `signUp` rules; INFRA-11 (#328) the give-back of `signup_email` and `verification_mail`, how a `report` rule counts a request over its limit, and a way to empty one key's count (K6 rule 6). (5) The screens (ARCH-04d): one email field and the suggestion; "Check your email" with the address, the two actions and the support contact (the words are the product designer's); the dead-link state; the sign-in page's line for everyone and no "locked" state (K6); the lock email. (6) `repo-structure.md` says a command "starts one job"; INFRA-33's command calls its use case directly, because the corrected address may not enter a job payload (K14.6): one sentence there, outside ARCH-09's lane | The orchestrator: the `prd/*` PR, the story issues and the two new stories. The architect's proposed lines were returned on 17 Dec 2026 and are not in this repository |
| **D82 to D84 and the round 4 reviews (17 Dec 2026): what follows outside this ADR.** Where a row above speaks of one text after every 202, of an unchanged answer at the limit of emails or of a dead-link page before the sign-in, this row stands. (1) The PRD, by a `prd/*` PR that Mohsin approves: the limit of three emails said on the holding page; the one-minute wait before "Send the email again" (D82); the address filled in on the two sign-in forms (D84); the exception to SEC-01 for ASVS 5.0.0 requirement 7.5.1, beside the one for 6.2.5; section 15 gains `SessionResponse.verification` and the code `verification_email_limit`; the operator epic on the V1 list (D83). (2) Story lines. TEN-01 (#13): the 422 of both actions and 422 in their `errors`; `verification`; `verification_email_queued_at` set by the three operations that queue the email; the `email` part of the link and the page rule of K14.13; check (m); the `auth_account` check in the email job. INFRA-10: the column `verification_email_queued_at`. WEB-05 (#52): a portal sign-up never touches `verification_mail`, and the plain limit answer is not reused for customers without its own security review. INFRA-33's runbook: before sending, support looks in the audit log for `signup_email.changed`, because the link goes to the present address, which may have been moved. IAM-11: the password before any change of a verified address. (3) The screens (ARCH-04d): the signed-out holding page and the other-device page with the address filled in (D84's words); no dead-link page before the sign-in; the limit text also serves a refused change and a sign-up that sent no email, and the send button stays; the words for the 429 of ten presses (D84). (4) The story that builds the Postmark provider, before G4: link tracking off for every `auth.*` email, with a check on the request it builds (K14.13), and a line on the G4 checklist. (5) `docs/architecture/data-model.md`, outside ARCH-09's lane, at its next edit: the two new `"user"` columns of K4 | The orchestrator: the `prd/*` PR, the story issues and the G4 gate file. The architect's proposed lines were returned on 17 Dec 2026 and are not in this repository |
| ADR 0008 follows K14 and K8 rule 2: **done 17 Dec 2026** (rewritten the same day for D74 and D77; three rows that stood here for D63, on the PRD, the screens and the story lines, are removed because the row for D71 to D77 above replaces them). E4.1 marks five operations and E4.2 seven; `verifyEmail`, `resendVerificationEmail` and `changeSignUpEmail` are in both (D79). E5 lists `POST /auth/sign_up/session` as a public operation, protection `rate_limit`, and `POST /auth/verify_email`, `POST /auth/verify_email/resend` and `POST /auth/sign_up/email` as session operations, with their `access` entry. E8.2's list of responses that set the session cookie, and E8.4's list of new sessions, name `startSignUpSession`, `verifyEmail` and `changeSignUpEmail`. Section 5 ("a public operation never reads the session cookie") names the one exception of K8 rule 2, and IAM-05's check of that line follows | ADR 0008, with this change. IAM-05 (#23) reads the exception in its refinement |
| Story lines that outlive D63 (rewritten 17 Dec 2026; the lines D74 and D77 overtook are removed). `signup_email` counts created workspaces only, and the `workspace.created` actor is `anonymous` (TEN-01, #13). `checkPassword` and `setPassword` for a person with no credential row, and the person lock returns `is_verified` (INFRA-10). The pre-invite test (IAM-07, #25). The fate of a never-verified portal row, the Restricted-mode answer, the floor and the workspace name in the email (WEB-05, #52). The release of an unfinished workspace re-checks `activated_at` (IAM-09, #291). The limiter counts a key with no workspace and gives a place back (INFRA-11, #328) | the orchestrator patches the story issues |
| Story lines from the security review of 15 Dec 2026 (added 15 Dec 2026). (1) `withTenant` opens at `READ COMMITTED`, with its check (ADR 0002 decision 4). (2) A 409 on acceptance ends the invitation and commits; `deactivateUser` and a role change revoke open invitations to the person's address; `invitation.email` has the lower-case check; the failed-claim read; the two check rows above (K9, K10); the revoke locks its rows in `id` order, and each `invitation.revoked` row carries one of the four `reason` codes of ADR 0007 (added 15 Dec 2026). (3) `changePassword` and erasure call `lockPersonForCredentialChange` and join the spy's list (K8.4); each adds its own `reason` code for `session.revoked` to ADR 0007's list in its refinement, because none of the listed codes fits. (4) `revokeSessions` takes the lock itself (K8, K8.4). (5) `advanced.ipAddress.disableIpTracking: true` and the catalog check (K13.5). (6) The one `apps/api` builder of the audit `request` and the source test for `request: null`; the builder takes the client address from INFRA-11's resolution, so INFRA-12 depends on INFRA-11 (ADR 0007 section 3; the last clause added 15 Dec 2026) | (1) TEN-02. (2) IAM-07. (3) WEB-04, PRV-02a. (4) INFRA-10 (the call), IAM-01a (with the audit write). (5) INFRA-10. (6) INFRA-12. The orchestrator patches the story files |

**Questions Mohsin checks at G0: what 11 Dec 2026 changed.** The answers of 9 Dec 2026 stand
except where a line below says otherwise.

1. Question 2 (one account per person per workspace): **unchanged**, and now on one `"user"` row
   with the role on it (D1 (a)).
2. Question 3 (SEC-03 cipher): **no longer a choice.** Two-factor secrets use our own
   AES-256-GCM (K7), which SEC-03 names.
3. Question 6 (the "Not proven" list): **the list and its owners are the paragraph above.**
   TOTP code reuse is IAM-02a's.
4. "We own the three glue pieces" (9 Dec 2026): **now four.** The fourth is two-factor (D1 (a)).
5. New: what an owner can do before verifying their email: **nothing but verify (D30,
   14 Dec 2026, which replaced D4 (a))** (K12; corrected 15 Dec 2026). Since D74 the owner
   has a password from sign-up, and D30's rule is the normal path again (K11).
6. New: if INFRA-10 fails a proof, a new ADR proposes dropping Better Auth (the stop rule).
7. New (13 Dec 2026), accept together with 8: until the owner has verified their email, anyone
   opening the workspace's help centre, web form or chat widget sees the same "not found" as
   for a workspace that does not exist, and mail sent to it is treated as mail to an unknown
   address. The sign-in, password reset and verification operations still answer (K12 item 2
   says what each does there); nobody
   can be invited before the owner verifies (D30; corrected 15 Dec 2026). Recommended: accept.
   **A real choice inside it, decided by Mohsin: six (D60, 17 Dec 2026). How many operations
   stay open before the owner verifies (K12 item 2; added 15 Dec 2026).** Six (chosen): sign
   in, verify the email, request and confirm a password reset, plus the two second-step
   sign-in operations, which cannot succeed in that state; nothing is weakened, and they are
   a cushion against a lock-out. Four (the architect's recommendation): without those two.
   Eight (D16 as written): plus the two invitation operations; one layer of defence goes, and
   IAM-07 must then refuse to create an invitation in an unverified workspace, with its own
   test. Four and six cost the same three story lines; eight costs that one extra check.
   Mohsin: "If the additional 2 screens don't ever get used, then that's fine, and we can
   always switch them off if we don't need them, or if testing proves that the 2 extra steps
   aren't needed." What would reopen it: testing shows the two second steps are never reached
   before activation (then four, by a decision and a story change), or letting an unverified
   owner invite (then eight, which reopens D18). **D63 added a seventh and D70 removed it again: six (question 12). One of the six
   changed with D74 and D77 (question 19).**
8. New (13 Dec 2026): old sign-in records are deleted once a day. An expired session and a
   used or expired link go at once. **An invitation that was accepted, cancelled or has
   expired is kept for 30 days and then deleted (decided, D15, 13 Dec 2026; corrected
   15 Dec 2026).** The reason for 30 days: the time the audit log keeps an IP address (K13).
9. New (15 Dec 2026), accept together: an invitation link stops working for good when its
   use is refused because the person is already on the team, and when an admin removes the
   person or changes their role. The admin sends a new invitation if one is wanted. It costs
   one more click in a rare case and closes a way back in for someone who was removed (K9,
   K10). Recommended: accept. What would change it: admins often re-inviting by mistake.
10. **Answered by Mohsin, D65, 17 Dec 2026: accepted for the demo, and looked at again
    before G4.** New (17 Dec 2026), a choice with a risk (corrected 17 Dec 2026, code review finding 5
    and security review finding 4 of PR #326: it was offered as "accept together", named no
    risk, and credited the PRD with the 7 and 90 days). Someone who closes the browser
    without signing out is still signed in when it opens again, until they have been away
    12 hours (staff) or 30 days (customers), and never for more than 7 days (staff) or
    90 days (customers) in all. **The risk:** on a shared computer the next person can open
    that account, and for staff that means customers' tickets. Signing out ends it at once.
    Where the numbers come from: the 12 hours and 30 days are the PRD's (IAM-01, Rules).
    The PRD names no other way a session expires, so it implies this behaviour without saying
    it. The 7 and 90 days are step 2 default 7 and are not in the PRD (K6).
    - **Accept for the demo, and decide again before G4 (recommended).** No cost now.
    - Staff are signed out when the browser closes; customers are not. Staff then sign in,
      with their second factor, after every restart of the browser.
    - Everyone is signed out when the browser closes. A customer then signs in on every
      visit, whatever the 30 days say.
    What would change the recommendation: agents who share computers. A "keep me signed in"
    box would be a fourth way; IAM-01a puts it out of scope today.
11. **Overtaken by D74 and D77, 17 Dec 2026.** The question was what becomes of the hold
    of D30 once nobody could sign in before verifying (D63); Mohsin kept it as a safety
    net (D65). The password is typed at sign-up again, so the hold is the normal path:
    a new owner waits on the holding page until the address is verified (K11).
12. **Answered by Mohsin, D65, 17 Dec 2026: seven. Changed by Mohsin, D70, the same day:
    six again.** The question was how many operations answer before the owner has
    verified. D70 removed "send the link again", so the count of D60 stands. What each of
    the six does before the owner verifies is in K12 item 2; one of them changed with
    D74 and D77 (question 19). D79 brought "send the link again" back as an operation of
    the waiting session, which is not one of the six: an owner whose link ran out gets a
    new one from the holding page (K14.6).
    What would reopen it: testing shows that some of the six are never reached; then
    fewer, by a decision and a story change.
13. **Answered by Mohsin, D65, 17 Dec 2026: accepted, except the number of emails. Changed
    by D67, D68 and D79 the same day: the address is typed once, and at most three
    confirmation emails go to one address in 24 hours (question 22).** New
    (17 Dec 2026, from D63), accept together, each with a sensible default (K14):
    - **Superseded by D74 and D77:** "after choosing the password on the link's page, the
      person is signed in straight away". The password is typed at sign-up, and the link
      signs the person in from the browser that signed up (K14.4).
    - A signup that is never finished keeps its workspace name for **7 days**, then it is
      deleted and the name is free again (built by IAM-09, before G4).
    - One email address can be named in **3 workspace sign-ups a day**; the fourth is
      refused until the next day.
    - At most 3 confirm-your-email emails go to one address in 24 hours in total, the
      first one included (D65; D70 removed it and D79 brought it back). A stranger who
      knows an address can use up its three sign-ups or its three emails; its holder is
      then refused a new workspace, or sent no email, until a place is free, for as long
      as the stranger keeps doing it (K14.12, question 22).
    - The email with the link never shows the name or the workspace name somebody typed.
    - When someone creates a portal account for an address the team already knows as a
      customer, the name they typed is not used; the customer keeps the name on record.
    - The audit log says a workspace was created by "someone not yet proven", and names the
      owner from the moment they use the link.
    Recommended: accept. What would change it: people in demos taking longer than 7 days
    to open their mail (then 30), or sign-ups blocked by the 3-a-day limit.
14. **Answered by Mohsin, D69, 17 Dec 2026: the account is locked, and the person must
    reset the password to get back in.** The question (17 Dec 2026, security review of
    PR #326) was what repeated wrong passwords should do; the recommendation had been to
    slow each try and accept the limit for the demo. The rule is K6 item 4, and
    the number is three (D71, question 16). What stays true from the old answer: a
    stranger can do this to a known address on purpose; they see nothing and get in
    nowhere, and anyone already signed in is not affected. The remedy is a story due
    before G4, "Strangers cannot hold up a real person" (K6, "Known limit").
15. **Back with D79, as question 22, and answered there (D84)** (D70 had removed it). The
    question was what happens when an address has already had its three confirmation
    emails that day: the holding page says so. The fourth
    workspace sign-up for one address in a day is still refused out loud (question 13).
16. **Answered by Mohsin, D71, 17 Dec 2026: three.** The third wrong password in a row
    locks the account. There is no time window, and a successful sign-in or a new
    password starts the count again (the orchestrator's reading, told to him the same
    day). The waits that grew with one account's failures are gone with it; the waits
    per IP address stay (K6 items 3 and 4). The architect had recommended ten in
    15 minutes. What comes with three: an honest person who mistypes three times must
    reset the password, and a stranger can lock a known address with three requests
    (K6, "Known limit").
17. **New (17 Dec 2026, from D69 and D71), accept together; each is the safer default.**
    - No answer from the server says "your account is locked". It says "Email or
      password is incorrect", as for any wrong password. After three failed tries on the
      sign-in page, whoever they were for, the page shows everyone: "After three wrong
      passwords, an account is locked. Reset your password to sign in." (This wording
      was told to you on 17 Dec 2026 and you did not object; it is not recorded as your
      decision.) The person is also told by email. If the server said "locked" for real
      accounts only, a stranger could use it to find out which email addresses have
      accounts with a business.
    - Someone who is locked before confirming their email address gets no lock email:
      the only emails an unconfirmed address gets are confirmation emails, at most three
      in 24 hours (D79).
    - That email is sent once per lock and holds a link to the reset page, not a reset
      link of its own. A stranger who keeps going causes one email, not a stream.
    - Someone who is locked but still signed in on another device can also unlock by
      changing their password there. Nothing else unlocks: not waiting, and not an
      admin; an admin tells the person to use "Forgot password".
    - A stranger who asks for password resets in someone's name can replace the link in
      their mailbox at most three times an hour; the newest email always works.
    Recommended: accept. What would change it: locked people who do not read the email
    and give up (then say "locked" on the page, and accept that it shows a stranger
    which addresses have accounts).
18. **Answered by Mohsin, D72, 17 Dec 2026: 24 hours.** People confirm straight away
    because they want to start. The architect had recommended 7 days. A link that runs
    out is replaced from the holding page (D79; K14.8).
19. **Told to Mohsin on 17 Dec 2026 (from D74 and D77); not recorded as his decision.
    None changes a screen.**
    - After the sign-up form, the browser is passed to the new workspace's address with a
      one-time code that lives five minutes. That is what lets it show the holding page
      as you, and later go straight in from the link. Without it the browser that signed
      up would have to sign in once more. It adds one operation that answers before the
      owner has verified and takes "verify email" off that list, because verifying now
      needs the waiting session; the count stays six (K12, K14.3).
    - Verifying signs out every other waiting browser. A laptop left on the holding page
      goes to the sign-in page once the link was used on the phone (K14.3).
    - On another device the link's page says "Email address verified" before our records
      say so; the account opens when the sign-in that follows succeeds. The heading is
      your wording (D77) and stays (K14.4).
    - The link support sends lets the person set a new password. So someone helped by
      support chooses a password a second time. It is what makes one answer safe whether
      the person forgot the password, was locked or cannot reach the mailbox they typed
      (K14.6).
    - A password needs no lower-case letter, and a space or an emoji counts as its symbol
      (K14.2).
    Recommended: accept. What would change it: the hand-over failing often in testing
    (then the person signs in once more after the form).
20. **Answered by Mohsin, D79, 17 Dec 2026: support only** (the orchestrator's reading of
    "contacting support is an option", told to him the same day). The question was what
    someone can do who forgets the sign-up password, or is locked, before confirming the
    address. "Forgot password" sends such a person nothing, because nobody has proven the
    address and an unconfirmed address is sent confirmation emails only. They write to
    support, who sends a link to set a new password (K14.6, K14.7). In the browser that
    signed up, the confirmation link still works even when the account is locked. What
    would reopen it: many such requests to support.
21. **New (17 Dec 2026), a real choice that waits for WEB-05 (phase P4): how does a
    customer's browser go "straight in" from the link without showing a stranger who
    already has an account?** A new workspace has no earlier accounts, so the question
    does not arise for owners. On a business's portal it does (K14.1).
    - **A sign-up cookie that only the link's page can use, given to every sign-up
      (recommended).** Straight in from the browser that signed up, and no answer tells a
      known address from a new one. Cost: about one more dev-day in WEB-05. A customer
      who signs in on another device before confirming sees "incorrect", not the holding
      page. The sign-up cookie counts only for the sign-up whose password stands; a
      later sign-up makes the older cookie useless.
    - The same as for owners. No extra work. Risk: whoever submits a sign-up can find
      out, by then signing in, whether that address already had an account with the
      business; each try sends the address one email. The waiting session would also
      show that person the name the business has on record, not only that the address
      is known.
    - No "straight in" for customers: the link always leads to the sign-in form. No
      extra work and nothing shown. It changes D77 for customers.
    Whichever is chosen, nothing stored about a person is shown before they verify.
    What would change the recommendation: a decision that it does not matter who can
    learn that an address is a business's customer.
22. **Answered by Mohsin, D84, 17 Dec 2026 (the words by D82), in the first three
    points. The two points after them are still proposed, and the last two were told to
    him in this text and are not recorded as his decision.** The question came from D79.
    - **Answered: when an address has already had its three emails in 24 hours,** a new
      sign-up still succeeds, and the holding page says that no email can be sent to
      this address for now. "Send again" and "change address" say the same and change
      nothing. This lets somebody who typed an address learn that it was used for
      sign-ups that day, which the limit of 3 sign-ups a day already shows. It never
      says by whom or for which workspace. The other way was to say nothing, and an
      honest person would wait for an email that never comes (K14.6, K14.12).
    - **Answered: changing the address does not ask for the password again.** Risk:
      someone at an unattended computer that shows the holding page can move the
      sign-up to a mailbox of their own; what they get is a workspace that is still
      empty. It is a named exception to the security standard the PRD promises (OWASP
      ASVS 5.0.0 requirement 7.5.1). It ends when the address is verified and does not
      cover changing a verified address later (IAM-11), which will ask for the
      password (K14.6).
    - **Answered: the sign-in form already has the email address filled in,** on a
      holding page that was signed out and after the link was opened on another device.
      How it is done is the architect's, told here and not recorded as your decision:
      the link in the email carries the address beside its code. It only fills the
      field: it can be changed, it proves nothing, and the link never sends it to our
      servers. Cost: none in money; the mail provider's click tracking must stay off
      for these emails. The other way, asking our server which address a link belongs
      to, would let anyone with a link ask (K14.13).
    - **Proposed:** the limit of 3 workspace sign-ups a day for one address
      (question 13) stays beside the limit on emails and still refuses out loud.
      Without it, one address could be named in any number of unfinished workspaces.
      Recommended: accept.
    - **Proposed:** one connection can use the two buttons ten times an hour in all.
      Recommended: accept ten. Fewer stops an honest person who mistypes twice and
      presses "send again" a few times; more lets one sender cause more mail.
    - Told, not recorded as a decision: changing the address signs out every other
      browser that was waiting for that sign-up, and every earlier link stops working
      at once.
    - Told, not recorded as a decision: the audit log records that the address was
      changed and by which waiting session, never the addresses.
    What would change it: sign-ups taken over from unattended computers (then the
    password field), or people who find out through the limit message that somebody
    else used their address and complain (then say nothing again).

## Context

ADR 0001 chose Better Auth 1.7 only if a spike proved per-tenant customer accounts: the same email
at two workspaces must be two accounts that cannot see each other, enforced by Postgres row-level
security (RLS), not by application filters. Better Auth's own model is one global user per email,
so this was not a given. If it failed, the fallback was our own thin layer.

## Options

| Option | For | Against |
| --- | --- | --- |
| A. Better Auth 1.7, per-tenant rows, RLS underneath (chosen) | Passed all 5 spike tests. Password, TOTP, lockout, linking and OAuth flows are maintained by someone else. | Three pieces of our own glue (below) that must be re-tested on every Better Auth upgrade. |
| B. Fallback: Arctic, otplib, argon2id, sessions in Postgres | No glue; we control every query. | We write and own sign-in, reset, TOTP, lockout and OAuth state handling: our estimate is 2 extra weeks, plus more security-review surface. |
| C. Better Auth as shipped: global users plus its organisation plugin | Least code. | One email is one account across all workspaces. Fails the story and CLAUDE.md rule 4. Rejected. |

## Decision

Use **option A**. Pin `better-auth` and `@better-auth/drizzle-adapter` to exactly `1.7.29`.

1. **Superseded (ARCH-06, K1: the table is `"user"`; the rule stands).** **One account per person per workspace, for customers and agents alike.** `auth_user` has
   `tenant_id` and `UNIQUE (tenant_id, email)`. Email is never unique globally.
2. **Superseded (ARCH-06, K2: no `membership`; the role is `"user".role`; the rest stands).** **An agent is an account plus a row in our own `membership` table** (`tenant_id`, `user_id`,
   `role` in `owner`, `admin`, `agent`). A customer has no membership row. Better Auth's
   organisation plugin is **not** used: it assumes global users. "Organisation" in ADR 0001 means
   the tenant. A person who works at two workspaces has two accounts, each with its own password
   and TOTP.
3. **Superseded (ARCH-06, K4: the table list and `app_tenant_id()`; the RLS rules stand).** **Better Auth never sees `tenant_id`.** Every auth table (`auth_user`, `auth_session`,
   `auth_account`, `auth_verification`, `auth_two_factor`, `membership`) has
   `tenant_id uuid NOT NULL DEFAULT app_tenant_id()`, `ENABLE` and `FORCE ROW LEVEL SECURITY`, and
   one policy with both `USING` and `WITH CHECK (tenant_id = app_tenant_id())`. `app_tenant_id()`
   returns `NULLIF(current_setting('app.tenant_id', true), '')::uuid`, so an unset tenant reads
   nothing and writes fail. Child tables use composite foreign keys `(tenant_id, user_id)`, so a
   row can never point across tenants. All of this is raw SQL in a migration, not Drizzle.
4. **Superseded (ARCH-06, K6: no transaction per request; the caller's `tx` through the port; the last two sentences stand).** **Better Auth runs inside the request's tenant transaction.** Its Drizzle adapter is given a
   tenant-bound database object that forwards every call to the transaction opened for the
   current request (found through `AsyncLocalStorage`) and throws if there is none. The tenant
   comes from the request host, before any auth code runs. The API connects as a role that is
   `NOSUPERUSER NOBYPASSRLS`.
5. **Session cookie cache stays off** (`session.cookieCache.enabled: false`). With it on, a cookie
   would be accepted without the database lookup that makes it worthless at another workspace.

### How SEC-03 is met

| Requirement | How | Checked in the spike by |
| --- | --- | --- |
| Passwords argon2id | `emailAndPassword.password.hash` and `verify` replaced with `node:crypto` `argon2` (`argon2id`, 19 MiB, 2 passes, 1 lane, 16-byte salt, PHC string). Better Auth's default is scrypt. | 8 of 8 stored passwords start `$argon2id$v=19$` |
| **Superseded (ARCH-06, K7: our own AES-256-GCM).** TOTP secrets encrypted at rest | Better Auth's two-factor plugin encrypts the secret with a key derived from the versioned `secrets` option, read from the environment. | 2 of 2 stored secrets are `$ba$1$...` ciphertext that decrypts to the working secret |
| Session tokens stored hashed | Better Auth 1.7.29 stores them in plain text and we found no option to change it. A wrapper around the adapter replaces `session.token` with its SHA-256 hash on every write and lookup. | 8 of 8 stored tokens are 64 hex characters; 0 raw tokens found in the database |

**Superseded (ARCH-06, K7: no gap is left).** **Gap against the PRD wording.** SEC-03 says AES-256-GCM. Better Auth 1.7.29 uses
XChaCha20-Poly1305 with a 256-bit key (read in `dist/crypto/index.mjs`). Both are authenticated
encryption of equal strength. Recommendation: Mohsin amends SEC-03 to "AES-256-GCM or
XChaCha20-Poly1305". The alternative is our own AES-256-GCM storage for the secret (about 1 day).

### Linking policy (IAM-03)

- A provider callback that arrives **with** an authenticated session links the provider identity
  to **the session's user**. The link is the row `(tenant_id, provider_id, account_id)` where
  `account_id` is the provider subject. The email in the callback is not used to choose the
  account, so it may differ from the account email (`allowDifferentEmails: true`).
- A callback **without** a session, or with a forged one, links nothing and creates nothing
  (`disableImplicitLinking: true`, `trustedProviders: []`, provider `disableSignUp: true`).
- `UNIQUE (tenant_id, provider_id, account_id)`: one provider identity, one account per workspace.

### Where the code lives

Production auth lives **only** in `apps/api/src/auth/`; nothing else imports `better-auth`.
Capability checks are **pure functions** in `packages/domain/src/permissions/`.

| Spike file | Production home | Owner story |
| --- | --- | --- |
| **Superseded (ARCH-06, owner: INFRA-10).** `auth.ts` (Better Auth options), `session-token-hash.ts`, `crypto.ts` (argon2id) | `apps/api/src/auth/` | IAM-01, IAM-02 |
| **Superseded (ARCH-06, home: `@helpdesk/db/tenant`, ADR 0002).** `tenant-db.ts`: `withTenant` | the tenant transaction in `packages/services` | ARCH-01a |
| **Superseded (ARCH-06, owner: INFRA-10; bound per call, K6).** `tenant-db.ts`: tenant-bound database for the adapter | `apps/api/src/auth/` | TEN-01 |
| **Superseded (ARCH-06, owner: INFRA-10; tables: K4).** `schema.sql` (tables, RLS, role grants) | `packages/db/migrations/` raw SQL | ARCH-01a |
| **Superseded (ARCH-06, owner: INFRA-10).** `schema.ts` (Drizzle tables, no `tenant_id` property) | `packages/db/src/schema/` | ARCH-01a |
| **Superseded (ARCH-06, K2, K9: reads `"user".role` from the principal).** membership check after sign-in | `requireCapability()` in `apps/api/src/auth/` loads the `membership` role and passes it to a pure function in `packages/domain/src/permissions/` (role and capability in, boolean out, no I/O) | IAM-05 |
| `mock-google.ts`, the tripwires in `harness.ts` | `packages/testing` | test-engineer |

### What later stories build on

- **Superseded (ARCH-06, K3: the first `"user"` row with role `owner`).** **TEN-01** creates the tenant, the first `auth_user` and its `owner` membership in one tenant transaction.
- **Superseded (ARCH-06, K5: reset uses our own tokens; the rest stands).** **IAM-01** uses Better Auth email sign-in and reset. "A session from one workspace does not open another" is the RLS behaviour proven here: the session row is invisible, so the request is signed out.
- **Superseded (ARCH-06, K7).** **IAM-02** uses the two-factor plugin with lockout of 5 wrong codes for 15 minutes (configured in the spike, not tested).
- **IAM-03** follows the linking policy above; `auth_account` is the PRD's `identity_link`.
- **Superseded (ARCH-06, K9, K10).** **IAM-07** invites by creating an `auth_user` plus `membership` in the inviter's tenant, and deactivates by deleting the membership and the user's sessions.

## Consequences

- **Forecast.** Prevents one workspace reading or taking over another's accounts, and a second auth rewrite. Cost to change later: the per-tenant account model is a one-way door once real users exist; swapping Better Auth for option B behind `apps/api/src/auth/` is expensive but possible because the tables are ours. Revisit if a Better Auth release breaks the wrapper or tenant-bound database twice, or if customers ask for one login across workspaces.
- **Superseded (ARCH-06, K6, K7: also the port; we own four pieces).** **Our glue, re-tested on every upgrade:** the tenant-bound database, the hashed-token wrapper, the argon2id functions. Renovate must not auto-merge `better-auth`.
- **Limit of the wrapper:** a session read by anything other than its token returns the hash. IAM-04 (list and end sessions) must work by session id.
- **Release age.** 1.7.29 was published 28 Nov 2026, 11 days before the spike, so it meets the 7-day `minimumReleaseAge`. 1.7.30 (7 Dec 2026) does not until 14 Dec; do not use it before then.
- **Node.** `crypto.argon2` needs Node 24 or later. The project runs Node 26 (ADR 0001); Node 22 fails.
- **G4 cloud move:** nothing here blocks it. Sessions are in Postgres and there is no per-process state. The `secrets` list can be loaded from a secrets manager at boot (**superseded, ARCH-06:** the cookie-signing key, the two-factor key list and `RECOVERY_CODE_KEY`, K7). SEC-08 rate limits must be kept in Valkey so they hold across more than one API instance.

## How it is tested (fitness checks)

1. **Superseded (ARCH-06, INFRA-10 ports test 1 and the tripwires; IAM-02a replaces the two TOTP tests; the linking tests port with IAM-03).** The 5 spike tests and the tripwires are ported to `apps/api/src/auth/*.integration.test.ts` by TEN-01 and IAM-01 to IAM-03, and run in `pnpm verify`.
2. A boundary rule fails the build if anything outside `apps/api/src/auth/` imports `better-auth`. `repo-structure.md` states the rule, but no script or lint rule on `main` enforces it yet (checked 9 Dec 2026). The story that first adds `better-auth` to `apps/api` (TEN-01) must add the check to `scripts/check-boundaries.mjs`. **Superseded (ARCH-06):** INFRA-03 adds the check.
3. TEN-02's tests fail if an `auth_*` table lacks a forced policy or the API role can bypass RLS.

## Not proven by the spike

> **Superseded by ARCH-06 (see the amendment at the top of this file):** the list as it now stands, with the story that owns each item, is at the end of the amendment. The lines below are the spike's record of 9 Dec 2026.

- Finding the tenant from the request host before sign-in (the spike asked each tenant in turn), and creating a tenant as the app role (the spike used the migrator). ARCH-01a and TEN-01 own both.
- The refusal "this account has no membership here" for a customer using agent sign-in in the same workspace. The wrong-workspace test was refused earlier, as an unknown email.
- TOTP code reuse. The enrolment code and the first sign-in code were the same code in one 30-second window and both were accepted. IAM-02 "A code cannot be used twice" needs its own last-used check.
- Lockout, recovery codes (and that they are encrypted), admin reset of a second factor, password reset, email verification, invitations, session expiry, secret rotation.
- Signing in with an already linked Google identity; the duplicate-link refusal; Apple; "agents cannot link"; password confirmation before linking.
- Rate limits (SEC-08), argon2id cost under load, and the Socket.IO handshake (ARCH-02b).

## Evidence

> **Read with the ARCH-06 amendment at the top of this file:** this section records the spike as it ran on 9 Dec 2026, with `auth_user`, a `membership` table and Better Auth's two-factor plugin. It is the evidence for option A, not the design: the design is rules K1 to K14.

Evidence commit (last commit containing `spikes/auth/`): `2c80ab0cc86396531b09f706d217190e2b7ee97f` on
`story/ARCH-02c-auth-spike`. Node 26.14.0, pnpm 12.26.0, `postgres:18.7-alpine`, 9 Dec 2026. The test file
is unchanged from `208b465`. Google was an in-process mock; 0 outbound requests were attempted.

To rerun: check out that commit, then in `spikes/auth/` run `pnpm install --frozen-lockfile` and
`pnpm test`. The story's `pnpm install --ignore-workspace` installs the same packages but exits 1 with
`ERR_PNPM_IGNORED_BUILDS`: with that flag pnpm 12 ignores the spike's own `pnpm-workspace.yaml`,
which denies three unneeded build scripts and sets the release-age guard. That file lists no
packages; it only makes the spike its own pnpm root. The root `package.json`,
`pnpm-workspace.yaml` and `pnpm-lock.yaml` were not touched.

Spike-only dependencies (none added to the root): `better-auth` 1.7.29, `@better-auth/drizzle-adapter`
1.7.29, `drizzle-orm` 1.0.0-rc.6, `pg` 8.23.1, `jose` 6.2.3, `testcontainers` and
`@testcontainers/postgresql` 12.2.2, `vitest` 5.1.2, `typescript` 7.0.2, `@types/node`, `@types/pg`.

Full output of `pnpm --dir spikes/auth test`:

```text
$ vitest run

 RUN  v5.1.2 /Users/mohsin/code/helpdesk/.claude/worktrees/agent-a98c2f2c0f67cb50f/spikes/auth


 Test Files  1 passed (1)
      Tests  5 passed (5)
   Start at  10:28:19
   Duration  2.13s (tests 83%, import 16%)
```

Full output of the same run with `--reporter=verbose` (names each test and prints the tripwire line):

```text
$ vitest run --reporter=verbose

 RUN  v5.1.2 /Users/mohsin/code/helpdesk/.claude/worktrees/agent-a98c2f2c0f67cb50f/spikes/auth

 ✓ auth-spike.integration.test.ts > @ARCH-02c Auth spike proves per-tenant customer accounts > @ARCH-02c same email in tenant A and B gives two accounts, and neither session reaches the other under RLS 96ms
 ✓ auth-spike.integration.test.ts > @ARCH-02c Agent sign-in with TOTP > @ARCH-02c a valid password and TOTP code creates a session for the agent organisation only 109ms
 ✓ auth-spike.integration.test.ts > @ARCH-02c Agent sign-in with TOTP > @ARCH-02c a wrong TOTP code or wrong password creates no session 104ms
 ✓ auth-spike.integration.test.ts > @ARCH-02c Linking a Google account needs a signed-in session > @ARCH-02c a Google callback without a session links nothing, even when the email matches 57ms
 ✓ auth-spike.integration.test.ts > @ARCH-02c Linking a Google account needs a signed-in session > @ARCH-02c a link is keyed on the session user, not on the email in the callback 45ms
stdout | auth-spike.integration.test.ts
[auth-spike evidence] {"appRole":{"rolsuper":false,"rolbypassrls":false},"usersStored":8,"usersVisibleWithoutTenant":0,"sessionsStored":8,"sessionTokensStoredAsSha256":8,"rawSessionTokensFoundInDatabase":0,"passwordsStored":8,"passwordsStoredAsArgon2id":8,"totpSecretsStored":2,"totpSecretsStoredEncrypted":2,"outboundRequestsRefused":0,"outcomes":{"agentSignInRefused":{"INVALID_EMAIL_OR_PASSWORD":2,"INVALID_CODE":1},"googleSignInWithoutSession":{"account_not_linked":2,"signup_disabled":2},"googleLinkWithForgedSession":{"HTTP 401":2},"googleLinkWithSession":{"ok /linked":2}},"runId":"44ea836c-363e-4e3a-97b8-d0b61b08ae29"}


 Test Files  1 passed (1)
      Tests  5 passed (5)
   Start at  10:28:22
   Duration  1.89s (tests 88%, import 12%, transform 1%)
```

| Scenario | What ran | Result |
| --- | --- | --- |
| Auth spike proves per-tenant customer accounts | Same email signed up at A and B through Better Auth. Each session read and updated its own row; reading or updating the other's row returned nothing and changed 0 rows, with no tenant filter in the query. | pass (1 test) |
| Agent sign-in with TOTP | Agent with a membership and TOTP at A signed in with password and code; the session row names A and read nothing at B; sign-in at B, a wrong code and a wrong password were refused. | pass (2 tests) |
| Linking a Google account needs a signed-in session | Callback with a matching email and no session, then a forged session: no link. Same callback with the customer's session: linked by subject. A signed-in user presenting another user's email: link landed on the session user only. | pass (2 tests) |

## Questions Mohsin checks at G0

> **Amended by ARCH-06 (see the amendment at the top of this file):** what 11 Dec 2026 changed in the answers to questions 2, 3 and 6 is recorded there (D1 (a)). The questions below are kept as they were asked.

1. Do you accept Better Auth 1.7.29 with the three pieces of our own glue, over the fallback?
2. Do you accept that agents, like customers, have one account per workspace, so a person at two workspaces signs in separately with a separate TOTP?
3. Do you amend SEC-03 to allow XChaCha20-Poly1305 for TOTP secrets, or do we build AES-256-GCM storage?
4. Is the linking policy right: links only from a signed-in session, keyed on the provider subject, and the provider email may differ?
5. Is the placement right: Better Auth only in `apps/api/src/auth/`, capabilities pure in `packages/domain/src/permissions/`?
6. Are you content that the "Not proven" list is covered by TEN-01, IAM-01 to IAM-04, IAM-07, ARCH-01a and ARCH-02b, with TOTP code reuse added to IAM-02?
