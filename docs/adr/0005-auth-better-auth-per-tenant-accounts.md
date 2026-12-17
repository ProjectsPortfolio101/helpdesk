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
The rules here are numbered K1 to K13 so that no label is used twice across the ADRs (ADR 0006
already has rules A1 to A5). The stories build from the rules, not from the plan.

| Step 2 answer | Rules here | Also in |
| --- | --- | --- |
| A1: auth tables, no `auth_user`, no `membership`, our own two-factor | K1 to K4, K7, the stop rule | |
| A2: links, credentials and sessions | K5, K6, K8 | ADR 0008 E1 |
| A4: how "deactivated" is stored | K9, K10 | ADR 0009 amendment |
| A8: unverified accounts, with decision D30 (14 Dec 2026; it replaced D4 (a); corrected 15 Dec 2026) | K11, K12 | ADR 0008 E4 |
| A9: one transaction per use case, not per request | K6 | ADR 0008 E3 |
| Not a step 2 answer: the security review of PR #258, finding 3 (13 Dec 2026) | K13 | ADR 0006 J6 |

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

**Rules (K1 to K13).**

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
  `checkPassword` runs a dummy argon2id check for an unknown email. A fourth method needs a
  change to this ADR. **There is no transaction per request:** the `tenant-context` plugin only
  resolves the tenant ID; the session hook runs one short `withTenant` to load the principal;
  the use case opens its own `withTenant`. **A backoff delay never holds a database
  connection. One argon2id run inside a port call does** (corrected 13 Dec 2026: `checkPassword`
  and `setPassword` hash inside the caller's `tx`, so the earlier sentence "or a password hash"
  was false as the port is designed). For one address it is bounded by `signin_ip` (20 per IP
  per minute, IAM-01a, through INFRA-11) and the held-request cap (IAM-01a). A flood from many
  addresses is not bounded by either; the first `@perf` story measures it and decides whether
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
  3. **A full backoff answers 429 with the delay it would have imposed.** A sign-in that
     meets IAM-01a's held-request cap (three requests already waiting on a key) answers 429
     `rate_limited` with `Retry-After` set to the delay that request would have waited: the
     larger of its account value and its address value, the number the backoff itself
     uses, in whole seconds and never under 1. The delay comes from the failure counts
     alone, and a failure for an unknown address is counted like any other, so the header
     says nothing about whether an account exists. It is not INFRA-11's formula (the time
     until the oldest counted request leaves the window), which here could say 15 minutes.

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
       `SELECT id, role, deactivated_at FROM "user" WHERE ... FOR UPDATE`. Every use case that
       changes a credential or ends all of a person's sessions calls it before its first
       write for that person. The list (corrected 15 Dec 2026, security review:
       `changePassword` and erasure were missing, and `signOut` was not ruled out):
       `confirmPasswordReset`; `changePassword` (WEB-04; the same use case serves staff,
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
     erasure (D17).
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
- **K11. Unverified accounts.** Sign-in gives an unverified account a normal session.
  `SessionUser` gains `email_verified`. A pure rule,
  `isHeldForVerification({ role, isVerified })` in `packages/domain/src/auth/`, says whether
  the session is held: true for an `owner` or an `end_user` whose `isVerified` is false; false
  for an `agent` or `admin` whatever `isVerified` says; false for anyone verified. It takes no
  clock and no creation time (corrected 15 Dec 2026, D30: `createdAt`, `now` and `graceHours`
  are removed with the 24-hour window). A held session gets 403
  `email_verification_required` on every session operation except those the contract marks
  `allowed_while_unverified`: `getSession`, `signOut`, `resendVerificationEmail`. Default deny: a
  new operation is held unless marked. The hold is not for session operations only: on an
  optional-session operation a held session counts as no session, and the `/staff` socket
  refuses a held person (ADR 0008 E4.3, ADR 0009; corrected 13 Dec 2026). The ARCH-02c review asked for `requireEmailVerification`;
  the PRD scenario (the owner signs in and sees only verify-email) cannot pass with it, so the
  security reviewer confirms on the INFRA-10 or TEN-01 PR that this guard protects equally.
- **K12. Who is held, and when (D30, 14 Dec 2026; it replaced D4 (a); corrected 15 Dec 2026).**

  | Who | Rule |
  | --- | --- |
  | Owner, email not verified | Held at once, from the first request after sign-in: only the three operations marked `allowed_while_unverified` answer (K11), so the only screen is verify-email with its resend (PRD TEN-01). No clock is involved. **A held owner cannot enrol a second factor:** the enrolment operations are not marked `allowed_while_unverified`, and the hold answers before the two-factor gate (ADR 0008 E3). After verifying, the owner is staff with no second factor, so only the five operations marked `allowed_without_two_factor` answer until they enrol (ADR 0008 E4.2). Corrected 15 Dec 2026: "the admin area for 24 hours" and the sentence that enrolment was not held in that window are superseded |
  | The owner's workspace | **Nothing public works until the owner's email is verified**: help centre, web form, widget and inbound email. `tenant.activated_at` (the global table) is set when the owner verifies, by `activate_tenant()`, and is returned by the host lookup, `resolve_tenant_by_subdomain(text)`. **Default deny** (corrected 13 Dec 2026; "each public surface checks it" and "each later public story adds its check" are superseded): the `tenant-context` plugin refuses, by the rules "Nothing public before activation" below. TEN-01 builds the column, the five tenant functions (below), the mark and the refusal |
  | Customer (`end_user`) | Held at once, by the same rule (WEB-05; corrected 15 Dec 2026) |
  | Invited agent or admin | Never held: the invitation token proves the mailbox |

**Nothing public before activation (K12, TEN-01; corrected 13 Dec 2026, code review of PR #258,
finding 5).** The hold on a workspace is default deny, like the two holds on a session (ADR
0008 E4): a public operation nobody marked is refused, so no later story can forget a check.

1. **The refusal.** For a request on a workspace host whose `activated_at` is null, the
   `tenant-context` plugin lets a `session` operation through and refuses every other
   operation (`public`, with or without `session: 'optional'`, and `visitor_token`: every
   operation on the named public list) unless its public-list entry is marked
   `allowed_before_activation`. The answer is the 404 of an unknown host, byte for byte (ADR
   0008 E2 row 1): it does not say that the workspace exists. The plugin already holds
   `activated_at` from the host lookup, so the refusal costs no query.
2. **The mark** is a field on the entry in `publicOperations` (ADR 0008 section 5), so it is
   under security review. Marked, exactly six: `signIn`, `verifySignInTwoFactor`,
   `verifySignInRecoveryCode`, `verifyEmail`, `requestPasswordReset`, `confirmPasswordReset`.
   They are what the owner needs to get in
   and verify (corrected 15 Dec 2026, D30: there is no 24-hour window); none
   shows a customer anything. The spec lint compares the set of marked operations with this
   list, name by name, and fails on any difference: a mark added, removed or moved to another
   operation. Changing the list is a change to this ADR (corrected 15 Dec 2026, security
   review: the lint counted the marks, and a count lets a swap through).
   **Why six, not eight or four** (decided by Mohsin, D60, 17 Dec 2026; D16 said eight).
   Before activation the workspace holds one person, the unverified owner, who is held (K11)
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
   IAM-02a: until then the lint has no entry to compare for that name, which is not a
   difference; from then on the entry must carry the mark. **Whatever the count:** if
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
  role that crosses workspaces). Owner: a story the orchestrator files. Recommended: beside
  PRV-03 in P6; **it must merge before G4**, when real personal data first arrives. Until then
  the data is demo data (CLAUDE.md rule 7).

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
| The session cookie and the full backoff (added 17 Dec 2026, K6; fake clock and injected sleep, never a real wait). After a staff sign-in the response carries one `Set-Cookie` named `__Host-helpdesk-session` with `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/` and `Max-Age=604800`, and no `Domain` and no `Expires`; a customer's has `Max-Age=7776000`; no `Set-Cookie` in the response has another session cookie name (none starts `better-auth` or `__Secure-`). A request that presents the cookie 11 hours later gets no `Set-Cookie` for it. With 7 failures counted and three sign-ins held for one account and address, a fourth answers 429 `rate_limited` with `Retry-After: 4` (IAM-01a's schedule: the eighth attempt waits 4 s), the same for an address with an account and one without, and `checkPassword` is not called. Two workspaces: the cookie A issued is 401 at B, and failures at A leave a sign-in at B undelayed | IAM-01a | the name, an attribute or the lifetime differs, the cookie is sent again, `Retry-After` is not the delay or differs between a real and an unknown account, or A's counts reach B |
| The two-factor cipher: two encryptions of one secret for one person give different bytes (a fresh IV each time); `secret_enc` copied from person P to person Q in the same workspace, from A's row to the same person's row at B, or kept while `key_version` is changed, fails to decrypt and the code is refused, never accepted and never read as "not enrolled"; after the rotation run every row decrypts under the new version and its IV has changed | IAM-02a (the cipher), IAM-02b (the rotation run) | an IV repeats, a moved ciphertext decrypts, or a failed decryption opens the gate |
| RFC 6238 appendix B vectors pass; one code in two parallel requests succeeds once; locked at 14 min 59 s and open at 15 min 00 s; the counter is committed although the request is refused; a recovery code works once under two parallel uses; A's code and A's recovery code presented at B for the same email are rejected and B's counter does not move | IAM-02a | a code is accepted twice, a refused attempt is not counted, or B's row changes |
| A person marked deactivated while a session row still exists gets 401 on every session operation, generated from the contract; the same email at B is unaffected | IAM-05 | any operation answers other than 401, or B's session ends |
| After `deactivateUser`: sign-in gives the generic error, a reset sends no mail, the old cookie is 401, six open tickets are unchanged | IAM-07 | any side door opens |
| `isHeldForVerification`: an unverified owner is held however long ago they signed up (no time is passed in); a verified owner is not; an unverified customer is held; an agent or admin is never held, whatever `isVerified` says (corrected 15 Dec 2026, D30) | TEN-01 | the rule takes a time, or any of the four answers changes |
| A held owner gets 403 on every session operation not marked `allowed_while_unverified`, generated from the contract; an unverified owner at A changes nothing for B | TEN-01 | an unmarked operation answers |
| The host lookup reports a workspace not active until its owner verifies | TEN-01 | a public surface is served before verification |
| For workspace A with `activated_at` null, a test generated from the contract over every operation on the named public list with `base: 'api'` (test handlers on the real contract operations, as in ADR 0002's testing note): each unmarked one answers 404, byte-identical to an unknown host; the six marked ones answer; `inspectInvitation` and `acceptInvitation` answer the unknown-host 404 (six marks, D60, 17 Dec 2026; corrected 15 Dec 2026, D30); a session operation answers its owner. After `activate_tenant()` every one answers. Workspace B, active, answers throughout. The spec lint compares the set marked `allowed_before_activation` with the list of K12 item 2, name by name: the test adds a mark, removes one and moves one to an unmarked operation, and each of the three fails (corrected 15 Dec 2026, security review) | TEN-01 | an unmarked public operation answers for an inactive workspace, the 404 differs from an unknown host, B is affected by A, or the lint passes a marked set that differs from the list |
| Mail for an address of a workspace with `activated_at` null is handled exactly as mail for an unknown address: no ticket, no row in that workspace; the same mail after activation creates the ticket; mail for active workspace B is unaffected | the first inbound email story (EML-01) | mail reaches a workspace before its owner verified |
| An unverified owner gets 403 `email_verification_required` on `startTwoFactorEnrolment`, on `confirmTwoFactor` and on an admin operation (the hold answers before the gate). After `verifyEmail`, with no confirmed second factor, the admin operation is 403 `two_factor_enrolment_required` and the five marked ones answer 2xx; after confirming a code the admin operation answers. No clock is involved (corrected 15 Dec 2026, D30) | IAM-02a (TEN-01 owns the hold) | an unverified owner enrols or reaches the admin area, or a verified owner reaches it with one factor |
| Only `apps/api/src/auth/**` imports `better-auth` | INFRA-03 | any other file imports it |
| The catalog shows no `ip_address` column on `auth_session`; or, in the fallback shape of K13.5 only, the column is NULL after `createSession` and after a sign-in through the route, and an `UPDATE` that sets it fails with `23514`. The same holds for a session at workspace B (corrected 15 Dec 2026, K13.5) | INFRA-10 (the catalog, the port), IAM-01a (the route) | the column exists in any other shape, or an address is stored on a session row |
| `purgeEndedSignInRows` with a fake clock, run inside `withTenant(A)`: an agent's session idle for 12 h 01 min is deleted and one idle for 11 h 59 min is kept; a session past the absolute limit is deleted although it was used a minute ago; a customer's session follows the customer limits; a used token and an expired token are deleted, an unused unexpired one is kept; an invitation accepted, revoked or expired 31 days ago is deleted, one ended 29 days ago is kept, an open one is kept. No `audit_event` and no `outbox_event` row is written. Workspace B's rows of the same ages are all still there, and running it for B then deletes B's only. `auth-cleanup` is in `SYSTEM_JOBS` | the clean-up story (K13) | a live row is deleted, an ended row survives a run, the job writes an audit row or an event, or a run for A changes B |
| Pre-invite hijack, extended (added 15 Dec 2026, K10): Mallory registered Aisha's address as a customer and holds a session, a pending second-step token and an unused reset token; after Aisha accepts, Mallory's password, session and both tokens are refused and no recovery code of the old account works. An acceptance whose insert meets a row committed meanwhile (the test's own connection inserts the customer row after the claim) ends on the existing-row path with one `"user"` row. The same address at workspace B is untouched | IAM-07 | any credential made before acceptance still works, two rows exist for one address, or B changes |
| Two connections, no timers (added 15 Dec 2026, K8.4): while connection 1 holds `lockPersonForCredentialChange` for P, `lockPersonForSignIn` for P on connection 2 is waiting (read from `pg_locks`, not from a timeout) and returns when connection 1 commits; for person Q, and for the same email at workspace B, it returns at once; two `lockPersonForSignIn` calls for P do not wait on each other | INFRA-10 | the two locks can be held together for one person, or one person's lock delays another person or workspace B |
| The test's own connection plays the other transaction (added 15 Dec 2026, K8.4). (a) It holds `FOR UPDATE` on P; a sign-in with P's correct password is waiting; the test changes P's password and commits; the sign-in answers the generic failure and no session row exists. (b) It holds `FOR KEY SHARE` on P and inserts a session row for P; `confirmPasswordReset` (and, in IAM-07, `acceptInvitation` and `deactivateUser`) is waiting; the test commits; the use case completes and that session row is gone | IAM-01a (a), IAM-01b (b), IAM-02a (the second step, as a), IAM-07 (b) | a session made from an old credential survives the change |
| A spy over `AuthPort.setPassword` and `revokeSessions`, run through every use case that reaches either (added 15 Dec 2026, K8.4). At the moment of each call, before the function's own first statement, a second connection in workspace A's context runs `SELECT 1 FROM "user" WHERE id = $1 FOR KEY SHARE NOWAIT` for that person: it fails with `55P03` (the caller holds the lock), or returns no row because the calling transaction inserted the person (signup, a new invitee); it never returns a row. For the same email at workspace B the statement returns B's row at once. `signOut` reaches neither function. A last case calls `revokeSessions` in a transaction that took no lock: when it returns, the same statement fails with `55P03` | IAM-07 (the spy, over every use case that exists then); WEB-04 adds `changePassword` and PRV-02a adds erasure to its list | a use case sets a password or ends sessions without holding the lock, `revokeSessions` deletes without locking, or B's row is locked |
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
| The socket kick for every way a session ends (corrected 13 Dec 2026, code review of PR #258, finding 4: sign-out had no owner). `revokeSessions` enqueues `access.revoked` with `kind: 'user'` and the person's ID; `signOut` enqueues it with `kind: 'session'` and the session's ID; each in the same transaction as its delete (ADR 0010 section 8). Until then the 60-second re-validation is the bound (ADR 0009 section 7) | the realtime enabler before the first socket story (ADR 0009) adds both enqueues, in one change to `packages/services/src/identity/` |
| Public routes check `tenant.activated_at` (**superseded 13 Dec 2026:** the `tenant-context` plugin refuses by default, "Nothing public before activation") | TEN-01 builds the refusal, the mark and the generated test; the first inbound email story (EML-01) builds the one check outside the plugin; the KB, web form and widget stories add nothing |
| Measure how long one argon2id hash holds a pool connection under a sign-in flood, and size the pool from it (K6) | the first `@perf` story |
| G4 checklist: the cookie-signing key, the two-factor key list and `RECOVERY_CODE_KEY` come from a secrets manager; the clean-up job of K13 is running (it purges ended sessions, tokens and invitations) | G4 gate file |
| The clean-up job for ended sign-in rows (K13): `auth-cleanup`, `purgeEndedSignInRows`, the grants and the fitness row above | a new story the orchestrator files; recommended beside PRV-03 (P6), and before G4 without exception |
| Erasing a person also deletes, at once, the `invitation` rows sent to that person's address (**decided by Mohsin, D17, 13 Dec 2026**; corrected 15 Dec 2026; an invitee who never accepted has no `"user"` row, so erasure must look in `invitation` by address). Erasure takes the invitation rows first and then `lockPersonForCredentialChange`, the order of K8.4 (added 15 Dec 2026) | PRV-02a's refinement, with its PRD line in a `prd/*` PR (orchestrator) |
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
   14 Dec 2026, which replaced D4 (a))** (K12; corrected 15 Dec 2026).
6. New: if INFRA-10 fails a proof, a new ADR proposes dropping Better Auth (the stop rule).
7. New (13 Dec 2026), accept together with 8: until the owner has verified their email, anyone
   opening the workspace's help centre, web form or chat widget sees the same "not found" as
   for a workspace that does not exist, and mail sent to it is treated as mail to an unknown
   address. Signing in, resetting a password and verifying the email still work (K12); nobody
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
   owner invite (then eight, which reopens D18).
8. New (13 Dec 2026): old sign-in records are deleted once a day. An expired session and a
   used or expired link go at once. **An invitation that was accepted, cancelled or has
   expired is kept for 30 days and then deleted (decided, D15, 13 Dec 2026; corrected
   15 Dec 2026).** The reason for 30 days: the time the audit log keeps an IP address (K13).
9. New (15 Dec 2026), accept together: an invitation link stops working for good when its
   use is refused because the person is already on the team, and when an admin removes the
   person or changes their role. The admin sends a new invitation if one is wanted. It costs
   one more click in a rare case and closes a way back in for someone who was removed (K9,
   K10). Recommended: accept. What would change it: admins often re-inviting by mistake.
10. New (17 Dec 2026), accept together: someone who closes the browser and comes back is
    still signed in, until they have been away for the idle time you set (12 hours for
    staff, 30 days for a customer) or the session reaches its longest life (7 or 90 days).
    This is what those times in the PRD mean, so nothing new is decided (K6). Recommended:
    accept. The other choice, signing out whenever the browser closes, would make a
    customer sign in on every visit, whatever the 30 days say, and staff after every
    restart of the browser.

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

> **Read with the ARCH-06 amendment at the top of this file:** this section records the spike as it ran on 9 Dec 2026, with `auth_user`, a `membership` table and Better Auth's two-factor plugin. It is the evidence for option A, not the design: the design is rules K1 to K13.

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
