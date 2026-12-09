# Tenancy sequence: from a request to a row (ARCH-01a, ADR 0002)

One request, one transaction, one tenant. TEN-02 (#14) builds the API side of this; the database
side exists after ARCH-01a.

```mermaid
sequenceDiagram
  autonumber
  participant C as Browser or widget
  participant A as apps/api (role helpdesk_api)
  participant U as Use case (packages/services)
  participant D as withTenant (packages/db)
  participant P as Postgres 18

  C->>A: HTTPS request, Host acme.<domain>
  A->>P: SELECT id FROM tenant WHERE subdomain = 'acme'
  Note right of P: tenant is the one global table.<br/>No tenant context is needed to read it.
  P-->>A: tenant id (or none: 404)
  A->>A: auth preHandler: the session belongs to this tenant (ADR 0005)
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
- **A role that could skip RLS**: `connectDatabase()` refuses to start the process.

The worker follows steps 6 to 12 with the tenant ID from the job payload, as role
`helpdesk_worker`. A job for all tenants reads the `tenant` list and runs one `withTenant` each.
