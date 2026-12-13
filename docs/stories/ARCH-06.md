# ARCH-06: Record the step 2 decisions in the ADRs

Size: S · Phase: P0 (design, before G0) · Owner agent: architect · Lanes: architect ·
Depends on: Mohsin's answers to D1 and D4 (given 11 Dec 2026) · Security: yes (rule 5: ADRs on
auth, schema, email and personal data) · Labels: story, P0, epic:ARCH, agent:architect, security

## Story

As Mohsin, I want the step 2 architecture answers (A1 to A9) and my decisions D1 and D4 recorded in
the accepted ADRs and architecture docs, so that every step 2 story builds from one written truth
and no ADR says two contradictory things.

## Context

The architect's step 2 plan (11 Dec 2026) answered nine architecture questions (A1 to A9). Mohsin
decided D1 = (a) and D4 = (a) and accepted defaults 1 to 14 the same day
(`docs/planning/step2-decisions.md` on `plan/P0`). The draft amendment text exists
(`adr-amendments.md`, written by the architect against `origin/main` at `759ddce`). This story turns
it into the ADR PR. Docs only; no code.

## Acceptance criteria

```gherkin
Scenario: ADR 0005 records the one person table, our own tokens and our own two-factor
  Given the D1 decision (a)
  When the ARCH-06 branch is read
  Then ADR 0005 carries a dated amendment covering A1, A2, A4, A8 and A9
  And the amendment states the INFRA-10 stop rule
  And every line of ADR 0005 that the amendment supersedes is marked as superseded

Scenario: ADR 0006 records system emails through the outbox and the two kinds of job
  When the ARCH-06 branch is read
  Then ADR 0006 carries a dated amendment covering A3 and A6

Scenario: ADR 0007, 0008 and 0009 carry their rows
  When the ARCH-06 branch is read
  Then ADR 0007 records the ip_hash decision of 10 Dec 2026
  And ADR 0008 carries the auth routes amendment: section 6, the 401 and 404 rows (A5) and the hook order (A9)
  And ADR 0009 carries one follow-up row

Scenario: The unverified owner rule matches D4
  When the ARCH-06 branch is read
  Then the ADRs state that an unverified owner may sign in and use the admin area for 24 hours
  And that nothing public works until the email is verified
  And that after 24 hours only the verify screen is available
  And that customers are held at once and invited agents are never held

Scenario: The architecture docs agree with the ADRs
  When the ARCH-06 branch is read
  Then repo-structure.md, tenancy-sequence.md and data-model.md carry the changes listed for them
  And repo-structure.md has a dated "Changes since approval" table for those rows

Scenario: No stale references remain
  When every file the branch touches is searched for the stale-reference list
  Then each hit is corrected or deleted, or listed in the PR body with the reason it stays
```

## Definitions and values

| Term | Value |
| --- | --- |
| A1 to A9 | The answers in section 1 of the architect's step 2 plan |
| D1 (a) | One `"user"` row per person, role on `"user".role`, no `membership` or `auth_user`; two-factor is our own tables and code to the security review's requirements; Better Auth stays for the rest; stop rule: if INFRA-10 fails one of its three proofs, a new ADR proposes dropping Better Auth |
| D4 (a) | Owner: sign in and admin area for 24 hours; nothing public (help centre, web form, widget, inbound email) until verified; after 24 hours only the verify screen. Customers held at once (WEB-05); invited agents never held |
| Defaults needing the security reviewer | Subdomain look-alike rule; invitations to existing customers. State them as subject to that confirmation |

## Checkable rules

1. Amendments are appended under each ADR's status lines in the style of the ARCH-05 amendment in ADR 0006; nothing is rewritten in place except to mark a line superseded.
2. No ADR other than 0002 (A7 testing notes only) and 0005 to 0009, and no doc other than the three in `docs/architecture/`, changes.
3. The PRD is not edited (D2 is a separate PR).

## Work by lane

| Agent | Delivers | Scenarios | Paths |
| --- | --- | --- | --- |
| architect | The five ADR amendments, the three doc updates, the stale-reference sweep | all 6 | `docs/adr/0002*` (A7 testing notes only), `0005*`, `0006*`, `0007*`, `0008*`, `0009*`; `docs/architecture/repo-structure.md`, `tenancy-sequence.md`, `data-model.md` |

## Interfaces

No tables, endpoints, events or jobs change in code. Decisions recorded: auth tables and tokens
(A1, A2), `"user".deactivated_at` (A4), 401 for a foreign cookie and 404 for another workspace's
record (A5), tenant and system jobs (A6), contract-generated leak test (A7, ADR 0002 testing notes),
unverified-account guard (A8), one transaction per use case with auth hooks before body validation
(A9), `auth.*` internal events never sent to webhooks (A3). ADRs: 0002, 0005 to 0009.

## Security and privacy

Records decisions on authentication, sessions, two-factor, tokens and the audit `ip_hash`. Rule 5
applies: security-reviewer reviews, `security` label, Mohsin approves (G2). No personal data.

## Test approach

Docs only. Review checks each scenario by reading the branch; the stale-reference sweep is a grep
whose result goes in the PR body. `pnpm verify` must still pass (markdown lint, link check).

## Open questions

None open. The two defaults awaiting the security reviewer are recorded as such.

## Definition of Ready

- [x] Story, acceptance criteria and values are written and agreed (decisions of 11 Dec 2026).
- [x] Size S; fits one run.
- [x] Dependencies met (D1, D4 answered). The issue and PR wait for GitHub writes to resume.
- [x] Owner and lanes named; paths listed.
- [x] Security rule decided (yes).
- [x] Test approach stated.
