# ADR 0005: Sign-in uses Better Auth 1.7 with one account per person per workspace, isolated by RLS

- Status: Proposed. Accepted when Mohsin signs gate G0.
- Deciders: Mohsin, on the architect's recommendation. Needs security review (CLAUDE.md rule 5).
- Story: ARCH-02c (#112). Closes the "auth spike" condition in ADR 0001.
- Longer than one page on purpose: the spike code is deleted, so this file carries its evidence.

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

1. **One account per person per workspace, for customers and agents alike.** `auth_user` has
   `tenant_id` and `UNIQUE (tenant_id, email)`. Email is never unique globally.
2. **An agent is an account plus a row in our own `membership` table** (`tenant_id`, `user_id`,
   `role` in `owner`, `admin`, `agent`). A customer has no membership row. Better Auth's
   organisation plugin is **not** used: it assumes global users. "Organisation" in ADR 0001 means
   the tenant. A person who works at two workspaces has two accounts, each with its own password
   and TOTP.
3. **Better Auth never sees `tenant_id`.** Every auth table (`auth_user`, `auth_session`,
   `auth_account`, `auth_verification`, `auth_two_factor`, `membership`) has
   `tenant_id uuid NOT NULL DEFAULT app_tenant_id()`, `ENABLE` and `FORCE ROW LEVEL SECURITY`, and
   one policy with both `USING` and `WITH CHECK (tenant_id = app_tenant_id())`. `app_tenant_id()`
   returns `NULLIF(current_setting('app.tenant_id', true), '')::uuid`, so an unset tenant reads
   nothing and writes fail. Child tables use composite foreign keys `(tenant_id, user_id)`, so a
   row can never point across tenants. All of this is raw SQL in a migration, not Drizzle.
4. **Better Auth runs inside the request's tenant transaction.** Its Drizzle adapter is given a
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
| TOTP secrets encrypted at rest | Better Auth's two-factor plugin encrypts the secret with a key derived from the versioned `secrets` option, read from the environment. | 2 of 2 stored secrets are `$ba$1$...` ciphertext that decrypts to the working secret |
| Session tokens stored hashed | Better Auth 1.7.29 stores them in plain text and we found no option to change it. A wrapper around the adapter replaces `session.token` with its SHA-256 hash on every write and lookup. | 8 of 8 stored tokens are 64 hex characters; 0 raw tokens found in the database |

**Gap against the PRD wording.** SEC-03 says AES-256-GCM. Better Auth 1.7.29 uses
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
| `auth.ts` (Better Auth options), `session-token-hash.ts`, `crypto.ts` (argon2id) | `apps/api/src/auth/` | IAM-01, IAM-02 |
| `tenant-db.ts`: `withTenant` | the tenant transaction in `packages/services` | ARCH-01a |
| `tenant-db.ts`: tenant-bound database for the adapter | `apps/api/src/auth/` | TEN-01 |
| `schema.sql` (tables, RLS, role grants) | `packages/db/migrations/` raw SQL | ARCH-01a |
| `schema.ts` (Drizzle tables, no `tenant_id` property) | `packages/db/src/schema/` | ARCH-01a |
| membership check after sign-in | `requireCapability()` in `apps/api/src/auth/` loads the `membership` role and passes it to a pure function in `packages/domain/src/permissions/` (role and capability in, boolean out, no I/O) | IAM-05 |
| `mock-google.ts`, the tripwires in `harness.ts` | `packages/testing` | test-engineer |

### What later stories build on

- **TEN-01** creates the tenant, the first `auth_user` and its `owner` membership in one tenant transaction.
- **IAM-01** uses Better Auth email sign-in and reset. "A session from one workspace does not open another" is the RLS behaviour proven here: the session row is invisible, so the request is signed out.
- **IAM-02** uses the two-factor plugin with lockout of 5 wrong codes for 15 minutes (configured in the spike, not tested).
- **IAM-03** follows the linking policy above; `auth_account` is the PRD's `identity_link`.
- **IAM-07** invites by creating an `auth_user` plus `membership` in the inviter's tenant, and deactivates by deleting the membership and the user's sessions.

## Consequences

- **Forecast.** Prevents one workspace reading or taking over another's accounts, and a second auth rewrite. Cost to change later: the per-tenant account model is a one-way door once real users exist; swapping Better Auth for option B behind `apps/api/src/auth/` is expensive but possible because the tables are ours. Revisit if a Better Auth release breaks the wrapper or tenant-bound database twice, or if customers ask for one login across workspaces.
- **Our glue, re-tested on every upgrade:** the tenant-bound database, the hashed-token wrapper, the argon2id functions. Renovate must not auto-merge `better-auth`.
- **Limit of the wrapper:** a session read by anything other than its token returns the hash. IAM-04 (list and end sessions) must work by session id.
- **Release age.** 1.7.29 was published 28 Nov 2026, 11 days before the spike, so it meets the 7-day `minimumReleaseAge`. 1.7.30 (7 Dec 2026) does not until 14 Dec; do not use it before then.
- **Node.** `crypto.argon2` needs Node 24 or later. The project runs Node 26 (ADR 0001); Node 22 fails.
- **G4 cloud move:** nothing here blocks it. Sessions are in Postgres and there is no per-process state. The `secrets` list can be loaded from a secrets manager at boot. SEC-08 rate limits must be kept in Valkey so they hold across more than one API instance.

## How it is tested (fitness checks)

1. The 5 spike tests and the tripwires are ported to `apps/api/src/auth/*.integration.test.ts` by TEN-01 and IAM-01 to IAM-03, and run in `pnpm verify`.
2. A boundary rule fails the build if anything outside `apps/api/src/auth/` imports `better-auth`. `repo-structure.md` states the rule, but no script or lint rule on `main` enforces it yet (checked 9 Dec 2026). The story that first adds `better-auth` to `apps/api` (TEN-01) must add the check to `scripts/check-boundaries.mjs`.
3. TEN-02's tests fail if an `auth_*` table lacks a forced policy or the API role can bypass RLS.

## Not proven by the spike

- Finding the tenant from the request host before sign-in (the spike asked each tenant in turn), and creating a tenant as the app role (the spike used the migrator). ARCH-01a and TEN-01 own both.
- The refusal "this account has no membership here" for a customer using agent sign-in in the same workspace. The wrong-workspace test was refused earlier, as an unknown email.
- TOTP code reuse. The enrolment code and the first sign-in code were the same code in one 30-second window and both were accepted. IAM-02 "A code cannot be used twice" needs its own last-used check.
- Lockout, recovery codes (and that they are encrypted), admin reset of a second factor, password reset, email verification, invitations, session expiry, secret rotation.
- Signing in with an already linked Google identity; the duplicate-link refusal; Apple; "agents cannot link"; password confirmation before linking.
- Rate limits (SEC-08), argon2id cost under load, and the Socket.IO handshake (ARCH-02b).

## Evidence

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

1. Do you accept Better Auth 1.7.29 with the three pieces of our own glue, over the fallback?
2. Do you accept that agents, like customers, have one account per workspace, so a person at two workspaces signs in separately with a separate TOTP?
3. Do you amend SEC-03 to allow XChaCha20-Poly1305 for TOTP secrets, or do we build AES-256-GCM storage?
4. Is the linking policy right: links only from a signed-in session, keyed on the provider subject, and the provider email may differ?
5. Is the placement right: Better Auth only in `apps/api/src/auth/`, capabilities pure in `packages/domain/src/permissions/`?
6. Are you content that the "Not proven" list is covered by TEN-01, IAM-01 to IAM-04, IAM-07, ARCH-01a and ARCH-02b, with TOTP code reuse added to IAM-02?
