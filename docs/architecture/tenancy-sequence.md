# Tenancy sequence: from a request to a row (ARCH-01a, ADR 0002)

One use case, one transaction, one tenant. A request opens at most two transactions, one after
the other and never nested: the session hook's short one, then the use case's (ADR 0005 K6).
TEN-02 (#14) builds the API side of this; the database side exists after ARCH-01a.

Changed by ARCH-06 (11 and 13 December 2026): steps 2 and 4 to 6, the step numbers in the last
paragraph, and the 401 line below. Before, one line read "auth preHandler" and the heading read
"One request, one transaction, one tenant". Step 6 names the checks after the session hook,
in the order of ADR 0008 E3.

Corrected 15 Dec 2026 (ARCH-09): ADR 0008 E3 has nine named slots, not six (ARCH-08 corrects
E3 on the same day; before it, this file counted six). In order: tenant context
(steps 2 and 3), origin check and rate limit (`ip` rules) in the note after step 3,
session (steps 4 and 5), then the five of step 6: verification hold, two-factor gate, CSRF,
capability and rate limit (`workspace` rules). Step 9 names the isolation level that
`withTenant` writes into its `BEGIN` (ADR 0002 decision 4, added 15 Dec 2026).

```mermaid
sequenceDiagram
  autonumber
  participant C as Browser or widget
  participant A as apps/api (role helpdesk_api)
  participant U as Use case (packages/services)
  participant D as withTenant (packages/db)
  participant P as Postgres 18

  C->>A: HTTPS request, Host acme.<domain>
  A->>P: host lookup: tenant id for subdomain 'acme'
  Note right of P: tenant is the one global table. Today a SELECT without tenant context.<br/>Once TEN-01 merges, a SECURITY DEFINER lookup (G0), which also says<br/>whether the workspace is active (ADR 0005 K12).
  P-->>A: tenant id (or none: 404. Also 404 for a public operation of a workspace not yet active, ADR 0005 K12)
  Note over A: origin check, then rate limit (ip rules): slots 2 and 3 of ADR 0008 E3,<br/>before the session is read (onRequest).
  A->>D: session hook (onRequest): one short withTenant loads the principal (ADR 0005 K6, K9)
  D-->>A: principal (or none: 401, the same as no cookie)
  A->>A: verification hold, two-factor gate, CSRF, capability, rate limit (workspace rules) (onRequest, before the body is parsed, ADR 0008 E3)
  A->>U: handler calls the use case with tenant id and user
  U->>D: withTenant(tenantId, fn)
  D->>P: BEGIN ISOLATION LEVEL READ COMMITTED
  D->>P: SELECT set_config('app.tenant_id', tenantId, true)
  Note right of P: Transaction-local: gone at COMMIT or ROLLBACK,<br/>so the next user of this pooled connection has no tenant.
  D->>U: fn(tx)
  U->>P: repository queries through tx
  Note right of P: RLS adds tenant_id = app.tenant_id to every read,<br/>and checks it on every write. FORCE applies it to the owner too.
  P-->>U: rows of this tenant only
  D->>P: COMMIT (ROLLBACK if fn throws)
  U-->>A: result
  A-->>C: response
```

What happens when a step is skipped:

- **No `withTenant`** (a query on the bare pool): `app.tenant_id` is unset or `''`, the policy
  compares with NULL, and every tenant-owned table returns zero rows and accepts no write.
- **Wrong tenant ID in a query** (for example an ID from another workspace in the URL): RLS hides
  the row, so the API answers 404.
- **Another workspace's cookie** (step 4): the session row is invisible under RLS, so the
  answer is 401, the same as no cookie (ADR 0008 E2).
- **A request refused before the session is read** (the note after step 3; added
  15 Dec 2026): a wrong origin or a spent `ip` rate limit ends the request there (ADR 0008
  E3, slots 2 and 3), and no session is loaded.
- **A signed-in person who is held or gated** (step 6: email not verified, or staff
  with no confirmed second factor): 403 on a session operation; on an optional-session
  operation the request goes on as signed out; the `/staff` socket refuses them (ADR 0008 E4).
  Since D63 (17 Dec 2026) the "email not verified" half is a backstop: an unverified owner
  or customer has no password, so no operation gives them a session (ADR 0005 K11, K14).
- **A role that could skip RLS**: `connectDatabase()` refuses to start the process.

## From signup to the first session (D63, 17 Dec 2026; ADR 0005 K14)

A person chooses their password only after their email address is verified. Signup writes a
person and no password; the link's page sends nothing until the form is submitted; one
transaction then claims the link, sets the password, verifies the person, activates the
workspace and signs them in. The customer portal account (`signUp`, WEB-05) follows the same
steps on the workspace host, without the activation.

```mermaid
sequenceDiagram
  autonumber
  participant S as Browser that signs up
  participant A as apps/api
  participant P as Postgres 18
  participant W as apps/worker (email job)
  participant M as Mailbox of the address
  participant L as Browser that opens the link

  S->>A: POST /workspaces on the apex host (name, email, workspace name, subdomain, timezone, no password)
  A->>P: one withTenant: register_tenant, tenant_settings, the owner's user row (is_verified false), starter pack, audit workspace.created (actor anonymous), outbox rows
  Note right of P: No auth_account, auth_session or auth_token row. activated_at is null.
  A-->>S: 201 WorkspaceResponse. No cookie and no token: this browser holds nothing.
  W->>P: issue the email_verification token (only its hash is stored)
  W->>M: verification email, link to /verify-email on the workspace host, token in the URL fragment
  M->>L: the holder opens the link
  Note over L: The page reads the fragment and shows the password form.<br/>It sends no request that carries the token (a scanner or a preview changes nothing).
  L->>A: POST /auth/verify_email { token, new_password }
  Note over A: Before any transaction: schema (400), password rules and breached list (422).<br/>A refused password leaves the link usable.
  A->>P: one withTenant: claim the token, lock the person, set the password, is_verified = true,<br/>activate_tenant() for an owner, audit email.verified and session.created, create the session
  Note right of P: All of it commits together, or none of it.
  A-->>L: 200 SessionResponse and the session cookie: signed in. An owner then enrols a second factor.
```

Until step 8 commits: a sign-in for that address gets the generic failure of any wrong
password; `requestPasswordReset` answers 202 and sends nothing; every public operation not
marked in ADR 0005 K12 item 2 answers the unknown-host 404. An unfinished workspace signup is
released by the clean-up job (IAM-09, #291; ADR 0005 K14.10).

Step 6 happens once (corrected 17 Dec 2026, D67 to D70; this paragraph described a public
resend, three emails a day and an address typed twice). A sign-up sends one confirmation
email and no operation sends another. The address is typed once, and the page may suggest
a correction for the part after the `@` (ADR 0005 K14.1). A person whose email does not
arrive, whose link has expired or who mistyped the address contacts support, who sends a
fresh link by a command run in the worker (INFRA-33; ADR 0005 K14.6). That link goes
through steps 5 to 9 like the first: support never marks an address as confirmed.

After step 9, sign-in has its own rule (ADR 0005 K6): from the sixth failed attempt in
15 minutes each try waits longer, and the tenth locks the account until its holder sets a
new password (D69; the number is proposed). A locked account answers like any wrong
password.

The worker follows steps 8 to 14 of the first diagram with the tenant ID from the job payload, as role
`helpdesk_worker`. The tenant-job wrapper refuses a job with no tenant ID before its handler runs
(ADR 0006 J5). A job for all tenants is a system job: `forEachTenant` reads the `tenant` list and
runs one `withTenant` each (ADR 0006 J6).
