# Tenancy sequence: from a request to a row (ARCH-01a, ADR 0002)

One use case, one transaction, one tenant. A request opens at most two transactions, one after
the other and never nested: the session hook's short one, then the use case's (ADR 0005 K6).
TEN-02 (#14) builds the API side of this; the database side exists after ARCH-01a.

Changed by ARCH-06 (11 and 13 December 2026): steps 2 and 4 to 6, the step numbers in the last
paragraph, and the 401 line below. Before, one line read "auth preHandler" and the heading read
"One request, one transaction, one tenant". Step 6 names the four checks after the session
hook, in the order of ADR 0008 E3; with tenant context and session they are its six slots.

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
  A->>D: session hook (onRequest): one short withTenant loads the principal (ADR 0005 K6, K9)
  D-->>A: principal (or none: 401, the same as no cookie)
  A->>A: verification hold, two-factor gate, CSRF, capability (onRequest, before the body is parsed, ADR 0008 E3)
  A->>U: handler calls the use case with tenant id and user
  U->>D: withTenant(tenantId, fn)
  D->>P: BEGIN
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
- **A signed-in person who is held or gated** (step 6: email not verified in time, or staff
  with no confirmed second factor): 403 on a session operation; on an optional-session
  operation the request goes on as signed out; the `/staff` socket refuses them (ADR 0008 E4).
- **A role that could skip RLS**: `connectDatabase()` refuses to start the process.

The worker follows steps 8 to 14 with the tenant ID from the job payload, as role
`helpdesk_worker`. The tenant-job wrapper refuses a job with no tenant ID before its handler runs
(ADR 0006 J5). A job for all tenants is a system job: `forEachTenant` reads the `tenant` list and
runs one `withTenant` each (ADR 0006 J6).
