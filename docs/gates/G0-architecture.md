# G0: Architecture (draft)

Status: **draft, not ready to sign.** The orchestrator fills each section as the P0 step 1 stories
merge. Do not sign until this line says "ready to sign".

Gate rule: no P0 step 2 story (TEN-01, TEN-02, IAM-01, IAM-02, IAM-05, IAM-07, INFRA-02b) starts
until `docs/gates/G0-architecture-SIGNED.md` is on `main`. Target date: 20 Dec 2026.

## What is reviewed

| Story | Issue | Delivers | PR | Status |
| --- | --- | --- | --- | --- |
| INFRA-01 | #9 | Monorepo skeleton, `verify` CI, Renovate, OSV and audit checks | #138 | Merged |
| INFRA-02a | #10 | Local infrastructure stack, build-spend dashboard, encrypted backups | | In progress |
| ARCH-01a | #11 | Tenancy and RLS model, initial schema, migration lint, leak test; ADRs 0002 to 0004 | | Paused (architect model access) |
| ARCH-02c | #112 | Auth spike, ADR 0005 (Better Auth or fallback) | | Paused (architect model access) |
| ARCH-01b | #113 | Event log, outbox and audit design | | Blocked by ARCH-01a |
| ARCH-02a | #12 | Zod API contract, generated OpenAPI, named public list | | Blocked |
| ARCH-02b | #114 | Real-time chat design | | Blocked |

## Questions Mohsin checks

Copied from the end of each ADR when its PR merges.

### ADR 0002 to 0004 (ARCH-01a): tenancy and RLS, IDs and ticket numbering, file storage

_Pending._

### ADR 0005 (ARCH-02c): sign-in approach

_Pending._

### ARCH-01b: event log, outbox and audit

_Pending._

### ARCH-02a: API contract

_Pending._ Also check that the named public list matches the decision of 9 Dec 2026 (sign-in,
signup, password reset, invite acceptance, help centre, web form, widget bootstrap and chat,
inbound email webhook, health checks), each with its non-session protection.

### ARCH-02b: real-time design

_Pending._

## Demo script (Mac mini)

_Filled when INFRA-02a and ARCH-01a merge:_ clean clone, `pnpm install`, `pnpm stack:up`, migrate,
run the leak test, open the "Build spend" dashboard, run a backup and a restore, open a PR and watch
`verify` go green.

## Scenarios passed against planned

| Story | Planned | Passed |
| --- | --- | --- |
| INFRA-01 | 6 | 6 |
| INFRA-02a | 4 | |
| ARCH-01a | 4 | |
| ARCH-02c | 3 | |
| ARCH-01b | | |
| ARCH-02a | | |
| ARCH-02b | 0 (design only) | |

## Decisions taken during step 1

- 9 Dec 2026: INFRA-02 split into INFRA-02a (infrastructure) and INFRA-02b (app images, health
  endpoints, uploads through the api, after G0); PRIV-03 banner moved to TEN-01.
- 9 Dec 2026: IAM-05 tests against the contract's named public list; ARCH-02a's list extended.
- 9 Dec 2026: TEN-02 reuses ARCH-01a's three database-level scenarios; size L to M.

## Cuts

None. P0 has nothing in the PRD cut order.

## Budget used

_From the Grafana "Build spend" dashboard at signing time._ P0 budget $90, Fable cap $60.

## Open risks

1. Architect model access (Fable 5.2 now needs usage credits): ARCH-01a and ARCH-02c are paused,
   and both are on the critical path to this gate.
2. Better Auth may not meet per-tenant customer accounts cleanly; the fallback in ADR 0001 costs
   more build time in IAM stories.
3. The local stack must fit in 8 GB of Docker memory on the Mac mini alongside Ollama.
