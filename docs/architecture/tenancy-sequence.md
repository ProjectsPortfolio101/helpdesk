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
  Since D74 (17 Dec 2026) the "email not verified" half is the normal path for a new owner:
  sign-up gives a held session, and so does a sign-in before verifying (ADR 0005 K11, K14).
- **A role that could skip RLS**: `connectDatabase()` refuses to start the process.

## From sign-up to the first full session (D74 and D77, 17 Dec 2026; ADR 0005 K14)

Email address and password are typed on one page (rewritten 17 Dec 2026: under D63 the
password was chosen on the link's page). The link alone opens nothing. The account opens
only when the link's token arrives together with a held session of the same person, or
with the password in the same sign-in request. The customer portal account (`signUp`,
WEB-05) follows the same rule on the workspace host, without the activation; how a
customer's browser gets its proof is WEB-05's to choose (ADR 0005 K14.1).

```mermaid
sequenceDiagram
  autonumber
  participant S as Browser that signs up
  participant A as apps/api
  participant P as Postgres 18
  participant W as apps/worker (email job)
  participant M as Mailbox of the address
  participant O as Another browser or device

  S->>A: POST /workspaces on the apex host (name, email, password, workspace name, subdomain, timezone)
  Note over A: Before any transaction: schema (400), password rule and breached list (422).
  A->>P: one withTenant: register_tenant, tenant_settings, the owner's user row (is_verified false),<br/>the password's hash, starter pack, audit workspace.created (actor anonymous), outbox rows, a hand-over token
  Note right of P: No auth_session row yet. activated_at is null.
  A-->>S: 201 WorkspaceResponse with handover_token, and a five-minute sign-up cookie (the token's other half).<br/>No session cookie, because this is the apex host.
  S->>A: POST /auth/sign_up/session on the workspace host { handover_token }, with the sign-up cookie
  A->>P: claim the token (single use, 5 minutes) and create a session
  A-->>S: 200 and the session cookie. The session is held and shows the holding page only.
  W->>P: issue the email_verification token (only its hash is stored)
  W->>M: a confirmation email, link to /verify-email on the workspace host,<br/>token and the address it was sent to in the URL fragment
  alt The link is opened in the browser that signed up
    M->>S: the page reads the fragment and asks getSession, and a held session answers
    S->>A: POST /auth/verify_email { token }, with the held session's cookie and CSRF header
    A->>P: one withTenant: lock the person, claim the token for that person, is_verified = true,<br/>activate_tenant() for an owner, end every session, create one new session, audit rows
    A-->>S: 200 and a new session cookie. Signed in. An owner then enrols a second factor.
  else The link is opened anywhere else (another device, a mail scanner, a preview)
    M->>O: the page reads the fragment and asks getSession, which answers 401. It shows the sign-in form,<br/>with the address from the link filled in.
    Note over O: No request has carried the token or the address, and nothing has changed.
    O->>A: POST /auth/sign_in { email, password, verification_token }
    A->>P: one withTenant: lock the person, check the password. Wrong: a failed sign-in, the token untouched.<br/>Right: claim the token, is_verified = true, activate, end every session, create one new session
    A-->>O: 200 and the session cookie, or the generic 401
    Note over S: The held session was ended. The holding page learns it from getSession (401)<br/>and shows the sign-in form, with the address it was showing filled in (D84).
  end
  opt On the holding page, before the link is used (D79)
    S->>A: POST /auth/verify_email/resend, with the held session's cookie and CSRF header
    A->>P: one withTenant: lock the person, read the session again. With a place left for the address:<br/>delete the unused links, queue one email. With no place left, change nothing
    A-->>S: 202, or 422 when the address has had its three emails
    S->>A: POST /auth/sign_up/email { email }, with the held session's cookie and CSRF header
    A->>P: one withTenant: lock the person. With a place left for the new address: change the address<br/>(at most 3 times), delete the links, end every session, create one new held session,<br/>audit signup_email.changed, queue one email. With no place left, change nothing
    A-->>S: 200 and a new session cookie (still held), or 422 and nothing changed
  end
```

Until step 11 or step 15 commits, the workspace is not active: every public operation not
marked in ADR 0005 K12 item 2 answers the unknown-host 404; a sign-in with the right
password and no token gives another held session; `requestPasswordReset` answers 202 and
sends nothing. An unfinished workspace sign-up is released by the clean-up job (IAM-09,
#291; ADR 0005 K14.10).

Steps 7 and 8 happen for each email that is queued: the first at sign-up, then one for each
"send again" (steps 17 to 19) and each change of address (steps 20 to 22) whose address has
a place left. One address is sent at most three such emails in 24 hours, across all
workspaces, and one sign-up changes its address at most three times (D79; ADR 0005 K14.6
and K14.12). A sign-up with no place left still succeeds, and its holding page says that
no email went out; "send again" and a change of address then answer 422 and change
nothing (D82 and D84). Both actions need the held session, so only a browser whose user typed the
sign-up password can ask. Each new link ends the earlier ones. The address is typed once at
sign-up, and the page may suggest a correction for the part after the `@` (ADR 0005 K14.1).
The link lives 24 hours (D72); when it has expired, the holding page sends a new one. A
person who forgot the sign-up password, is locked or has used up the limits contacts
support, who sends a link to set a new password by a command run in the worker (INFRA-33;
ADR 0005 K14.6). That command ends the old password and every held session, and support
never marks an address as confirmed.

Sign-in has its own rule (ADR 0005 K6): the third wrong password in a row locks the
account until its holder sets a new password (D69, D71), and a try waits only for the
failures of its own IP address. A locked account answers like any wrong password.

The worker follows steps 8 to 14 of the first diagram with the tenant ID from the job payload, as role
`helpdesk_worker`. The tenant-job wrapper refuses a job with no tenant ID before its handler runs
(ADR 0006 J5). A job for all tenants is a system job: `forEachTenant` reads the `tenant` list and
runs one `withTenant` each (ADR 0006 J6).
