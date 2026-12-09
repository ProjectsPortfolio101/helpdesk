# ADR 0004: Files live in one private S3 bucket under a tenant prefix, reached only by short-lived links

- Status: Proposed. Accepted when Mohsin signs gate G0.
- Deciders: Mohsin, on the architect's recommendation. Needs security review (uploads).
- Story: ARCH-01a (#11). Builds on ADR 0001 (SeaweedFS locally) and ADR 0002. INFRA-02b (#141)
  builds the upload and download operations on this.

## Context

Attachments (up to 20 MB, scanned before download, TKT-04) and raw suspended emails (EML-04) do not
belong in Postgres. Object storage has no row-level security, so the design must make it impossible
for one tenant to be handed another tenant's file. It runs on SeaweedFS on the Mac mini now and on
a managed EU S3-compatible store at G4.

## Options

1. **One private bucket, keys prefixed with the tenant ID, the database row as the only index.**
   Simple, no per-tenant setup; isolation depends on the API issuing links only after an RLS lookup.
2. **One bucket per tenant.** Separation at the storage layer too, but a bucket must be created at
   sign-up, providers cap bucket counts, and each SeaweedFS bucket reserves its own volumes.
3. **Files through the API to local disk, or as `bytea` in Postgres.** No new service, but local
   disk blocks the G4 move and large values bloat the database and its backups.

## Decision

Option 1. **Expensive to change** once files exist (every object would be copied and re-keyed).

Rules INFRA-02b and later stories follow literally:

1. **Bucket.** One bucket, name from `S3_BUCKET` (default `helpdesk-files`), private: no public
   read, no anonymous listing. Only the api and worker credentials can reach it.
2. **Key.** `tenants/<tenant_id>/<kind>/<row_id>`, both IDs as lower-case UUIDs. Kinds today:
   `attachments` (row in `attachment`) and `inbound-email` (row in `suspended_email`). Nothing a
   person typed goes into a key: the file name stays in `attachment.filename`.
3. **One builder.** Keys are built by one function, `storageKey(tenantId, kind, rowId)`, in
   `packages/services/src/storage/storage-key.ts`. No other code concatenates a key.
4. **The row is the only way to a file.** `attachment.storage_key` and
   `suspended_email.raw_storage_key` each have an anchored, case-sensitive regex `CHECK` that the
   key is exactly `tenants/<that row's tenant_id>/<kind>/<lower-case uuid>`, with the kind fixed
   per table (`attachments`, `inbound-email`), and are unique per tenant. Both tables are under
   RLS. The database does not require the key's row id to equal the row's `id`; INFRA-02b's
   `storageKey` builder enforces that.
5. **Upload.** Inside `withTenant`, the api inserts the `attachment` row (`scan_status =
   'pending'`, not yet attached), then returns a presigned upload URL for that exact key. The
   declared size and type are checked before signing; the scan job checks the real size and
   content and deletes what breaks the rules.
6. **Download.** Inside `withTenant`, the api loads the row by ID (another tenant gets 404 because
   RLS hides it), requires `scan_status = 'clean'`, and returns a presigned download URL. Links
   expire after 5 minutes. The api never lists the bucket and never accepts a key from a client.
7. **Delete.** Object first, then the row. `attachment` has no cascading foreign key from
   `comment` or `kb_article`, so a row cannot vanish while its file remains. Deleting a tenant
   deletes everything under `tenants/<tenant_id>/` first.
8. **S3 API only.** Presigned URLs (SigV4) and multipart upload; no SeaweedFS filer paths or file
   IDs. Endpoint, region, bucket and credentials come from the environment.

## Consequences

- Erasing or exporting one tenant's files is one prefix operation.
- A presigned link works for anyone who holds it until it expires. Accepted for 5 minutes; links
  are never logged or stored.
- A file uploaded but never attached to a comment is an orphan until a retention job removes it.
- G4: the browser must reach the storage host named in the link. INFRA-02b needs a public endpoint
  setting separate from the internal one. Nothing else blocks the move.
- The malware scanner (ClamAV, PRD open item) is not decided here.

## How it is tested (fitness checks)

- The two `CHECK` constraints and the unique keys are in migrations `0004_tickets.sql` and
  `0010_email.sql`; `tenant-isolation.integration.test.ts` proves tenant B cannot read tenant A's
  `attachment` or `suspended_email` rows, so it cannot learn a key, and ("Storage keys follow the
  ADR 0004 format") that the database rejects traversal, empty or extra segments, an unknown kind,
  and a non-UUID or upper-case row id.
- **To be added by INFRA-02b (#141):** a unit test that `storageKey` puts the row's own `id` in
  the key; an integration test that tenant B asking for tenant A's attachment ID
  gets 404; and that a link stops working after its expiry. A lint rule (devops-engineer) that
  only `storage-key.ts` may contain the literal `tenants/`.

## Revisit when

A customer needs its files in a separate account or region, or per-tenant storage quotas or
lifecycle rules are needed (then move to a bucket per tenant for those customers).

## Questions Mohsin checks at G0

1. Is one shared private bucket acceptable, or do you want a bucket per tenant from day one?
2. How long may an uploaded but unattached file live before the retention job deletes it?
   Recommended: 24 hours.
3. Is a 5-minute link that works for anyone holding it acceptable for downloads (TKT-04 says yes)?
