# G3: MVP sign-off

**Status: collecting rows, not ready to sign.** The orchestrator adds a row here whenever a decision,
an ADR or a review says "at G3". Mohsin signs by committing `G3-mvp-SIGNED.md` (see `README.md`).

## From the gate definition (PRD, `README.md`)

- [ ] Journeys J1 to J5 run end to end
- [ ] Load test passes (QA-04)
- [ ] Accessibility checks are clean
- [ ] A backup has been restored in a drill (SEC-09)
- [ ] Open risks listed

## From the ADRs and reviews

| Row | Source | Evidence to link |
| --- | --- | --- |
| Every operation in the API contract has a route, or is named here with the reason it has none | ADR 0008 (ARCH-08) | The check's list: empty, or each remaining operation with its reason |
| The runbook for a wrong email address at sign-up exists and has been rehearsed once with made-up data | D68 (17 Dec 2026), INFRA-33 | The runbook and the rehearsal note |
