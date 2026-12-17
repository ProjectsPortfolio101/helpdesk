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
- **A role that could skip RLS**: `connectDatabase()` refuses to start the process.

The worker follows steps 8 to 14 with the tenant ID from the job payload, as role
`helpdesk_worker`. The tenant-job wrapper refuses a job with no tenant ID before its handler runs
(ADR 0006 J5). A job for all tenants is a system job: `forEachTenant` reads the `tenant` list and
runs one `withTenant` each (ADR 0006 J6).
