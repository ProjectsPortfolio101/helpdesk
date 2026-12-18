# Changelog

All notable changes to this project are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- INFRA-01 Check every pull request with CI on a monorepo skeleton. Every pull request now gets one
  required `verify` check that covers lint, typecheck, unit, integration, end-to-end, accessibility,
  bundle size and vulnerable dependencies, secrets are blocked at commit and in CI, and Renovate
  opens dependency update pull requests.
- INFRA-02a Start the shared infrastructure with one command. Developers run `pnpm stack:up` to start
  Postgres, Valkey, object storage, email testing, Ollama and observability, and Postgres is backed up
  every night as an encrypted file. (Issue #10, PR #143)
- ARCH-01a Design the tenancy model and data model. The database schema for the MVP is in place, and
  the database itself stops one workspace from reading another workspace's data. (Issue #11, PR #151)
- ARCH-02a Developers have one published API contract. It covers all 139 MVP operations and generates
  an OpenAPI 3.1 document and a typed client, and CI fails if they fall out of date. Every signed-in
  operation is staff-only unless it is on the public list. (Issue #12, PR #166)
- INFRA-05 See the build's spend in depth. Mohsin can open the "Build spend" dashboard in Grafana to see
  spend by phase, agent, model and effort, their combinations, a forecast and the Fable cap, and it
  updates itself when the budget or phase files change. (Issue #190, PR #194)
- INFRA-07 Warn Mohsin before the build budget runs out. Grafana shows a warning at 80% and a stop at 100% of the phase budget and of the spend cap on the Fable model, and it opens on the "Build spend" dashboard, which shows each status; alerts appear in Grafana only, with no email or chat message yet. (Issue #217, PR #223)
- INFRA-03 Developers have the agreed repo layout. The e2e and evals workspaces, shared test helpers,
  and checks that refuse forbidden imports and drifted design tokens now run in `pnpm verify`. (Issue
  #260, PR #261)
- INFRA-14a GitHub now checks every pull request when it opens or is edited. The `pr-policy` check names the rule a PR breaks: a missing `Closes #` line, a missing scenario table, a TODO marker, or a wrong title or branch. A second job adds the `security` label by itself when a PR touches a security-sensitive path. It uses `main`'s copy of the rules, so a PR cannot weaken its own label, and it never removes the label. (Issue #262, PR #265)
- INFRA-14b GitHub moves board cards and clears `blocked` by itself. Story cards on the "Helpdesk build" board move to In progress when their pull request opens as a draft, to In review when it is marked ready, and to Needs Mohsin when the `needs-mohsin` label is added; when a story closes, `blocked` is removed from issues whose dependencies are all closed. (Issue #263, PR #290)

### Changed

- The repo is now the only master copy of the product requirements document (PRD). Changes need an
  approved pull request, and the 9 Dec 2026 G0 decisions are recorded in it. (PR #156, PR #155)
- ARCH-01c Database changes now reach every workspace's data. Migrations written from the new template
  check and update all tenants' rows, and a migration that would silently skip rows fails with an error.
  The new lint, `pnpm --filter @helpdesk/db lint:migrations`, refuses migrations that skip the template.
  Some rare SQL forms are still checked by review only; TEN-02 (#14) must close these before gate G4.
  Note: #164 was merged by hand, reverted in #170 to pass the merge gate, and re-applied in #171.
  (Issue #162, PR #171)
- INFRA-05b Tidy up after the spend dashboard. The "Build spend" dashboard file is now written in one step, so it never shows a half-written file, and the build's board script points at the "Helpdesk build" board. (Issue #218, PR #220)
- INFRA-15 The two-tenant leak test passes reliably on CI. The check that one workspace cannot read another workspace's data now opens 2 database connections instead of 164, and its slowest test has a 15-second limit. (Issue #272, PR #275)
- INFRA-16 Renovate never offers a snapshot build of the database library. Updates to `drizzle-orm` and `drizzle-kit` now come in their own pull request at an exact version, and they are never merged automatically. (Issue #279, PR #280)
- INFRA-14e The PR check passes changelog and design pull requests and refuses code hidden in them. Such a pull request passes `pr-policy` when it changes only `CHANGELOG.md` or files under `docs/`, and any other file on its branch fails the check and is named. (Issue #274, PR #282)
- INFRA-21 Repair a new agent worktree's packages before work starts. Run `node scripts/worktree-bootstrap.mjs` once in a fresh agent worktree and `pnpm lint` works there; until INFRA-22 (#304) lands, the offline install can still fail in fresh worktrees because the shared package store is read-only. (Issue #302, PR #303)
- INFRA-23 Keep CodeQL's code scanning to product code and workflows, not test files. A finding in test-only code no longer stops a merge; product code, `scripts/` and every workflow are still scanned, and the list of skipped paths is in the `config` input of `.github/workflows/codeql.yml` (decision D49). (Issue #306, PR #308)
- INFRA-26 Later branches no longer fail the INFRA-23 tests. A branch can add its own `test:infra-static` entry or edit `codeql.yml` outside the skip list without a false failure, and the CodeQL skip list is still checked in full. (Issue #312, PR #314)
- INFRA-14f The PR check judges every pull request with main's rules and the exact commit's files. A pull request can no longer change the rules that judge it, and the check now sees every changed file, whatever the number. (Issue #293, PR #349)

### Decided

- ARCH-02c Prove the sign-in approach before building accounts. Nothing changes for users yet: the
  team has chosen Better Auth, with a separate account for each workspace (ADR 0005). (Issue #112,
  PR #150)
- ARCH-01b Ticket history and audit entries cannot be edited or deleted once written. Nothing changes
  for users yet: the team has agreed how ticket events, side effects and audit entries are recorded
  (ADRs 0006 and 0007). The database keeps IP addresses in clear for 30 days, then hashes them, and
  keeps audit entries for 400 days. Migrations 0012 to 0014 add the three tables; the down step for
  0013 empties the webhook delivery log. (Issue #113, PR #158)
- ARCH-02b Chat design is settled before any chat code is written. Nothing changes for users yet: the
  team has agreed how chat rooms, message order, presence, routing and unverified chat requesters
  work (ADRs 0009 to 0013). (Issue #114, PR #186)
- ARCH-05 Redesign the chat around conversations. Nothing changes for users yet: a chat is now a conversation that creates no ticket until someone turns it into one, as set out in ADRs 0014 to 0016. (Issue #212, PR #219)
- ARCH-04a Choose the visual direction with four mood boards. Nothing changes for users yet: Mohsin chose direction A, calm and refined, with the Inter font; the boards are in `docs/design/moodboard`. (Issue #214, PR #222)
- ARCH-04b Every screen follows one design rulebook. Nothing changes for users yet:
  `docs/design/DESIGN.md` now sets the colours, states, accessibility rules and layouts for the
  agent app and the chat widget, and a CI check keeps the colour tokens in `packages/ui` matching
  the master copy. (Issue #215, PR #267)
- ARCH-06 The step 2 decisions are written into the architecture decision records. Nothing changes
  for users yet: ADRs 0002 and 0006 to 0009 now record how accounts, sessions, two-factor sign-in, email jobs,
  the audit log and the API contract will work. (Issue #257, PR #258)
- ARCH-08 File storage rules are written down. Nothing changes for users yet: each upload is one whole-file transfer, a stored file is deleted in a fixed order, and a setup step outside the app creates the storage bucket (ADRs 0004, 0006, 0008 and 0014). (Issue #323, PR #325)
- ARCH-09 Sign-in, sign-up and workspace owner rules are written down. Nothing changes for users yet: the sign-up holding page answers at most 5 presses an hour per connection, not the 10 first written (D87, 18 Dec 2026; ADR 0005 is corrected in ARCH-10, #348). (Issue #324, PR #326)
- Mohsin's step 2 decisions on sign-in, two-factor sign-in and invitations are in the product
  requirements document. Nothing changes for users yet, and the repo copy remains the only master.
  (PR #256)
- G0 is signed. Mohsin signed the architecture gate on 13 Dec 2026, so implementation may start.
  Nothing changes for users yet. (PR #259)

### Cut

- IAM-03 Linking a Google or Apple account for quicker sign-in moves to V1. Customers sign in with
  email and password in the MVP. Decided at gate G0 on 10 Dec 2026; split into IAM-03a (Google, issue
  #21) and IAM-03b (Apple, issue #117). (PRD PR #179)
