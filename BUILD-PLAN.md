# Build plan: Helpdesk + Live Chat MVP with Claude Code

Stage 4 of the product process. Inputs: the signed-off PRD (`docs/prd/PRD.md`, 11 epics, about 85
user stories with Gherkin acceptance criteria) and its story standard (PRD Appendix A, copied to
`docs/stories/TEMPLATE.md`). Output: this plan, `CLAUDE.md`, and the agents in `.claude/agents/`.

## 0. Stack

Agreed with Mohsin on 8 Dec 2026 and recorded with versions, reasons and team disagreements in
`docs/adr/0001-tech-stack.md`: Node 26, TypeScript 7, pnpm 12 + Turborepo; one Next.js 16 app
(Tailwind 4, shadcn/ui), a Preact widget; Fastify 5 REST with a Zod contract, Socket.IO 4.8 (Redis
Streams adapter), Better Auth (spike before G0), BullMQ 6; Postgres 18 + Drizzle 1.0, Valkey 9;
SeaweedFS, Postmark then SES, `grafana/otel-lgtm`, Sentry (EU); Vitest 5, Playwright, Oxlint. Changing
any of it needs a new ADR.

## 1. The team

One orchestrator (the main Claude Code session) and ten sub-agents. Only the orchestrator can start
sub-agents (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=1`), and only the orchestrator can merge.

| Agent | Model | Effort | Purpose | Writes to | Done when |
| --- | --- | --- | --- | --- | --- |
| orchestrator | Opus 5.5 | high | Backlog, just-in-time story refinement, delegation, budgets, gates, merging | GitHub Issues and board, `docs/phase.json`, gate checklists | Story merged through the merge gate; phase gate prepared |
| architect | Fable 5.2 | high | P0 architecture, ADRs, escalations after two failed attempts | `docs/adr`, `docs/architecture`; schema and OpenAPI in P0 only | ADR written; G0 checklist ready |
| backend-dev | Sonnet 5.5 | medium | API, domain, schema and migrations, rules, email, workers | `apps/api`, `apps/worker`, `packages/{domain,db,rules,email,api-spec}` | `@ID` tests pass; `pnpm verify` green; draft PR |
| realtime-dev | Fable 5.2 | high | Socket.IO rooms, ordering, idempotency, presence, routing, reconnection | `packages/realtime`, `apps/api/src/realtime`, socket clients | As above, plus reconnect, multi-instance and latency checks |
| frontend-dev | Sonnet 5.5 | medium | Agent app, admin, portal, help centre, widget UI | `apps/web`, `apps/widget`, `packages/{ui,i18n}` | As above, plus axe clean and bundle budgets |
| ai-engineer | Sonnet 5.5 | medium | LLM gateway, redaction, drafts, summaries, triage, eval set | `packages/ai`, `evals`, AI routes and jobs | As above, plus `pnpm eval` meets AI-05 |
| test-engineer | Sonnet 5.5 for tests (Mode 1); Opus 5.5 for the QA review (Mode 2) | medium | Failing tests first from Gherkin; then verifies each scenario | tests, `e2e`, fixtures, `docs/stories/<ID>.md` | Mode 1: failing tagged tests pushed. Mode 2: per-scenario verdict |
| security-reviewer | Opus 5.5 | high | ASVS L2 and GDPR review of sensitive PRs (read-only) | PR comments only | Verdict posted; no open critical or high finding |
| code-reviewer | Opus 5.5 | medium | Correctness against the story, lanes, test quality, design (read-only) | PR comments only | Verdict posted |
| devops-engineer | Sonnet 5.5 | medium | Docker, CI, pre-commit, tunnel, observability, backups, later the cloud move | `infra`, compose, workflows, `scripts` | Works from a clean clone; documented |
| docs-writer | Haiku 5.5 | low | Changelog, guides | `CHANGELOG.md`, `docs/guides` | Entries match merged PRs |

### Why these models

Prices are Anthropic API list prices per million input and output tokens (December 2026).

- **Opus 5.5 ($4 / $20) for the orchestrator.** It makes the most consequential repeated decisions
  (is this story ready, is this PR really done, when to stop), over a long session. Fable would be
  stronger but costs twice as much on every turn of the longest-running session.
- **Fable 5.2 ($8 / $40) for the architect and realtime-dev.** Tenancy and RLS, the event log, the rule
  engine and the real-time design are expensive to get wrong and hard to change later, and so are the
  concurrency bugs of live chat (ordering, duplicates, reconnect races). The architect uses Fable for a
  handful of sessions and realtime-dev for the chat stories (Mohsin, 17 Dec 2026, D58), both under one
  separate cap enforced by the budget hook (`fable_cap_usd` in `.claude/budget.json`).
  **Design work always runs on the architect's own model (Fable).** Budget is never a reason to run
  the architect on another model. If design work was done on another model (for example when Fable
  was unavailable), a Fable architect run reviews it before the PR goes to review. When the Fable
  cap is reached, the orchestrator stops and asks Mohsin; it does not switch models (Mohsin,
  9 Dec 2026).
- **Opus 5.5 for every reviewer:** security-reviewer, code-reviewer, and test-engineer's QA review
  (Mode 2). A miss in review is the costliest kind, because it reaches `main` looking approved
  (Mohsin, 17 Dec 2026, D58). The orchestrator never starts an agent on a cheaper model than this
  table gives it.
- **Sonnet 5.5 ($2 / $10) for the builders and for test-engineer's test writing (Mode 1).** Most stories are well-specified
  CRUD, UI and domain logic with tests already written. That is Sonnet's sweet spot at half Opus's
  price. Medium effort keeps tool calls lean; the orchestrator re-runs a failed story at high effort
  before escalating.
- **Haiku 5.5 ($0.10 / $0.50) for docs.** Changelog lines and status updates are mechanical.

### Settled: reviewers and the realtime agent

Security wanted Opus on every reviewer and Fable on the realtime agent; the PM view (budget) pushed
back, and the first compromise kept the code reviewer and realtime-dev on cheaper models. Mohsin
settled it on 17 Dec 2026 (D58): Opus on every reviewer, Fable on realtime-dev, test writing stays on
Sonnet. Realtime-dev's Fable spend counts against `fable_cap_usd`, and the P2 budget was set before
this change, so the orchestrator brings Mohsin the expected P2 and Fable spend before P2 starts.

## 2. Guardrails and how they are enforced

| Guardrail | Instruction | Hard enforcement |
| --- | --- | --- |
| Branch per task | Story branches `story/<ID>-<slug>`; planning on `plan/<phase>` | `guard-bash.sh` blocks commits on `main`; merge gate rejects other branch names |
| No direct pushes to main | CLAUDE.md rule 1 | Settings deny rules, `guard-bash.sh` (push to main, force push, `--no-verify`), GitHub branch protection |
| Tests and lint before merge | Test-first; `pnpm verify` | Required CI check `verify`; merge gate checks CI and the QA verdict |
| Security review on auth and personal data | CLAUDE.md rule 5; security-reviewer | `security` label, CODEOWNERS plus "require code owner review" (gate G2), merge gate checks both |
| No secrets in repo | CLAUDE.md rule 6 | `guard-files.sh` and deny rules on `.env*`, keys; gitleaks in pre-commit and CI |
| Usage budget per phase | `.claude/budget.json` | `budget-gate.sh` on every delegation: ask at 80%, block at 100%, Fable cap |
| Human approval gates | `docs/gates/README.md` | Agents cannot write `*-SIGNED.md`; orchestrator will not start a phase without it; CODEOWNERS on gates |
| Agents stay in their lane | Lane table in CLAUDE.md | Code reviewer blocks out-of-lane changes; sub-agents cannot merge (`no-merge.sh`) or edit `.claude/` |

Hooks are a backstop, not a sandbox: an agent determined to get round a regex could. GitHub branch
protection and CODEOWNERS are the controls that do not depend on the agent behaving.

## 3. Phases, gates and budgets

Budgets are API-equivalent USD from Claude Code's own telemetry (`claude_code.cost.usage`, scraped by
the local Prometheus). On a Claude subscription they track usage-limit consumption rather than a bill.
Amounts are starting points; change them in `.claude/budget.json`.

| Phase | Weeks | Stories (PRD) | Lead agents | Budget | Gate |
| --- | --- | --- | --- | --- | --- |
| P0 Foundations | 1 to 2 | Step 1 design: ADRs, auth spike (ADR 0001), schema and RLS, Zod API contract and generated OpenAPI, repo, CI, compose (architect, devops), PRV-04 audit design. G0. Step 2: TEN-01, TEN-02, IAM-01, IAM-02, IAM-05, IAM-07 | architect, devops, backend, frontend | $90 | G0 after step 1, G1-P0 at end |
| P1 Core ticketing | 2 to 5 | TKT-01 to TKT-08, WS-01 to WS-03, WS-07, EML-01 to EML-05, WEB-01, WEB-03, WEB-04, TEN-04, TEN-05, IAM-03, IAM-04, IAM-06, plus pulled forward ADM-01, ADM-03, RUL-01, RUL-02, RUL-03, RUL-06, INT-02 | backend, frontend | $200 | G1-P1 |
| P2 Real-time | 4 to 7 | CHT-01 to CHT-13, WS-04 to WS-06, WS-09, IAM-08, PRV-05 | realtime, frontend | $110 | G1-P2 |
| P3 Automation | 5 to 8 | ADM-02, ADM-04 to ADM-06, RUL-04, RUL-05, RUL-07, SLA-01 to SLA-03, TEN-03 | backend, frontend | $130 | G1-P3 |
| P4 Self-service | 7 to 9 | KB-01 to KB-08, WEB-02 | backend, frontend | $60 | G1-P4 |
| P5 AI | 8 to 10 | AI-01 to AI-06 | ai-engineer, frontend | $70 | G1-P5 |
| P6 Hardening | 9 to 11 | INT-01, INT-03, PRV-01 to PRV-03, PRV-06, PRV-04 build, RPT-01, RPT-02, k6 load test, accessibility pass, restore drill | backend, devops, security | $100 | G1-P6, then G3 MVP |
| Week 12 | 12 | Buffer, cut-order decisions, G3 | orchestrator | reserve | G3; G4 only before real customers |

P0 step 1 work has no PRD story ID, so the orchestrator writes it as stories in the same template
with IDs `ARCH-01`, `ARCH-02` (architect) and `INFRA-01`, `INFRA-02` (devops), for example
"As Mohsin, I want every pull request checked by CI, so that nothing broken reaches main". The very
first PR (INFRA-01, which adds CI) has no CI to pass yet: you review and merge it yourself.

Total $760 plus a $60 Fable cap. If phases overlap (the PRD allows it), the orchestrator still keeps
one `current_phase` and finishes it before starting the next.

## 4. One story, end to end

1. Orchestrator refines the story against the Definition of Ready (`docs/stories/TEMPLATE.md`).
2. Budget hook checks spend.
3. test-engineer branches from `main`, commits the story and failing `@ID` tests.
4. Owner agent (in its own worktree) implements until `pnpm verify` passes, opens a draft PR.
5. Orchestrator marks it ready. code-reviewer and test-engineer review; security-reviewer if needed.
   For the last story of a screen spec package, product-designer also runs a design check of the
   screenshots against the mock-ups (CLAUDE.md, "Design check for built screens").
6. Up to 3 fix rounds.
7. Mohsin approves on GitHub if the PR is `security`.
8. `scripts/merge-gate.sh` squash-merges; `Closes #<issue>` closes the story issue and the board
   moves it to Done. docs-writer updates the changelog.

## 5. Your sign-offs

You approve: the phase backlog (the milestone's issues; reply "go"), every `security` PR on GitHub (G2), each phase gate
by committing `<gate>-SIGNED.md` and merging the planning PR (G0, G1), the MVP (G3), and the cloud
move (G4). You also answer any question the orchestrator escalates and approve delegations once a
phase passes 80% of its budget.
