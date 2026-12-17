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
- **Changed by D63 (Mohsin, 17 Dec 2026; ARCH-09):** a person chooses their password only
  after their email address is verified. Signup takes no password. K14 is new and holds the
  whole rule; K5, K6, K8.4, K11, K12 and their checks are corrected where they stand, each
  marked "D63". D63 overtakes parts of D30 and D60; those lines are marked "changes D30" or
  "changes D60", and questions 11 and 12 put them to him. **Mohsin accepted both on
  17 Dec 2026 (D65)**, set the limit on sign-up emails (K14.12) and decided that the email
  address is typed twice at workspace sign-up (D66, K14.1). Questions 14 and 15 are open.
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
| Not a step 2 answer: decision D63 (17 Dec 2026), from the security review of PR #326, finding 1: the password is chosen only after the email address is verified | K14; K5.6, K11 and K12 as corrected | ADR 0007 (the actors), `tenancy-sequence.md` (the second diagram) |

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
`packages/db/migrations/`, 12 Dec 2026).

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
| When the password is chosen (D63, 17 Dec 2026; K14) | (b) Only after the email address is verified: signup takes no password, and the page the link opens asks for one (chosen by Mohsin, D63) | No password exists that a stranger could have chosen, so a click by the address holder can never make a stranger's password work; one mechanism, the shape of an accepted invitation (K10); signup has one field less | PRD TEN-01 and WEB-05 change (ten scenarios and one definition); the signup and verify screens are redrawn (ARCH-04d); resend becomes a public operation; the hold of D30 can no longer be reached in normal use |
| | (a) The password is typed at signup and typed again on the verify page (the security reviewer's proposal) | The smallest change to the screens | Two secrets to reason about before verification, and a reset started by a stranger has to be handled apart (Mohsin's concern, D63) |
| | (c) A "Yes, this was me" button on the verify page | Cheapest | People press it; the finding stays open |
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
  | `auth_two_factor`, `auth_recovery_code` | K7 | IAM-02a |
  | `invitation` | One row per invitation, with `token_hash`; no person exists until it is accepted (K10) | IAM-07 |

- **K5. Our own tokens.** Email verification, password reset and the pending second step of
  sign-in use `auth_token (tenant_id, id, user_id, purpose, token_hash, expires_at, used_at,
  created_at)`, `UNIQUE (tenant_id, token_hash)`. `purpose` is `email_verification` (24 hours),
  `password_reset` (60 minutes, PRD IAM-01) or `two_factor_pending` (5 minutes). An invitation's
  token is `invitation.token_hash` (7 days, PRD IAM-07).
  1. A token is 32 random bytes, base64url. Only its SHA-256 (hex) is stored.
  2. It is claimed by one statement:
     `UPDATE auth_token SET used_at = $now WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > $now RETURNING user_id`.
     `$now` comes from an injected clock, never from SQL `now()`.
  3. Issuing a token deletes that person's unused tokens of the same purpose, so a resend kills
     the older link.
  4. A link carries the token in the URL fragment (`#token=`); the page sends it by POST. The
     host is built from the stored `tenant.subdomain` and `APP_BASE_DOMAIN`, never from a request
     header.
  5. Better Auth's `emailVerification`, `sendResetPassword` and `requireEmailVerification` stay
     unset.
  6. **An `email_verification` token is also the only way to a first password** (D63,
     17 Dec 2026): `verifyEmail` claims it and sets the password in one transaction, and
     opening its link changes nothing (K14.3 and K14.4). No `password_reset` token is issued
     for a person whose `is_verified` is false (K14.7).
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
  credential row when the person has none (D63, 17 Dec 2026, K14: a person has no password
  until their email address is verified). A fourth method needs a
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
  3. **A full backoff answers 429 with the delay it would have imposed.** A sign-in that
     meets IAM-01a's held-request cap (three requests already waiting on the account's key
     or on the IP address's key, below) answers 429
     `rate_limited` with `Retry-After` set to the delay that request would have waited: the
     larger of its per-account delay and its per-IP-address delay, the number the backoff
     itself uses, in whole seconds and never under 1. It is not INFRA-11's formula (the
     time until the oldest counted request leaves the window), which here could say
     15 minutes. ("Address" alone is not used in this item: an account is counted under its
     email address, a sender under its IP address; corrected 17 Dec 2026, code review of
     PR #326, finding 4.)

     **An attempt is counted when it arrives, in one atomic step** (corrected 17 Dec 2026,
     security review of PR #326, finding 2: counted after the password check, attempts sent
     together all read the same low count and none was delayed). Before the delay and
     before the password is read, one atomic step in Valkey reads the per-account count and
     the per-IP-address count, works out the place this attempt would take in each (the
     count plus one) and the delay for it (IAM-01a's schedule, the larger of the two), and
     then does exactly one of two things:
     - the delay is above zero and three requests are already waiting on the account's key
       **or** on the IP address's key: it adds nothing and reports "full" with that
       delay. The request answers the 429 above. It is not counted, because no password
       is checked for it;
     - otherwise it adds the attempt to both counts and, when the delay is above zero, to
       the waiting requests of **both** keys, whichever count set the delay, and returns
       the delay. The request waits it, holding no database connection, and only then is
       the password checked.

     So each key has its own three waiting places, and a request that waits takes one on
     each (corrected 17 Dec 2026, security review finding 2 and code review finding 14 of
     PR #326: "that key" could be read as the key that set the delay, and a sender delayed
     by its own IP address's count would then have waited outside the account's three
     places). The account's three places are the cap on guesses for that account,
     whoever sends them.

     An attempt takes its own entry out of both counts only once its transaction has
     committed a session or a pending second step. Every other outcome leaves it there: a
     wrong password, a right password that is refused (a deactivated person, K9), and an
     attempt whose transaction fails (corrected 17 Dec 2026, security review finding 4:
     "a correct password takes its entry out" let a refused right password go
     uncounted). A waiting place ends with its own
     delay and has its own expiry, so a process that dies leaves no place taken for good.
     So attempts sent together each get a different place, and an attempt cannot avoid
     being counted by failing. An email address with no account is counted and delayed
     like any other, so neither the delay nor the header says whether an account exists.
     G4: the step touches several keys of one workspace at once; on a clustered Valkey
     they must share a hash slot. I could not verify whether INFRA-11's
     `buildRateLimitKey` writes a hash tag; IAM-01a checks it and says so in its PR.

     **Known limit** (added 17 Dec 2026, security review of PR #326, finding 3). The
     count and the three waiting places of one account are shared by everyone who tries
     that account, so a stranger's failures can delay the holder's own new sign-in, or
     have it answered 429. It ends no open session and shows no data. The shared cap is
     also what holds a guesser with many IP addresses to a few guesses a minute per
     account, so it is not simply made per IP address. Whether the limit is accepted is
     Mohsin's (question 14). The remedy the security reviewer proposes, counting a
     browser that has signed in to the account before apart from strangers, is a
     follow-up story and is not designed here.

  Forecast: prevents a cookie that outlives its session or loses `__Host-`, and a client
  told to come back at a time the backoff does not mean. All three are cheap to change; a
  new cookie name signs everyone out once. No cost in money or operations. Nothing here
  rests on one process or a local path: the counts are in Valkey, so G4 is not affected.
  Revisit item 2 if Mohsin wants a closed browser to sign a person out (question 10).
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
     `two_factor_enabled`, `recovery_codes_regenerated`, `admin` or `invitation_accepted`;
     the list, with the stories, is in ADR 0007's amendment) and `sessions_revoked` (the count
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
     public operation: `signIn`, the two second-step use cases, `verifyEmail` (K14.4) and
     `acceptInvitation`. The handler passes the ID of the live session that the request's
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
       `SELECT id FROM "user" WHERE ... FOR KEY SHARE`. Every use case that creates a session
       from a credential calls it **before the credential is read**: `signIn` before
       `checkPassword`; the two second-step use cases after the pending token is found and
       before the second factor is read. An unknown email locks nothing and goes on to the
       dummy hash.
     - `lockPersonForCredentialChange(tx, { email } | { userId })`:
       `SELECT id, role, is_verified, deactivated_at FROM "user" WHERE ... FOR UPDATE`
       (`is_verified` added 17 Dec 2026, code review finding 6 and security review
       finding 5 of PR #326: `verifyEmail` and `confirmPasswordReset` check it under the
       lock, from this row and from no earlier read). Every use case that
       changes a credential or ends all of a person's sessions calls it before its first
       write for that person. The list (corrected 15 Dec 2026, security review:
       `changePassword` and erasure were missing, and `signOut` was not ruled out):
       `confirmPasswordReset`; `verifyEmail` (added 17 Dec 2026, D63: it sets the first
       password, K14.4); `changePassword` (WEB-04; the same use case serves staff,
       whichever story gives them the screen); `acceptInvitation` (K10); `deactivateUser`; a
       role change; `resetTwoFactor` (the target); `confirmTwoFactor`;
       `regenerateRecoveryCodes`; `endUserSessions`; and erasure (PRV-02a: the transaction
       that removes the person's credentials and sessions). **`signOut` is not on the list:**
       it deletes one session by its ID and changes no credential (rule 1), so it takes no
       lock.
     - **The list cannot fall behind** (added 15 Dec 2026, security review). `revokeSessions`
       calls `lockPersonForCredentialChange(tx, { userId })` as its first statement. A row
       lock the transaction already holds is taken again without a wait, so the use cases
       above pay one statement and nothing else, and a use case nobody listed still locks
       before its sessions are deleted. This is the backstop, not the rule: each use case
       still takes the lock itself, first, because its own writes (the new password, the
       role) must come after the lock, and because of the lock order below.

     `FOR UPDATE` must be written out: a plain `UPDATE` of `role` or `deactivated_at` takes
     the weaker `FOR NO KEY UPDATE`, which does not wait for `FOR KEY SHARE`. Sign-ins do not
     wait for each other. A credential change waits for the sign-ins in flight and then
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
     erasure (D17). An `auth_token` row claimed first (`verifyEmail`,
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
  `CHECK (email = lower(email))`); IAM-07's migration carries the same check. No MVP use case
  changes `"user".email`; the story that adds one joins the K8.4 list and reads the address
  again under the lock.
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
- **K11. Unverified accounts.** **Changes D30 (D63, 17 Dec 2026); accepted by Mohsin, D65,
  17 Dec 2026: the hold stays as a safety net (question 11).** An unverified owner or customer has no password (K14), so they cannot sign
  in and, in normal use, never hold a session: the sentence "Sign-in gives an unverified
  account a normal session" is superseded. The hold below is kept as a backstop. It is the
  one rule that answers if a session of an unverified owner or customer ever exists: a
  fault, or a later story that makes a signed-in person unverified again, such as a change
  of email address (no MVP use case does, K9). Its tests seed that state straight into the
  database, because no operation produces it.
  `SessionUser` gains `email_verified`. A pure rule,
  `isHeldForVerification({ role, isVerified })` in `packages/domain/src/auth/`, says whether
  the session is held: true for an `owner` or an `end_user` whose `isVerified` is false; false
  for an `agent` or `admin` whatever `isVerified` says; false for anyone verified. It takes no
  clock and no creation time (corrected 15 Dec 2026, D30: `createdAt`, `now` and `graceHours`
  are removed with the 24-hour window). A held session gets 403
  `email_verification_required` on every session operation except those the contract marks
  `allowed_while_unverified`: `getSession` and `signOut`. `resendVerificationEmail` is no
  longer on this list, because it is no longer a session operation: it is public and takes
  an email address (D63, K14.6; ADR 0008 E4.1, E4.2 and E5 were corrected to match on
  17 Dec 2026). Default deny: a
  new operation is held unless marked. The hold is not for session operations only: on an
  optional-session operation a held session counts as no session, and the `/staff` socket
  refuses a held person (ADR 0008 E4.3, ADR 0009; corrected 13 Dec 2026). The ARCH-02c review asked for `requireEmailVerification`.
  Under D63 the stronger rule holds without it: an unverified owner or customer has no
  password to sign in with (K14), and this guard stands behind that. The option stays unset
  (K5.5); the security reviewer confirms on the TEN-01 PR that the two together protect
  equally (corrected 17 Dec 2026, D63: the sentence cited the PRD scenario "the owner signs
  in and sees only verify-email", which D63 replaces).
- **K12. Who is held, and when (D30, 14 Dec 2026; it replaced D4 (a); corrected 15 Dec 2026).**

  | Who | Rule |
  | --- | --- |
  | Owner, email not verified | **Cannot sign in: no password exists until the link is used (D63, K14; changes D30, accepted by Mohsin, D65, 17 Dec 2026).** A sign-in gets the generic failure (K14.5). The backstop: if a session of this owner exists anyway, it is held at once, from its first request: only the two operations marked `allowed_while_unverified` answer (K11). No clock is involved. **A held owner cannot enrol a second factor:** the enrolment operations are not marked `allowed_while_unverified`, and the hold answers before the two-factor gate (ADR 0008 E3). `verifyEmail` signs the owner in (K14.4); the owner is then staff with no second factor, so only the operations marked `allowed_without_two_factor` answer until they enrol (ADR 0008 E4.2). Corrected 15 Dec 2026: "the admin area for 24 hours" and the sentence that enrolment was not held in that window are superseded. Corrected 17 Dec 2026 (D63): "held at once, from the first request after sign-in ... the only screen is verify-email with its resend" is superseded |
  | The owner's workspace | **Nothing public works until the owner's email is verified**: help centre, web form, widget and inbound email. `tenant.activated_at` (the global table) is set when the owner verifies, by `activate_tenant()`, and is returned by the host lookup, `resolve_tenant_by_subdomain(text)`. **Default deny** (corrected 13 Dec 2026; "each public surface checks it" and "each later public story adds its check" are superseded): the `tenant-context` plugin refuses, by the rules "Nothing public before activation" below. TEN-01 builds the column, the five tenant functions (below), the mark and the refusal |
  | Customer (`end_user`) | The same: no password and no sign-in until the link is used (D63, K14; WEB-05), and the same backstop hold if a session exists anyway (corrected 17 Dec 2026; it read "held at once, by the same rule") |
  | Invited agent or admin | Never held: the invitation token proves the mailbox |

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
   under security review. Marked, exactly seven (**changes D60; accepted by Mohsin, D65,
   17 Dec 2026:** D63 adds `resendVerificationEmail`, question 12): `signIn`, `verifySignInTwoFactor`,
   `verifySignInRecoveryCode`, `verifyEmail`, `resendVerificationEmail`,
   `requestPasswordReset`, `confirmPasswordReset`.
   They are what the owner needs to get in
   and verify (corrected 15 Dec 2026, D30: there is no 24-hour window); none
   shows a customer anything. **What each does before activation, under D63** (added
   17 Dec 2026): the workspace then holds one person, the owner, who has no password.
   `verifyEmail` and `resendVerificationEmail` do their work. `requestPasswordReset` sends
   the verification email again (K14.7). `signIn` answers the generic failure (K14.5); it
   stays marked so that an owner who tries to sign in early sees the sign-in page's own
   answer and not "not found". `confirmPasswordReset` and the two second-step operations can
   only refuse, because no reset token and no pending second step can exist; they stay
   marked as the cushion D60 chose. The resend had no mark under D60 because it was a
   session operation, which rule 1 lets through; as a public operation it needs one, or an
   owner whose link expired could never get another. The spec lint compares the set of marked operations with this
   list, name by name, and fails on any difference: a mark added, removed or moved to another
   operation. Changing the list is a change to this ADR (corrected 15 Dec 2026, security
   review: the lint counted the marks, and a count lets a swap through).
   **Why D60 chose six, not eight or four** (decided by Mohsin, D60, 17 Dec 2026; D16 said
   eight; the seventh mark is D63's, above).
   Before activation the workspace holds one person, the unverified owner, who cannot sign
   in (K14; under D30 alone: who is held, K11)
   and so can neither enrol a second factor nor invite anyone (D30). `inspectInvitation` and
   `acceptInvitation`, marked until D30, could only refuse, and are no longer marked; if the
   hold ever failed, an invitation made too early could not be accepted before the owner
   verifies. `verifySignInTwoFactor` and `verifySignInRecoveryCode` can also only refuse
   today (the architect's finding of 15 Dec 2026, which stands): no pending second step
   exists for a person who cannot enrol. They stay marked by Mohsin's decision, as a cushion
   against a lock-out: if an owner who has a second factor ever met a workspace whose
   `activated_at` is null, an unmarked second step would answer the unknown-host 404 and that
   owner could not sign in. His words: "If the additional 2 screens don't ever get used, then
   that's fine, and we can always switch them off if we don't need them, or if testing proves
   that the 2 extra steps aren't needed." The two marks let nobody past a hold: a second step
   that succeeded would create the session `signIn` creates, and K11 holds that session.
   Removing the two later is a decision and a story change: this list, and the lines of
   TEN-01 and IAM-02a that name it. `verifySignInRecoveryCode` enters the contract with
   IAM-02a. **Until then it is the lint's one named exception** (corrected 17 Dec 2026,
   security review finding 5 and code review finding 3 of PR #326: the exception had no
   end, and TEN-01's refinement had widened it to any listed name). A constant in the lint
   holds that one name. Any other listed name with no entry in `publicOperations` fails
   the lint, so a lost `verifyEmail` entry breaks the build instead of locking new owners
   out. The exception itself fails once an entry for that name exists, so IAM-02a removes
   it in the change that adds the entry, and the entry must carry the mark. In TEN-01 six
   of the seven names have an entry. **Whatever the count:** if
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
- **K14. The password is chosen only after the email address is verified** (decided by
  Mohsin, D63, 17 Dec 2026; it answers finding 1 of the security review of PR #326). A
  verification link proves who holds the mailbox. It cannot prove who typed a password at
  signup, so signup takes none. The rule covers workspace signup (`createWorkspace`,
  TEN-01) and the customer portal account (`signUp`, WEB-05). It is longer than the other
  rules on purpose: it is the brief for TEN-01, IAM-01a, IAM-01b and WEB-05.

  **The invariant: a person whose `is_verified` is false has no password.** Only two use
  cases give a person a first password, `verifyEmail` (item 4) and `acceptInvitation` (K10),
  and each sets `is_verified` in the same transaction. **No migration is needed** (read in
  migration `0003_identity.sql`: `"user"` has no password column): the password is a row in
  `auth_account` (K4), and a person without that row has no password, as a customer record
  made from an inbound email never had. INFRA-10 proves the two ends of the port for such a
  person (K6): `checkPassword` returns `null` after the dummy hash, and `setPassword`
  creates the row.

  1. **Signup writes a person and no credential.** `CreateWorkspaceRequest` loses
     `owner_password`, and `SignUpRequest` loses `password` (both read in
     `packages/api-spec/src/schemas/auth.schema.ts`); both are strict objects, so a
     request that still sends one is a 400. Neither use case calls `AuthPort`, and neither
     writes an `auth_account`, `auth_session` or `auth_token` row (the email job issues the
     token, ADR 0006).
     - `createWorkspace`, in one `withTenant`: `register_tenant`, the `tenant_settings` row,
       the `"user"` row (`role = 'owner'`, `is_verified = false`), the starter pack, the
       `workspace.created` audit row, and the outbox rows `user.created` and
       `auth.email_verification_requested` (the second through `queueVerificationEmail`,
       item 12). It answers 201 `WorkspaceResponse`.

       **The email address is typed twice on the workspace sign-up form** (decided by
       Mohsin, D66, 17 Dec 2026). The page compares the two fields and does not send the
       form until they match. The comparison is the page's: `createWorkspace` still takes
       one `owner_email`, and a request that carries a second address is a 400 like any
       unknown key, because a second copy in a request proves nothing (a client can send
       one value twice). Capitals and surrounding spaces are not a difference: the page
       trims each field, compares without regard to case, and sends the trimmed value
       (read in `auth.schema.ts` and migration `0003`: `Email` is `z.email().max(254)`
       and does not trim, and the address is stored in lower case). The "Check your
       email" page has no way to change the address. **Known limit:** an address mistyped
       the same way twice leaves the subdomain taken until the unfinished sign-up is
       released after 7 days (item 10), and whoever holds that mailbox could use the link
       and would then own the workspace. D66 covers workspace sign-up only (the
       orchestrator's reading, 17 Dec 2026): a portal account reserves nothing. Whether
       the second field accepts pasted text is a screen rule for TEN-01 that Mohsin is
       still deciding; nothing in this ADR depends on it.
     - `signUp` answers 202 with no body whatever it finds, and what it finds decides what
       it writes. The table is for access mode Open. **In every access mode the answer of
       `signUp` may depend on the mode and on the workspace's allow and block lists, never
       on whether a person with that address exists** (added 17 Dec 2026, security review
       finding 3 and code review finding 7 of PR #326). In Restricted mode the refusal of
       PRD TEN-05 stands for an address the lists do not allow, and a known customer with
       such an address gets the same refusal as a stranger (a default that follows from
       the rule; WEB-05's refinement puts it to Mohsin). What `signUp` answers in Closed
       mode is WEB-05's to state, under the same rule. `signUp` has the response-time
       floor of the resend (item 6), because its cases write different rows.

       | The address at this workspace | Written | Email sent to the address |
       | --- | --- | --- |
       | Unknown | One `"user"` row (`role = 'end_user'`, `is_verified = false`, the typed name), by `INSERT ... ON CONFLICT (tenant_id, email) DO NOTHING` (the race rule of K10 step 5: a lost race takes the row that won), and the outbox row `user.created` | The verification link (`queueVerificationEmail`, item 12) |
       | A person whose `is_verified` is false: an earlier sign-up whose link was never used, or a customer record with no account yet (made from an email, a form or by an agent) | **Nothing on the person's row.** The typed name is dropped: a stranger must not rename a customer the staff already know | The verification link. Using it sets the password and `is_verified` on that same row, so the account is the existing record and no second row can exist (`UNIQUE (tenant_id, email)`) |
       | A verified person (a customer with an account, or staff) | Nothing | The "you already have an account" email with a link to the sign-in page (PRD WEB-05, unchanged) |
       | A deactivated person | Nothing | None (K9) |

  2. **The signup browser holds nothing.** Neither answer sets a cookie, and neither returns
     a token, a person's ID or anything else that could later be exchanged for a session.
     Whoever uses the link later, the browser that signed up gains nothing from it: it has
     no session and knows no password.
  3. **Opening the link changes nothing.** The link is
     `https://<subdomain>.<APP_BASE_DOMAIN>/verify-email#token=<token>` (K5.4). The fragment
     never reaches a server. The page reads it and shows the form for a new password. It
     copies the token into memory and at once removes the fragment from the address bar
     and the browser history (`history.replaceState`; added 17 Dec 2026, security review
     finding 7 of PR #326), so the link is not left where the next user of the browser
     could find it. **It
     sends no request that carries the token until the person submits that form.** There is
     no operation that reads a verification token without using it, so the page learns
     whether the link is still good only from the submit. A mail scanner or a link preview,
     also one that runs the page's scripts, therefore verifies nobody and uses up no link.
  4. **One operation and one transaction: `verifyEmail`.** `POST /auth/verify_email`, public,
     body `{ token, new_password }` (`NewPassword`, 12 to 128 characters). The order is fixed
     and is the order of K10:
     1. Before the transaction: the schema (400) and the password rules with the
        breached-password list (422 `unprocessable`, field `new_password`, code
        `breached_password`, "Choose a different password"). The token is not read, so **a
        refused password leaves the link usable**.
     2. Open one `withTenant` and claim the token (the statement of K5.2, purpose
        `email_verification`). No row back: 422 "This link has expired. Request a new one."
        for an expired, a used and an unknown token alike, and nothing is written.
     3. `lockPersonForCredentialChange(tx, { userId })` (K8.4). The row it returns must have
        `deactivated_at` null and `is_verified` false. Otherwise the use case throws, the
        transaction rolls back, and the answer is the same 422.
     4. `AuthPort.setPassword(tx, userId, newPassword)`; `UPDATE "user" SET is_verified = true`;
        for a person whose role is `owner`, `activateTenant(tx)` (ADR 0002 item 4), which
        sets `tenant.activated_at`; the `email.verified` audit row; the `user.updated` outbox
        row (`changed_fields: ['is_verified']`).
     5. `AuthPort.createSession(tx, userId, ...)` (proof P3) and the `session.created` audit
        row. The handler answers 200 `SessionResponse` and sets the session cookie (K6),
        as an accepted invitation does. The person is signed in, in the browser that held
        the link and chose the password. The page that follows names the email address
        now signed in, with a sign-out beside it, so the person can see which account the
        link opened (added 17 Dec 2026, security review finding 7). An owner is then
        staff with no second factor and meets the two-factor gate (ADR 0008 E4.2).
     6. Anything that fails after the claim throws, so `withTenant` rolls back and the link
        is usable again. The password, `is_verified`, the activation and the session commit
        together or not at all.
  5. **Signing in before verifying is an ordinary failed sign-in.** `signIn` finds no
     credential, runs the dummy hash and returns the generic failure: 401 "Email or password
     is incorrect", byte for byte the answer for a wrong password and for an unknown email
     address, counted and delayed by the same backoff (K6), and audited with the same
     `session.failed` row. No answer says that an account is waiting to be verified.
     **No `auth.sign_in_failures_noticed` outbox row is written for a person who has no
     password** (added 17 Dec 2026, code review finding 5 and security review finding 1 of
     PR #326): that notice would be mail to an unproven address, outside the three of
     item 12.
  6. **Resend needs no session.** `resendVerificationEmail` (`POST /auth/verify_email/resend`)
     becomes a public operation with body `{ email }`, on the named public list with
     protection `rate_limit` and the mark `allowed_before_activation` (K12 item 2). It
     answers 202 with no body, always: the same status, headers and body for an unknown
     address, a verified person, a deactivated person and a person who is waiting. It
     enqueues `auth.email_verification_requested` only for a person of this workspace whose
     `is_verified` is false and `deactivated_at` is null, **and only where a signup would
     send that link**: always for an `owner`; for an `end_user`, only when `signUp` for
     that address would send it, which is WEB-05's rule and includes the portal's access
     mode (TEN-05). Until WEB-05 ships that rule, the resend and the reset request of
     item 7 send nothing for an `end_user`: a customer record made from an email is not an
     account in waiting, and neither operation may become a way to open a portal account
     that `signUp` would refuse. The new link ends the older one
     (K5.3). It is built as `requestPasswordReset` is (IAM-01b): two rules in `report` mode,
     `verification_mail` (item 12: 3 per email address per 24 hours, across all
     workspaces) and `verify_resend_ip` (20 per workspace and IP address per hour), so a
     request over a limit still answers 202 and sends nothing (corrected 17 Dec 2026, D65:
     `verify_resend`, 3 per workspace and email address per hour, is removed, item 12);
     and the same response-time floor, 500 ms from the start of the
     request through the injected `sleep`, with no transaction open while it waits. **What
     it reveals: nothing.** Whether an address has an account, or is waiting, is known only
     to whoever reads that mailbox.
  7. **A reset request before verifying sends the verification link, never a reset link.**
     `requestPasswordReset` applies its own limits and floor as for any address (IAM-01b).
     Then, for a person whose `is_verified` is false and who is not deactivated, it enqueues
     `auth.email_verification_requested` where the resend of item 6 would and under the
     same limit (one shared function decides and calls `queueVerificationEmail`, item 12,
     so the two cannot differ), and never `auth.password_reset_requested`. No
     `password_reset` token is ever issued for such a person. `confirmPasswordReset` holds
     the same line from the other end: after its lock, a person whose `is_verified` is false
     is refused with the expired-link 422 and nothing is written. So there is one way to a
     first password, and a reset can neither verify an address nor skip verifying it.

     | Who | What they can do after a reset was requested for an unverified address |
     | --- | --- |
     | Whoever asked (they may be a stranger) | Nothing more than before. The answer is the 202 every address gets. No link, token or cookie reaches their browser, and no password exists for them to guess |
     | The holder of the mailbox | Receives the verification email again. Using it, they choose the password and are signed in; ignoring it changes nothing, and the unfinished signup is removed later (item 10) |
     | The workspace | Stays inactive, and a customer account stays without a password, until the holder uses the link |

  8. **An expired link.** The link lives 24 hours (K5). A submit after that gets the 422 of
     item 4.2, and the page then shows the resend form, which asks for the email address
     (the page holds none). The page also links to the sign-in page, because a used link
     may mean the person has already verified, and the resend then sends nothing (added
     17 Dec 2026, code review finding 9 of PR #326). The person's row, and for an owner
     the workspace and its subdomain, are still there, so a new link works for as long as
     they are (item 10).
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
     the link lets the reader choose a password, and that ignoring it changes nothing.
  10. **What an unfinished signup holds, and how it ends.**

      | Signup | Held until the link is used | Ends when |
      | --- | --- | --- |
      | Workspace (`createWorkspace`) | The subdomain (nobody else can take it), the `tenant` and `tenant_settings` rows, the starter pack, the typed name and email address on the owner's `"user"` row, the audit row with the request's IP address and user agent | **The clean-up job releases it** (IAM-09, #291): a workspace whose `activated_at` is still null **7 days** after `tenant.created_at` (read in migration `0002_tenancy.sql`) is deleted whole, registry row included, and the subdomain is free again. 7 days is a default for Mohsin (question 13) |
      | Portal account (`signUp`), unknown address | One `"user"` row with the typed name and email address, which the staff can see in the customer list | Not decided here. WEB-05's refinement decides whether the same job deletes a never-verified row that has no request and no conversation; it needs a way to tell such a row from a customer an agent created |
      | Portal account, existing record | Nothing new | Nothing to end |

      Releasing a workspace needs a way to delete a `tenant` row, which no app role has
      (ADR 0002: five functions, none deletes), and a ruling on that workspace's audit
      rows, which are append-only (ADR 0007). Both are decided in IAM-09's refinement, by
      an amendment to ADR 0002; neither blocks TEN-01. Whatever that amendment decides,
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
      | Portal signup | None | |
      | A sign-in before verifying | `session.failed` | `anonymous`, as for every failed sign-in |
      | A resend, and a reset request | None | |
      | A refused link (the 422 of item 4) | None (added 17 Dec 2026, code review finding 17) | |
      | The link is used | `email.verified`, then `session.created` | The person, as `user` with their ID: they presented a single-use token sent to their own address (D29's rule). The first password is part of `email.verified`; there is no separate row |
  12. **One address is sent at most three sign-up emails in 24 hours, in total** (decided
      by Mohsin, D65, 17 Dec 2026; rewritten 17 Dec 2026, security review finding 1 and
      code review findings 1 and 8 of PR #326: the limits first written here were counted
      per workspace, so they added up across workspaces, and they did not say which
      requests count). Sign-up sends mail to an address nobody has proven, so that mail
      is limited by the address itself, whichever workspace it is for and whoever asked.

      **The rule `verification_mail`:** 3 per email address per 24 hours, one count across
      all workspaces, on INFRA-11's limiter (#328), mode `report` for every caller. A
      place is taken for each email queued to an address because of a sign-up:
      - the verification link, whatever caused it: `createWorkspace`, `signUp`, the resend
        (item 6) or a reset request for an unverified person (item 7);
      - the "you already have an account" email of `signUp` (item 1), so that no sign-up
        email is outside the three. `signUp` takes that place with the same Valkey step
        before it queues the email's own event, which WEB-05 adds (ADR 0006 J1 has no
        type for it today). WEB-05's refinement may give this email a rule of its own.

      One function, `queueVerificationEmail(tx, person, budget)` in
      `packages/services/src/identity/`, is the only code that writes an
      `auth.email_verification_requested` outbox row; all four callers use it. `budget`
      is a port defined beside it, `{ take(email): Promise<boolean>; giveBack(email):
      Promise<void> }`, and implemented in `apps/api` on INFRA-11's limiter, because
      `packages/services` holds no Valkey client (`repo-structure.md`: the limiter is
      `apps/api/src/plugins/rate-limit`). `take` is one atomic step in Valkey: it reads
      the count and, if it is under three, adds one. The function writes the row only if
      it got the place. With no place it writes nothing, and its
      caller answers exactly as it would have: `createWorkspace` its 201, the others
      their 202. If the caller's transaction then does not commit, the place is given
      back, so a failed request uses none. If Valkey cannot be reached, nothing is queued:
      this limit fails closed, because its purpose is to hold mail back. The key is the
      SHA-256 of the address in lower case with any `+tag` before the `@` removed. The tag
      is removed for counting only: the email goes to the address as typed. The key holds
      no workspace ID (the count is across workspaces, and the apex host has none).

      **No answer shows the count.** No status, header or body depends on whether a place
      was free, and the resend, the reset request and `signUp` keep their response-time
      floor. A count that some answer showed could be used to ask what a workspace knows
      about an address; that is why `createWorkspace` does not refuse here (question 15).

      **What it means for a person** (D65):
      - The first email counts. A person who signs up is sent the link once and can have
        it sent twice more in 24 hours, by "send the link again" or "forgot password".
      - A stranger who names the address can use up the three. The person is then sent no
        new link for up to 24 hours. A link already sent still works for its own 24 hours
        (K5), unless a newer link for the same account replaced it (K5.3).
      - **A workspace sign-up that finds no place is still created.** It holds its
        subdomain, no email is queued, and the answer is the same 201. Nobody can use the
        workspace until a place is free, at most 24 hours later, when "send the link
        again" works; the workspace waits 7 days (item 10). The "Check your email" page
        cannot know which case it is in, so after every sign-up it says that at most three
        of these emails are sent to one address in 24 hours, that a link already received
        still works, and that the link can be asked for again the next day (TEN-01
        builds it; ARCH-04d words it). **This is the architect's reading of D65, written
        the way that tells a stranger nothing. Mohsin confirms it or chooses otherwise in
        question 15.**

      **What becomes of the other limits** (D65):

      | Rule | Now | Why |
      | --- | --- | --- |
      | `signup_email`: 3 per owner email address per 24 hours across all workspaces, mode `refuse`: the 4th `createWorkspace` answers 429 `rate_limited` with `Retry-After` and creates nothing | **Kept** (accepted by Mohsin, D65), with the key of `verification_mail`. **Only a sign-up that created a workspace counts:** the place is taken after the schema and the bot check, and a 422 (a taken subdomain) or a failed transaction gives it back | It limits a different thing, the subdomains held under one address, and it is the one limit here that refuses out loud. Its count depends only on earlier sign-ups that named the address, so the 429 says nothing else about the address |
      | `verify_resend`: 3 per workspace and email address per hour | **Removed** | Three a day in total is smaller and wider; this one could never be reached |
      | `verify_resend_ip`: 20 per workspace and IP address per hour, mode `report` | **Kept**, for the resend and for `signUp` | It limits how many different addresses one sender can have mail sent to, which a count per address cannot |
      | TEN-01's sign-up limit per IP address | **Kept**, unchanged | The same reason. It counts every attempt |
      | `reset_email` (IAM-01b) | **Kept**, unchanged | It limits reset links, which go only to verified addresses and are not counted here. A reset request for an unverified person passes it like any other request and then needs a place in `verification_mail` |

      Not counted: reset links and every other email to a verified address. The "failed
      sign-ins" notice is never sent to a person who has no password (item 5). Forecast:
      prevents one mailbox being filled through us, and our mail service being marked as
      a sender of unwanted mail. Cheap to change (one number, one key). Cost: one Valkey
      step for each queued email, and a stranger can keep a person waiting a day for a
      link. Revisit when real people run out of emails (question 13).

  **Forecast.** Prevents a click by the address holder making a stranger's password work, an
  account that a mail scanner verified, and a second route to a first password through the
  reset. Cost of changing later: cheap before G4 (two request schemas, one use case, two
  screens); expensive after, because every real account would have been made this way and
  the emails and help pages describe it. Cost now: TEN-01 grows by the public resend and
  its two limits and loses the password half of signup, about even; WEB-05 the same; the
  PRD and the account screens change (follow-ups below). No new table, dependency or
  service, and no cost in money. G4: nothing here rests on one process or a local path; the
  limits are counted in Valkey and the tokens are rows. Revisit when signups are lost
  between the form and the link (measure once real signups exist), or when a story lets a
  signed-in person change their email address, which makes the hold of K11 reachable.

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
| Tokens: reset works at 59 min and is refused at 61 min; verification works at 23 h 59 min and is refused at 24 h 01 min; two parallel claims give exactly one success; a second issue makes the first link fail; a token issued at A and claimed at B returns nothing, changes nothing at B and leaves A's token unclaimed | INFRA-10 | a used, expired or foreign token is accepted |
| No raw token in `auth_token`, `outbox_event`, `audit_event` or a captured log line after a verification, a reset and an invitation | INFRA-09, IAM-01b, IAM-07 | the raw value is found anywhere |
| After `revokeSessions` the next request with the old cookie is 401; the same person's account at B stays signed in | INFRA-10 | a deleted session opens a request, or B's session ends |
| Every `revokeSessions` call, and a sign-out, leaves exactly one `session.revoked` row with `reason` and `sessions_revoked`, committed with the delete; the row's actor is the admin, and its target the person, when an admin ended the sessions (deactivation, role change, two-factor reset, the admin's session end), and its IP address and user agent are the admin's request's; after "keep this device signed in" every old cookie is 401 and the new one opens a request; a session past its limit (fake clock) is 401, its row is gone and no audit row was written; none of it touches the same person's sessions or audit rows at B | IAM-01a (sign-out, expiry), IAM-02a (replace), IAM-07 (a spy over every caller; the admin as actor), IAM-02b (the admin as actor of a reset) | an ending has no row or two, a row names the person as the actor of an admin's action, a caller deletes sessions another way, an old cookie survives a replace, an expiry is audited, or B changes |
| With a pool of one connection, a sign-in held in its backoff (injected sleep) does not block a second request | IAM-01a | the second request waits |
| A new session ends the one the browser presented (K8 rule 2; added 17 Dec 2026). A browser that holds session S1 of person P signs in again as P: S1's cookie is then 401, the new cookie opens a request, and exactly one `session.revoked` row exists with reason `signed_out` and `sessions_revoked: 1`. Signing in as Q in the browser that holds P's S1: S1 is ended, the row's target is P and its actor is Q, and P's session on another device still opens a request. A wrong password sent with S1's cookie ends nothing and writes no `session.revoked` row. A's `signIn` sent with a cookie issued at workspace B ends nothing at B | IAM-01a (`signIn`, all four cases); IAM-02a (the second steps) and TEN-01 (`verifyEmail`, with S1 seeded for the unverified owner) repeat the first case for their use case; IAM-07 (`acceptInvitation`) repeats the second case, and in the first case, where the invitee is P, its one `session.revoked` row has reason `invitation_accepted`, because `revokeSessions` has already ended S1 (corrected 17 Dec 2026, code review finding 4 of PR #326) | the older cookie still opens a request after a new sign-in, a refused sign-in ends a session, another device is signed out, or B's session ends |
| The session cookie and the full backoff (added 17 Dec 2026, K6; fake clock and injected sleep, never a real wait). After a staff sign-in the response carries one `Set-Cookie` named `__Host-helpdesk-session` with `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/` and `Max-Age=604800`, and no `Domain` and no `Expires`; a customer's has `Max-Age=7776000`; no `Set-Cookie` in the response has another session cookie name (none starts `better-auth` or `__Secure-`). A request that presents the cookie 11 hours later gets no `Set-Cookie` for it. `signOut` answers with one `Set-Cookie` of the same name and attributes, an empty value and `Max-Age=0`; the 401 for a session past its limit and the 401 for workspace B's cookie carry no `Set-Cookie` for this name and are byte-identical to the 401 for no cookie (added 17 Dec 2026, code review finding 6). With 5 failures counted for one email address from one IP address, three more sign-ins for it are waiting (places 6, 7 and 8: the injected sleep was asked for 1, 2 and 4 s and has not returned); a fourth answers 429 `rate_limited` with `Retry-After: 8` (IAM-01a's schedule: the ninth attempt waits 8 s), `checkPassword` is not called for it, and the count is still 8 afterwards. The same run for an email address with no account, from a second IP address, gives the same answer (corrected 17 Dec 2026, code review finding 4 and security review finding 2 of PR #326: it read "7 failures ... `Retry-After: 4`", which counting on arrival makes wrong, and "address" meant two things). Ten wrong passwords sent together for one account with no failures, each from a different IP address: five reach `checkPassword` with no delay, three wait 1, 2 and 4 s, two answer 429 with `Retry-After: 8`, and the count is 8. **The account's places hold whoever sets the delay** (added 17 Dec 2026, security review finding 2): one account has 5 failures; four sign-ins for it arrive together, each from its own IP address, and each of those IP addresses already has enough failures on other accounts for its per-IP-address delay to be above zero and the larger of the two. Three wait, the fourth answers 429 and `checkPassword` is not called for it, and the account's waiting places hold three entries. An attempt whose transaction is made to fail answers 500 and is still counted; a sign-in that commits a session, or a pending second step, leaves the count as it was before it; the right password of a deactivated person answers the generic failure and leaves the count one higher, as a wrong one does (added 17 Dec 2026, security review finding 4). Two workspaces: the cookie A issued is 401 at B, and failures at A leave a sign-in at B undelayed | IAM-01a | the name, an attribute or the lifetime differs, the cookie is sent again, `Retry-After` is not the delay or differs between a real and an unknown account, attempts sent together share a place, a sender delayed by its own IP address waits outside the account's three places, a failed or refused attempt is miscounted, or A's counts reach B |
| The two-factor cipher: two encryptions of one secret for one person give different bytes (a fresh IV each time); `secret_enc` copied from person P to person Q in the same workspace, from A's row to the same person's row at B, or kept while `key_version` is changed, fails to decrypt and the code is refused, never accepted and never read as "not enrolled"; after the rotation run every row decrypts under the new version and its IV has changed | IAM-02a (the cipher), IAM-02b (the rotation run) | an IV repeats, a moved ciphertext decrypts, or a failed decryption opens the gate |
| RFC 6238 appendix B vectors pass; one code in two parallel requests succeeds once; locked at 14 min 59 s and open at 15 min 00 s; the counter is committed although the request is refused; a recovery code works once under two parallel uses; A's code and A's recovery code presented at B for the same email are rejected and B's counter does not move | IAM-02a | a code is accepted twice, a refused attempt is not counted, or B's row changes |
| A person marked deactivated while a session row still exists gets 401 on every session operation, generated from the contract; the same email at B is unaffected | IAM-05 | any operation answers other than 401, or B's session ends |
| After `deactivateUser`: sign-in gives the generic error, a reset sends no mail, the old cookie is 401, six open tickets are unchanged | IAM-07 | any side door opens |
| `isHeldForVerification`: an unverified owner is held however long ago they signed up (no time is passed in); a verified owner is not; an unverified customer is held; an agent or admin is never held, whatever `isVerified` says (corrected 15 Dec 2026, D30) | TEN-01 | the rule takes a time, or any of the four answers changes |
| The backstop hold (corrected 17 Dec 2026, D63: no operation gives an unverified owner a session, so the test seeds one: a `"user"` row with `is_verified` false and an `auth_session` row for it, written by the test). That session gets 403 `email_verification_required` on every session operation not marked `allowed_while_unverified`, generated from the contract, and `getSession` and `signOut` answer; the same seeded state at A changes nothing for a verified owner at B | TEN-01 | an unmarked operation answers a held session, or B is held |
| Signup leaves no credential (K14.1, K14.2; added 17 Dec 2026). After `createWorkspace`, and after `signUp` for an unknown address, the workspace has one `"user"` row with `is_verified` false and no `auth_account`, `auth_session` or `auth_token` row written by the request; the response has no `Set-Cookie` and its body holds no token. A request that still sends `owner_password` or `password` is 400. `signUp` for an existing customer record leaves that row's name and every other column unchanged, and `signUp` for a verified person and for a deactivated person writes nothing; all four `signUp` answers are byte-identical, and the response-time floor is asserted on the `sleep` spy for each. In Restricted mode, `signUp` for an address the lists do not allow answers the refusal of PRD TEN-05, byte-identical for an unknown address and for a known customer (added 17 Dec 2026). The same address signing up at workspace B makes a second, separate row | TEN-01 (`createWorkspace`), WEB-05 (`signUp`) | a credential, session or token is written at signup, the response carries anything that could become a session, a stranger's signup changes an existing record, an answer or its timing depends on whether the address is known, or A's row is reused at B |
| `verifyEmail` (K14.4; added 17 Dec 2026; fake clock). (a) A token with a password of 11 characters is 400 and with a breached password 422 `breached_password`; after each the same token with a good password succeeds. (b) Success: one transaction leaves the password set (the person then signs in with it), `is_verified` true, for an owner `activated_at` set, one `email.verified` and one `session.created` audit row whose actor is the person, and the response sets the session cookie of K6. (c) With `activateTenant` made to throw, nothing is committed: no password, `is_verified` false, no session, and the token still works afterwards. (d) The same token again, a token 24 h 01 min old and a made-up token answer the one 422 message and write nothing; two parallel submits of one token give one success. (e) A token for a deactivated person and a token for a person already verified (seeded) answer the same 422 and change nothing. (f) A token issued at workspace A and posted to B is refused at B, leaves A's token unclaimed and A inactive, and sets no password anywhere | TEN-01 (owner), WEB-05 (customer: (b) attaches to the existing record, and one `"user"` row exists for the address) | a refused password burns the link, the password commits without verification or the other way round, a used, expired or foreign token is accepted, or B is changed by A's link |
| Opening the link changes nothing (K14.3; added 17 Dec 2026). Playwright opens `/verify-email#token=<a live token>` and waits for the form: the browser sent no request whose URL or body holds the token, and no request with an unsafe method; the `auth_token` row is unclaimed and `is_verified` is false; once the form shows, `location.hash` is empty and going back in the history does not bring the token back. Then the form is submitted and the person is verified, and the page that follows shows the email address now signed in and a sign-out control (the last two added 17 Dec 2026, security review finding 7). A submit with a used link shows the resend form and a link to the sign-in page (code review finding 9) | TEN-01 (e2e) | the page uses the token on load, a fetch of the page changes any row, the token stays in the address bar or the history, or the person cannot see which account the link opened |
| No sign-in and no hint before verifying (K14.5; added 17 Dec 2026). For an owner who signed up and has not used the link, `signIn` with any password answers the 401 of a wrong password, byte-identical in status, headers and body to the answer for an unknown email address, with one `session.failed` row and no session row; the same for a customer at an active workspace. Ten wrong passwords for a seeded person with no credential row write no `auth.sign_in_failures_noticed` outbox row, and ten for a person with a password write one (added 17 Dec 2026) | IAM-01a (the generic answer and the notice for a person with no credential, seeded), TEN-01 (the owner case end to end) | an unverified person gets a session, the answer differs from an unknown address, or a notice is queued to an address nobody has proven |
| The public resend (K14.6; added 17 Dec 2026; fake clock, injected `sleep`). `resendVerificationEmail` answers 202 with identical status, headers and body for an unknown address, a waiting person, a verified person and a deactivated person, and only the waiting person gets an outbox row; the new link works and the older one answers the 422. The 21st request in an hour from one IP address still answers 202 and writes no outbox row (the limit per email address is the K14.12 row below; corrected 17 Dec 2026, D65). The floor is asserted on the `sleep` spy. It answers for workspace A while `activated_at` is null. A request at B for an address that waits only at A sends nothing and leaves A's token as it was. A customer record with no account (an `end_user`, `is_verified` false) gets the same 202 and no outbox row, from the resend (TEN-01) and from `requestPasswordReset` (IAM-01b, which ships after TEN-01; corrected 17 Dec 2026, code review finding 3 of PR #326); WEB-05 replaces that case with its own: the link is sent in access mode Open and nothing is sent in Closed | TEN-01 (#13; the resend), IAM-01b (#322; the reset request for a customer record), WEB-05 (#52; the customer case) | an answer tells one kind of address from another, a limit refuses out loud or lets a fourth mail through, or B's request touches A |
| A reset before verifying (K14.7; added 17 Dec 2026). For a waiting owner, `requestPasswordReset` answers the 202 of any address, writes one `auth.email_verification_requested` outbox row and no `auth.password_reset_requested` row, and no `auth_token` row of purpose `password_reset` exists for that person after the email job ran. With a `password_reset` token seeded for a person whose `is_verified` is false, `confirmPasswordReset` answers the expired-link 422, and the person still has no password, `is_verified` false, `activated_at` null and no session. The same request at workspace B for that address writes nothing at A | IAM-01b (#322): both operations, and the journey (reset requested, then the verification link used). TEN-01 ships first and has no reset operation (corrected 17 Dec 2026, code review finding 3 of PR #326) | a reset link is sent to an unverified address, a reset sets a first password, or it verifies or activates anything |
| The verification email holds no typed text (K14.9; added 17 Dec 2026). After a signup whose owner name and workspace name are two marker strings, the message captured in Mailpit contains neither, in subject, text part or HTML part, and names the workspace by its host; the same for `signUp` with a marker name. For a customer account: a workspace name of 80 letters appears cut to 60, and a workspace named `Visit evil.example now` does not appear at all, the host standing alone (added 17 Dec 2026, security review finding 8) | TEN-01 (owner), WEB-05 (customer) | free text chosen by whoever signed up reaches the mailbox, or a workspace name arrives uncut or able to become a link |
| Mail to one address is bounded (K14.12; rewritten 17 Dec 2026, D65; fake clock). (a) `signup_email`: four `createWorkspace` requests naming one owner address, each from a different IP address and with a different subdomain: three answer 201 and the fourth 429 `rate_limited` with `Retry-After`, with no `tenant` or `"user"` row for it; at 24 h 1 min a fifth succeeds; a sign-up naming another address is not counted with them. Three sign-ups refused with `subdomain_unavailable`, and one whose transaction is made to fail, leave both counts at 0. (b) The three: after one sign-up, two resends each write one `auth.email_verification_requested` outbox row and a third writes none; all three answer 202. (c) Across workspaces: one address signs up at A and at B and resends once at A; a resend at B then answers 202 and writes no outbox row, and so does `requestPasswordReset` at B. (d) No place at sign-up: after a sign-up at A and two resends, a second `createWorkspace` naming the address answers 201, its workspace and owner row exist, and no `auth.email_verification_requested` row is written for it; the 201 and the "Check your email" page that follows differ from those of the first sign-up only in the workspace's own values, and the page shows the sentence about three emails both times; 24 h 1 min after the first sign-up a resend for the second workspace writes one row, and its link activates that workspace. (e) `priya+x@example.com` shares the count of `priya@example.com`, and the outbox row names the address as typed. (f) A source test finds `auth.email_verification_requested` enqueued in one file only. (g) With Valkey made unreachable, a resend answers 202 and writes no outbox row | TEN-01 (#13): (a), (b), (c) for the resend, (d) to (g). IAM-01b (#322): the reset request in (c), and a reset request as the third of (b). WEB-05 (#52): `signUp` and its "you already have an account" email each take a place, and `signUp` with no place answers the same 202 and queues nothing | a fourth sign-up email is queued to one address in 24 hours by any route or across workspaces, a sign-up that created nothing is counted, an answer differs when no place was free, a workspace is refused for want of a place, a `+tag` spelling has a count of its own, or mail is queued while the count cannot be read |
| The email address is typed twice (K14.1, D66; added 17 Dec 2026). Playwright, on the workspace sign-up form: with two different addresses the form is not sent (no request to `POST /workspaces`) and the second field shows its error; `Priya@Example.com` followed by a space in one field and `priya@example.com` in the other count as the same, and the request carries one trimmed `owner_email`; the "Check your email" page has no control that changes the address. API: a `createWorkspace` request that carries a second address field is 400 | TEN-01 (#13) | a mismatch is sent, capitals or a space stop a real person, a second address enters the contract, or the address can be changed after sign-up |
| An unfinished signup is released (K14.10; fake clock). Workspace A, `activated_at` null: at 6 days 23 h the clean-up leaves it, at 7 days 1 min every row of A and its `tenant` row are gone and `createWorkspace` with A's subdomain succeeds. Workspace B, activated, of the same age, and workspace C, unverified for 6 days, are untouched. Workspace D, 7 days 1 min old, whose owner verifies after the job has read its list and before its delete (the test commits `activate_tenant()` in between), is untouched (added 17 Dec 2026) | IAM-09 (#291), after its ADR 0002 amendment | an activated workspace is deleted, an abandoned one keeps its subdomain, or a run for A changes B |
| The host lookup reports a workspace not active until its owner verifies | TEN-01 | a public surface is served before verification |
| For workspace A with `activated_at` null, a test generated from the contract over every operation on the named public list with `base: 'api'` (test handlers on the real contract operations, as in ADR 0002's testing note): each unmarked one answers 404, byte-identical to an unknown host; every marked one that exists answers its own response, never that 404 (six in TEN-01; `verifySignInRecoveryCode` joins in IAM-02a); `acceptInvitation` answers the unknown-host 404, and so does `inspectInvitation` once IAM-07 adds it (seven marks: six by D60 and `resendVerificationEmail` by D63, 17 Dec 2026; corrected 15 Dec 2026, D30; corrected 17 Dec 2026, code review finding 3: it read "the six marked ones answer", which TEN-01 could not pass); a session operation answers a seeded session of the owner (D63: no sign-in exists before activation). After `activate_tenant()` every one answers. Workspace B, active, answers throughout. The spec lint compares the set marked `allowed_before_activation` with the list of K12 item 2, name by name: the test adds a mark, removes one and moves one to an unmarked operation, and each of the three fails (corrected 15 Dec 2026, security review). The named exception (added 17 Dec 2026): with the entry of `verifyEmail` taken out of the list under test the lint fails; with an entry for `verifySignInRecoveryCode` added while the exception still stands the lint fails; with the exception removed and that entry marked it passes | TEN-01 (the lint and its exception), IAM-02a (removes the exception) | an unmarked public operation answers for an inactive workspace, the 404 differs from an unknown host, B is affected by A, the lint passes a marked set that differs from the list, or a listed name other than the one exception may be missing |
| Mail for an address of a workspace with `activated_at` null is handled exactly as mail for an unknown address: no ticket, no row in that workspace; the same mail after activation creates the ticket; mail for active workspace B is unaffected | the first inbound email story (EML-01) | mail reaches a workspace before its owner verified |
| A seeded session of an unverified owner (corrected 17 Dec 2026, D63: no operation produces one) gets 403 `email_verification_required` on `startTwoFactorEnrolment`, on `confirmTwoFactor` and on an admin operation (the hold answers before the gate). After `verifyEmail`, with the session it created and no confirmed second factor, the admin operation is 403 `two_factor_enrolment_required` and the operations marked `allowed_without_two_factor` answer 2xx (ADR 0008 E4.2); after confirming a code the admin operation answers. No clock is involved (corrected 15 Dec 2026, D30) | IAM-02a (TEN-01 owns the hold) | an unverified owner enrols or reaches the admin area, or a verified owner reaches it with one factor |
| Only `apps/api/src/auth/**` imports `better-auth` | INFRA-03 | any other file imports it |
| The catalog shows no `ip_address` column on `auth_session`; or, in the fallback shape of K13.5 only, the column is NULL after `createSession` and after a sign-in through the route, and an `UPDATE` that sets it fails with `23514`. The same holds for a session at workspace B (corrected 15 Dec 2026, K13.5) | INFRA-10 (the catalog, the port), IAM-01a (the route) | the column exists in any other shape, or an address is stored on a session row |
| `purgeEndedSignInRows` with a fake clock, run inside `withTenant(A)`: an agent's session idle for 12 h 01 min is deleted and one idle for 11 h 59 min is kept; a session past the absolute limit is deleted although it was used a minute ago; a customer's session follows the customer limits; a used token and an expired token are deleted, an unused unexpired one is kept; an invitation accepted, revoked or expired 31 days ago is deleted, one ended 29 days ago is kept, an open one is kept. No `audit_event` and no `outbox_event` row is written. Workspace B's rows of the same ages are all still there, and running it for B then deletes B's only. `auth-cleanup` is in `SYSTEM_JOBS` | IAM-09 (#291), the clean-up story (K13) | a live row is deleted, an ended row survives a run, the job writes an audit row or an event, or a run for A changes B |
| Pre-invite hijack, extended (added 15 Dec 2026, K10; corrected 17 Dec 2026, D63: signup gives nobody a password, so the test seeds this state and K10's deletes stand as the backstop): a customer account for Aisha's address exists with a password Mallory knows, a session, a pending second-step token and an unused reset token; after Aisha accepts, Mallory's password, session and both tokens are refused and no recovery code of the old account works. An acceptance whose insert meets a row committed meanwhile (the test's own connection inserts the customer row after the claim) ends on the existing-row path with one `"user"` row. The same address at workspace B is untouched | IAM-07 | any credential made before acceptance still works, two rows exist for one address, or B changes |
| Two connections, no timers (added 15 Dec 2026, K8.4): while connection 1 holds `lockPersonForCredentialChange` for P, `lockPersonForSignIn` for P on connection 2 is waiting (read from `pg_locks`, not from a timeout) and returns when connection 1 commits; for person Q, and for the same email at workspace B, it returns at once; two `lockPersonForSignIn` calls for P do not wait on each other | INFRA-10 | the two locks can be held together for one person, or one person's lock delays another person or workspace B |
| The test's own connection plays the other transaction (added 15 Dec 2026, K8.4). (a) It holds `FOR UPDATE` on P; a sign-in with P's correct password is waiting; the test changes P's password and commits; the sign-in answers the generic failure and no session row exists. (b) It holds `FOR KEY SHARE` on P and inserts a session row for P; `confirmPasswordReset` (and, in IAM-07, `acceptInvitation` and `deactivateUser`) is waiting; the test commits; the use case completes and that session row is gone | IAM-01a (a), IAM-01b (b), IAM-02a (the second step, as a), IAM-07 (b) | a session made from an old credential survives the change |
| A spy over `AuthPort.setPassword` and `revokeSessions`, run through every use case that reaches either (added 15 Dec 2026, K8.4). At the moment of each call, before the function's own first statement, a second connection in workspace A's context runs `SELECT 1 FROM "user" WHERE id = $1 FOR KEY SHARE NOWAIT` for that person: it fails with `55P03` (the caller holds the lock), or returns no row because the calling transaction inserted the person (a new invitee; corrected 17 Dec 2026: "signup" was left from sign-up with a password); it never returns a row. For the same email at workspace B the statement returns B's row at once. `signOut` reaches neither function. A last case calls `revokeSessions` in a transaction that took no lock: when it returns, the same statement fails with `55P03` | IAM-07 (the spy, over every use case that exists then); WEB-04 adds `changePassword` and PRV-02a adds erasure to its list | a use case sets a password or ends sessions without holding the lock, `revokeSessions` deletes without locking, or B's row is locked |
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
| The socket kick for every way a session ends (corrected 13 Dec 2026, code review of PR #258, finding 4: sign-out had no owner). `revokeSessions` enqueues `access.revoked` with `kind: 'user'` and the person's ID; `signOut` enqueues it with `kind: 'session'` and the session's ID; each in the same transaction as its delete (ADR 0010 section 8). The delete that ends the session a browser presented at a new sign-in (K8 rule 2) enqueues it with `kind: 'session'` as well (added 17 Dec 2026). Until then the 60-second re-validation is the bound (ADR 0009 section 7) | IAM-10 (#292), the realtime enabler before the first socket story (ADR 0009), adds both enqueues, in one change to `packages/services/src/identity/` |
| Public routes check `tenant.activated_at` (**superseded 13 Dec 2026:** the `tenant-context` plugin refuses by default, "Nothing public before activation") | TEN-01 builds the refusal, the mark and the generated test; the first inbound email story (EML-01) builds the one check outside the plugin; the KB, web form and widget stories add nothing |
| Measure how long one argon2id hash holds a pool connection under a sign-in flood, and size the pool from it (K6) | the first `@perf` story |
| G4 checklist: the cookie-signing key, the two-factor key list and `RECOVERY_CODE_KEY` come from a secrets manager; the clean-up job of K13 is running (it purges ended sessions, tokens and invitations) | G4 gate file |
| The clean-up job for ended sign-in rows (K13): `auth-cleanup`, `purgeEndedSignInRows`, the grants and the fitness row above | IAM-09 (#291), beside PRV-03 (P6), and before G4 without exception. It also releases unfinished signups (K14.10) |
| Erasing a person also deletes, at once, the `invitation` rows sent to that person's address (**decided by Mohsin, D17, 13 Dec 2026**; corrected 15 Dec 2026; an invitee who never accepted has no `"user"` row, so erasure must look in `invitation` by address). Erasure takes the invitation rows first and then `lockPersonForCredentialChange`, the order of K8.4 (added 15 Dec 2026) | PRV-02a's refinement, with its PRD line in a `prd/*` PR (orchestrator) |
| D63 (17 Dec 2026), the PRD. TEN-01: "Owner creates a workspace", "Breached password is refused", "Unverified owner is held at verification", the `password` row of "Invalid signup details are rejected" and the "Not verified" definition. WEB-05: "Create an account", "Existing customer record is reused", "Unverified accounts see nothing", "Breached password is refused", "Existing account does not leak" (wording only) and the `password` row of "Invalid sign-up details". Section 15: the resend is public and takes an email address; `verify_email` takes the new password and sets the session cookie. Added 17 Dec 2026: journey J1 step 1; the second email field (D66); three sign-up emails a day (D65); the "Active workspace" and link-lifetime definitions; the portal scenarios the reviews of PR #326 asked for | a `prd/*` PR that Mohsin approves (orchestrator). The proposed text was returned to the orchestrator on 17 Dec 2026 and is not in this repository |
| D63 and K8 rule 2, ADR 0008: **done 17 Dec 2026** (the lane of ARCH-09 was widened to these five corrections). E4.1 and E4.2 no longer name `resendVerificationEmail` (two and four marks). E5 lists it as the fourth public operation, protection `rate_limit`, and the two entry counts follow. E8.2's list of responses that set the session cookie, and E8.4's list of new sessions, gain `verifyEmail`. Section 5 ("a public operation never reads the session cookie") names the one exception of K8 rule 2, and IAM-05's check of that line follows | ADR 0008, with this change. IAM-05 (#23) reads the exception in its refinement |
| D63, the screens: signup loses the password field; "check your email" after signup offers the resend; the page the link opens becomes "choose your password" with its refused-password and expired-link states; the held verify-email screen is no longer reachable; the sign-in and forgot-password pages may point a person who never finished to the resend. Added 17 Dec 2026: the second email field (D66); the sentence about three emails on "Check your email" (K14.12); the expired-link state links to the sign-in page (K14.8); the page after verifying names the address signed in, with a sign-out (K14.4) | product-designer, ARCH-04d (ACC-07, ACC-08, ACC-09) |
| D63, story lines. `createWorkspace` without a password, the public resend with its two rules and its mark, `verifyEmail` as K14.4, `signup_email`, the `workspace.created` actor, seven marks and the seeded hold tests (TEN-01, #13). The generic failure for a person with no credential (IAM-01a, #19). The reset request for an unverified person and the guard in `confirmPasswordReset` (IAM-01b, #322). `checkPassword` and `setPassword` for a person with no credential row (INFRA-10). The seeded-state tests of the hold and the gate (IAM-02a, #20). The seeded pre-invite test (IAM-07, #25). `signUp` as K14.1 and the fate of a never-verified portal row (WEB-05, #52). The release of an unfinished workspace (IAM-09, #291). Added 17 Dec 2026 (D65, D66 and the reviews of PR #326): `verification_mail` and `queueVerificationEmail` in place of `verify_resend`, `signup_email` counting created workspaces only, the two email fields, the link page clearing the fragment and naming the address (TEN-01, #13); a waiting place on both keys, the refused right password counted, no notice for a person with no password (IAM-01a, #19); the reset request through `queueVerificationEmail`, and the checks moved from TEN-01 (IAM-01b, #322); the person lock returns `is_verified` (INFRA-10); the Restricted-mode answer, the floor and the workspace name in the email (WEB-05, #52); the release re-checks `activated_at` (IAM-09, #291); the limiter counts a key with no workspace and gives a place back (INFRA-11, #328) | the orchestrator patches the story issues |
| Story lines from the security review of 15 Dec 2026 (added 15 Dec 2026). (1) `withTenant` opens at `READ COMMITTED`, with its check (ADR 0002 decision 4). (2) A 409 on acceptance ends the invitation and commits; `deactivateUser` and a role change revoke open invitations to the person's address; `invitation.email` has the lower-case check; the failed-claim read; the two check rows above (K9, K10); the revoke locks its rows in `id` order, and each `invitation.revoked` row carries one of the four `reason` codes of ADR 0007 (added 15 Dec 2026). (3) `changePassword` and erasure call `lockPersonForCredentialChange` and join the spy's list (K8.4); each adds its own `reason` code for `session.revoked` to ADR 0007's list in its refinement, because none of the nine codes fits. (4) `revokeSessions` takes the lock itself (K8, K8.4). (5) `advanced.ipAddress.disableIpTracking: true` and the catalog check (K13.5). (6) The one `apps/api` builder of the audit `request` and the source test for `request: null`; the builder takes the client address from INFRA-11's resolution, so INFRA-12 depends on INFRA-11 (ADR 0007 section 3; the last clause added 15 Dec 2026) | (1) TEN-02. (2) IAM-07. (3) WEB-04, PRV-02a. (4) INFRA-10 (the call), IAM-01a (with the audit write). (5) INFRA-10. (6) INFRA-12. The orchestrator patches the story files |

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
   14 Dec 2026, which replaced D4 (a))** (K12; corrected 15 Dec 2026). Since D63 the owner
   cannot even sign in before verifying; D30's rule stays as a safety net (question 11, D65).
6. New: if INFRA-10 fails a proof, a new ADR proposes dropping Better Auth (the stop rule).
7. New (13 Dec 2026), accept together with 8: until the owner has verified their email, anyone
   opening the workspace's help centre, web form or chat widget sees the same "not found" as
   for a workspace that does not exist, and mail sent to it is treated as mail to an unknown
   address. The sign-in, password reset and verification operations still answer (K12;
   since D63 only verifying and "send the link again" achieve anything there, question 12); nobody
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
   owner invite (then eight, which reopens D18). **D63 adds a seventh; question 12.**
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
11. **Answered by Mohsin, D65, 17 Dec 2026: keep it as a safety net.** New (17 Dec 2026,
    from D63), a real choice, and it changes your decision D30. You
    decided that a new owner who signs in before verifying sees only the verify screen.
    Since D63 that owner has no password, so they cannot sign in at all, and the screen can
    no longer be reached. What becomes of the rule behind it (K11)?
    - **Keep it as a safety net (recommended).** It stays in the code and is tested with a
      made-up account, and it catches the case nobody planned: a fault, or a later feature
      such as "change my email address" that makes a signed-in person unverified again.
      Cost: about a quarter of a day in TEN-01, which was already planned. Risk: none.
    - Remove it. Saves that quarter day, but ADR 0008 and ADR 0009 must change with it, and
      the first feature that needs it brings it back.
    What would change the recommendation: a decision that an email address can never be
    changed.
12. **Answered by Mohsin, D65, 17 Dec 2026: seven.** New (17 Dec 2026, from D63), a real
    choice, and it changes your decision D60. You chose
    six operations that answer before the owner has verified. "Send the link again" worked
    for a signed-in owner; now nobody is signed in before verifying, so it must answer on
    its own, and that makes seven (K12 item 2).
    - **Seven (recommended):** your six plus "send the link again". Of the seven, three do
      real work before verifying (use the link, send it again, and "forgot password", which
      sends the same link); sign-in answers only "Email or password is incorrect"; and three
      can only refuse (confirming a reset and the two second-step sign-ins), kept as the
      cushion you chose in D60.
    - Four: use the link, send it again, forgot password and sign in. Leaner; it drops the
      cushion of D60.
    Without "send the link again", an owner whose link ran out could never get another.
    What would change the recommendation: testing shows the three that only refuse are
    never reached; then four.
13. **Answered by Mohsin, D65, 17 Dec 2026: accepted, except the number of emails, which
    he set at three a day in total.** New (17 Dec 2026, from D63), accept together, each
    with a sensible default (K14):
    - After choosing the password on the link's page, the person is signed in straight
      away, as after accepting an invitation.
    - A signup that is never finished keeps its workspace name for **7 days**, then it is
      deleted and the name is free again (built by IAM-09, before G4).
    - One email address can be named in **3 workspace sign-ups a day**; the fourth is
      refused until the next day.
    - **Your number (D65; the security review proposed 10):** one email address is sent at
      most **3 "confirm your email address" emails in 24 hours in total**, whatever caused
      them (a workspace sign-up, a portal sign-up, "send the link again" or "forgot
      password") and across all workspaces. The first email counts, so a person can ask
      for the link twice more that day. A stranger who knows the address can use up the
      three; the person then waits up to a day, and a link they already have still works
      for its 24 hours. This limits the mail a stranger can cause; it does not stop it
      (corrected 17 Dec 2026: this said "3 times an hour per workspace, so nobody can
      fill a stranger's mailbox", which the rule did not deliver).
    - The email with the link never shows the name or the workspace name somebody typed.
    - When someone creates a portal account for an address the team already knows as a
      customer, the name they typed is not used; the customer keeps the name on record.
    - The audit log says a workspace was created by "someone not yet proven", and names the
      owner from the moment they use the link.
    Recommended: accept. What would change it: people in demos taking longer than 7 days
    to open their mail (then 30), sign-ups blocked by the 3-a-day limit, or real people
    running out of their three emails.
14. New (17 Dec 2026, security review of PR #326), a real choice. Wrong passwords slow down
    the next sign-in to that account, for everyone, the real owner included. So a stranger
    who keeps typing wrong passwords for someone's email address can make that person wait
    up to 30 seconds per try, or be told to try again shortly, for as long as the stranger
    keeps trying (added 17 Dec 2026, security review). The stranger sees nothing
    and gets in nowhere, and anyone already signed in is not affected (K6, "Known limit").
    - **Accept it for the demo and decide again before G4 (recommended).** No cost now. One
      story later if you want it closed: a browser that has signed in to the account
      before is not slowed down by strangers.
    - Build that now, inside IAM-01a. No gap, but the first sign-in story grows by about
      a day and gains a second cookie to review.
    - Accept it for good. No cost; a nuisance could keep an agent out at the start of a
      shift.
    What would change the recommendation: real customer data arriving before that story is
    built.
15. New (17 Dec 2026, from D65), accept together unless you choose otherwise. Someone
    starts a workspace sign-up with an email address that has already been sent its three
    emails that day. What happens (K14.12)?
    - **The workspace is created, its name is held, and no email goes out (recommended,
      and what K14.12 says today).** The "Check your email" page tells everyone, every
      time, that we send at most three of these emails a day and that the link can be
      asked for again tomorrow. The person finishes the next day; the name waits 7 days.
      Risk: for up to a day a name is held that nobody can use, and the person learns why
      only from that general sentence. Nothing tells a stranger anything about the
      address.
    - Refuse the sign-up with "try again tomorrow". Nothing is held and the person is told
      at once. Risk: the refusal would depend on emails that only some addresses are
      sent, so it could be used to ask what a workspace knows about an address, and "what
      it reveals: nothing" (K14.6) would no longer hold.
    The fourth workspace sign-up for one address in a day is refused out loud either way
    (question 13); that refusal depends on sign-ups only. What would change the
    recommendation: people often starting a second workspace on the day they used up
    their emails.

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
