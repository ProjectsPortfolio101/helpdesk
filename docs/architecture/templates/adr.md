# Template: ADR

**Copy to:** `docs/adr/NNNN-<slug>.md` (next free number, kebab-case slug). Under one page.
**Rules:** at least two options; one recommendation in plain words; a fitness check that fails CI if
someone breaks the decision. Michael Nygard's format, with the architect's additions.

```markdown
# ADR NNNN: <decision in a few words>

- Status: Proposed | Accepted (date) | Superseded by NNNN
- Deciders: Mohsin, architect
- Story: <ID> (#<issue>)

## Context

What forces this decision now, in three to six sentences. Link the PRD section and any ADR it builds on.

## Options

1. **<Option A>.** What it is, what it costs, what breaks if it is wrong.
2. **<Option B>.** Same.

## Decision

We choose <option>, because <the deciding reason>. One-way door, expensive, or cheap to change later: <which>.

## Consequences

- What gets easier, what gets harder, which stories or agent files change.
- Anything that blocks the G4 cloud move.

## Fitness check

The test, lint rule or CI step that fails if this decision is broken: `<path or command>`.

## Revisit when

The signal that would make us reopen this.
```
