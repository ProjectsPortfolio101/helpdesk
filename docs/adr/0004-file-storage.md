# ADR 0004: Files live in one private S3 bucket under a tenant prefix, reached only by short-lived links

- Status: Proposed. Accepted when Mohsin signs gate G0.
- Deciders: Mohsin, on the architect's recommendation. Needs security review (uploads).
- Story: ARCH-01a (#11). Builds on ADR 0001 (SeaweedFS locally) and ADR 0002. INFRA-02c builds
  the upload and download operations on this.
- **Amended (D31, 14 Dec 2026):** rule 8 is one PUT per upload, and rule 1 says who creates the
  bucket. INFRA-02b was split: INFRA-02c builds the upload and download operations and
  `storageKey`; INFRA-02b creates the bucket and adds the `S3_PUBLIC_ENDPOINT` placeholder.
  Recorded by ARCH-08: rules 1 and 8, the public-endpoint consequence, the "Revisit when" line
  and the five pointers that named INFRA-02b for INFRA-02c's work were corrected 15 Dec 2026.
  Rule 9 (an upload link writes once) and its check were added 17 Dec 2026, after the
  security review of ARCH-08.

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

Rules INFRA-02c and later stories follow literally:

1. **Bucket.** One bucket, name from `S3_BUCKET` (default `helpdesk-files`), private: no public
   read, no anonymous listing. Only the api and worker credentials can reach it. The bucket is
   created by a setup step outside the application (a compose one-shot locally, the cloud setup
   at G4). No api or worker code creates, lists or deletes a bucket. (Added 15 Dec 2026, with
   D31: INFRA-02b builds the one-shot, `storage-setup`. Locally SeaweedFS has one S3 identity,
   so this rule is held by a source test, not by the store, until G4, where the setup and the
   runtime credentials must differ.)
2. **Key.** `tenants/<tenant_id>/<kind>/<row_id>`, both IDs as lower-case UUIDs. Kinds today:
   `attachments` (row in `attachment`) and `inbound-email` (row in `suspended_email`). Nothing a
   person typed goes into a key: the file name stays in `attachment.filename`.
3. **One builder.** Keys are built by one function, `storageKey(tenantId, kind, rowId)`, in
   `packages/services/src/storage/storage-key.ts`. No other code concatenates a key.
4. **The row is the only way to a file.** `attachment.storage_key` and
   `suspended_email.raw_storage_key` each have an anchored, case-sensitive regex `CHECK` that the
   key is exactly `tenants/<that row's tenant_id>/<kind>/<lower-case uuid>`, with the kind fixed
   per table (`attachments`, `inbound-email`), and are unique per tenant. Both tables are under
   RLS. The database does not require the key's row id to equal the row's `id`; INFRA-02c's
   `storageKey` builder enforces that.
5. **Upload.** Inside `withTenant`, the api inserts the `attachment` row (`scan_status =
   'pending'`, not yet attached), then returns a presigned upload URL for that exact key. The
   declared size and type are checked before signing; the scan job checks the real size and
   content and deletes what breaks the rules.
6. **Download.** Inside `withTenant`, the api loads the row by ID (another tenant gets 404 because
   RLS hides it), requires `scan_status = 'clean'`, and returns a presigned download URL. Links
   expire after 5 minutes. The api never lists the bucket and never accepts a key from a client.
7. **Delete.** Object first, then the row (how, and by which functions: ADR 0006 J5 and
   ADR 0014 R21; pointer added 17 Dec 2026). `attachment` has no cascading foreign key from
   `comment` or `kb_article`, so a row cannot vanish while its file remains. Deleting a tenant
   deletes everything under `tenants/<tenant_id>/` first.
8. **S3 API only, one PUT per upload.** Presigned URLs (SigV4). An upload is one presigned `PUT`
   of the whole file (Mohsin, D31, 14 Dec 2026); the api has no multipart or part-URL operation,
   and the 20 MB limit does not need one. No SeaweedFS filer paths or file IDs. Endpoint, region,
   bucket and credentials come from the environment. (Corrected 15 Dec 2026: this rule said
   "Presigned URLs (SigV4) and multipart upload".)
9. **An upload link writes once** (added 17 Dec 2026, security review of ARCH-08). Failure to
   prevent: the stored bytes change after the scan, while the row still says `clean`. An
   upload link expires after 5 minutes, like a download link (rule 6). Its signature covers
   the header `If-None-Match: *` (besides `Content-Length` and `Content-Type`, ADR 0008 L4),
   so the client must send that header, and the store then refuses a `PUT` to a key that
   already holds an object. INFRA-02c states the headers the client must send in the
   contract's description of `upload_url`, which is where a client reads them (added after
   the delta reviews of that day). The scan job reads the object once and scans those bytes. It
   sets `clean` only on a row that is `pending`, and a row that has left `pending` is never
   scanned again: a key the scan job emptied (rule 5) can be written once more while its
   link lives, and that object is never served and goes with the retention job.
   - **Not verified:** that SeaweedFS 4.57, the image compose pins, honours `If-None-Match: *`
     on a presigned `PUT`, and that the check and the write are one step in the store. No
     upload code exists yet, so nothing was run. INFRA-02c proves both against the pinned
     store (the rule 9 check under "How it is tested").
   - **If the proof fails,** INFRA-02c stops and reports it, and the upload operation does
     not ship. The fallback is then an amendment to this ADR, not a choice made in the story,
     because it adds a second key kind (rule 2): the scan job writes the bytes it scanned to
     a key that no link was ever signed for, and downloads are signed for that key only.
     Cost: each file is written twice, and delete (rule 7) removes two objects.
   - **Not the fallback:** starting the scan only after the link has expired. A `PUT` that
     began before the expiry may still be arriving after it, and every file would wait
     5 minutes.
   - **G4:** the cloud store must pass the same check before files move; it is a row on the
     G4 checklist. A store that fails it needs the fallback first.

   Options: the store refuses the second write (chosen: one signed header, no delay, no
   second copy; it rests on a store feature, hence the proof); a second key written by the
   scan job (the fallback: works on any S3 store, at the cost above); scan after expiry
   (rejected above). Cheap to change before files exist; expensive after, like the rest of
   this ADR. Revisit when a store we must use fails the check.

## Consequences

- Erasing or exporting one tenant's files is one prefix operation.
- A presigned link works for anyone who holds it until it expires. Accepted for 5 minutes; links
  are never logged or stored. An upload link also stops after its one write (rule 9).
- A file uploaded but never attached to a comment is an orphan until a retention job removes it.
- G4: the browser must reach the storage host named in the link. INFRA-02c reads a public endpoint
  setting (`S3_PUBLIC_ENDPOINT`) separate from the internal one; INFRA-02b adds its placeholder
  (corrected 15 Dec 2026). Nothing else blocks the move.
- The malware scanner (ClamAV, PRD open item) is not decided here.

## How it is tested (fitness checks)

- The two `CHECK` constraints and the unique keys are in migrations `0004_tickets.sql` and
  `0010_email.sql`; `tenant-isolation.integration.test.ts` proves tenant B cannot read tenant A's
  `attachment` or `suspended_email` rows, so it cannot learn a key, and ("Storage keys follow the
  ADR 0004 format") that the database rejects traversal, empty or extra segments, an unknown kind,
  and a non-UUID or upper-case row id.
- **To be added by INFRA-02c:** a unit test that `storageKey` puts the row's own `id` in
  the key; an integration test that tenant B asking for tenant A's attachment ID
  gets 404; and that a link stops working after its expiry. A lint rule (devops-engineer) that
  only `storage-key.ts` may contain the literal `tenants/`.
- **To be added by INFRA-02c, and by TKT-04 for the scan job clause (added 17 Dec 2026,
  rule 9):** a stack test against the pinned
  store, with a real upload link. The first `PUT` with the link succeeds. A second `PUT` with
  the same link and other bytes of the same length and type is refused, and a read of the
  object returns the first bytes. Two `PUT`s started together with the same link: exactly
  one succeeds. A `PUT` with the link but without `If-None-Match`, or with another value for
  it, is refused before anything is stored. Two tenants: a link signed for tenant A's key
  writes nothing under tenant B's prefix when the path is changed to B's key. TKT-04, with
  the scan job: a row whose object the scan job deleted stays as it is when a new object
  appears under its key, with no second scan and never `clean`. Fails when the bytes under a key can change after its first
  write, when the header is not part of the signature, when a link reaches another tenant's
  key, or when a row can become `clean` after it left `pending`. If the store fails the first three
  clauses, see "If the proof fails" in rule 9.
- **To be added by INFRA-02b (added 15 Dec 2026, rule 1):** a source test that no file under
  `apps/` or `packages/`, tests excepted, names an S3 operation that acts on a bucket and not on
  an object. It fails on any match of
  `\b(?:Create|Delete|Put|Get|List)[A-Za-z]*(?:Bucket|PublicAccessBlock)[A-Za-z]*`, which
  covers `CreateBucket`, `DeleteBucket`, `ListBuckets`, `PutBucketPolicy`, `PutBucketAcl`,
  `PutBucketCors` and `DeletePublicAccessBlock`. `HeadBucket` (a readiness check) is the one
  bucket operation allowed, and the pattern does not match it or the `Bucket` request field.
  The pattern is matched without regard to case, so `putBucketPolicy` on a client object is
  caught as well; a helper of our own is therefore never named with one of the five verbs
  followed by `Bucket` (added 15 Dec 2026).
  (Corrected 15 Dec 2026: the test looked only for `CreateBucket`, and with one all-powerful
  local identity a policy, ACL or CORS call does as much harm.) The stack test runs the
  `storage-setup` one-shot twice (the second run changes and deletes nothing) and finds that an
  unsigned request to the bucket is refused. Fails when runtime code can create, delete or
  reconfigure a bucket, or the bucket is readable without a signature.

## Revisit when

A customer needs its files in a separate account or region, or per-tenant storage quotas or
lifecycle rules are needed (then move to a bucket per tenant for those customers). The per-file
limit rises above about 100 MB, or uploads must resume after a dropped connection (then
multipart, which is a contract change). (Added 15 Dec 2026, with D31.)

## Questions Mohsin checks at G0

1. Is one shared private bucket acceptable, or do you want a bucket per tenant from day one?
2. How long may an uploaded but unattached file live before the retention job deletes it?
   Recommended: 24 hours.
3. Is a 5-minute link that works for anyone holding it acceptable for downloads (TKT-04 says yes)?
