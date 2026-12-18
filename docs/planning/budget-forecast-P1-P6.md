# Budget forecast for P1 to P6 (orchestrator, 14 Dec 2026)

Dollars are API-equivalent USD from Claude Code telemetry, the same unit as `.claude/budget.json`.

## Why now

The P1 to P6 budgets in `.claude/budget.json` total $670 (P1 $200, P2 $110, P3 $130, P4 $60, P5 $70,
P6 $100). They were set on 8 Dec 2026, before any story had been built, and assume about $5 to $8 a
story. P0 now gives real figures.

## What P0 shows (14 Dec 2026, 13:20 UTC)

- P0 spend: $822 of $1,450 (57%). Fable $277 of $800 (35%).
- By agent: orchestrator $294 (36%), architect $219, devops-engineer $79, product-designer $71,
  security-reviewer $56, test-engineer $38, backend-dev $22, code-reviewer $22, others under $5.
- Ten P0 stories merged. Most P0 money went on one-off work (ADRs, design system, merge gate, queue
  runner, sandbox), not on story builds, so P0's $82 per merged story is not the rate to use.
- The build rate, from step 1 actuals and the step 2 plan (`.plan`, 13 Dec): a dev story including its
  tests, code review and QA costs S $8 to $12, M $12 to $20, L $22 to $36; a `security` story adds
  $3 to $6; the orchestrator adds 35% on top (it is 52% today).

## Forecast per phase

Story counts and sizes from the PRD on `origin/main` (14 Dec). Assumptions: midpoints of the rates
above; splits add 15% (step 2 turned 7 PRD stories into 12 issues, at about the same total size);
`security` share by epic; orchestrator 35%; product-designer (Fable) for new screen packages;
realtime-dev runs on Opus, so chat stories cost about twice a Sonnet story.

| Phase | Stories (S / M / L) | Builds + reviews | Design and architect | Orchestrator 35% | Forecast | Today's budget |
| --- | --- | --- | --- | --- | --- | --- |
| P1 Core ticketing | 35 (11 / 20 / 4) | $735 | $150 | $310 | **about $1,200** (range $900 to $1,500) | $200 |
| P2 Real-time | 11 + about 8 chat stories in redesign | $540 | $100 | $225 | **about $870** | $110 |
| P3 Automation | 11 (5 / 4 / 2) | $225 | $50 | $95 | **about $370** | $130 |
| P4 Self-service | 9 (3 / 5 / 1) | $175 | $50 | $80 | **about $305** | $60 |
| P5 AI | 6 (2 / 2 / 2) | $160 | $25 | $65 | **about $250** | $70 |
| P6 Hardening | 8 (1 / 4 / 3) | $225 | $0 | $80 | **about $305** | $100 |
| **Total** | 80 + chat | | | | **about $3,300** | **$670** |

Not included: the rest of P0 (step 2 alone was forecast at $690 against $628 left today), and the
chat redesign stories not yet written.

## Options

1. **Set P1 only, at $1,200, and re-forecast P2 to P6 at the G1-P1 gate** from P1's measured cost per
   story. Pro: P1 gives 35 real build stories, enough data to trust; no large number set on thin
   evidence. Con: the full MVP figure stays an estimate for another phase.
2. **Re-base every phase now to the table** (about $3,300 in total). Pro: one decision, the whole cost
   visible today. Con: P2 to P6 rest on rates measured over seven step 1 stories.
3. **Keep $670 and cut scope** along the PRD cut order. Pro: no new spend. Con: at the rates above it
   buys about 15 to 20 of the 80 remaining stories; the MVP would not exist.

Levers that lower every figure whichever option is chosen: bring the orchestrator's share from 35%
to 15% (saves about $500 over P1 to P6); run the chat stories on Sonnet unless a story fails twice
(saves about $150 in P2); one review round as the norm.

**Recommendation:** option 1, P1 at $1,200, with the 80% warning at $960 and a cost-per-story check
after the first ten P1 stories.

## Decision (Mohsin, 14 Dec 2026)

Option 1: P1 is set at $1,200 when P1 starts (Mohsin edits `.claude/budget.json`; 80% warning at $960);
P2 to P6 are re-forecast at the G1-P1 gate from P1's measured cost per story. The orchestrator also
targets a 15% share of spend.
