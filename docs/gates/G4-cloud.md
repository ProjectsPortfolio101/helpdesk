# G4: move to an EU cloud before any real customer data

**Status: collecting rows, not ready to sign.** The orchestrator adds a row here whenever a decision,
an ADR or a review says "before G4" or "at G4". Each row stays open until its evidence is linked.
Mohsin signs by committing `G4-cloud-SIGNED.md` (see `README.md`).

## From the gate definition (PRD, `README.md`)

- [ ] EU cloud provider chosen and the product running on it
- [ ] Data processing agreement, sub-processor list and privacy notice in place (PRIV-02)
- [ ] Transfer basis documented for any sub-processor outside the EU (PRIV-04)
- [ ] The AI provider's data-use and retention terms confirmed
- [ ] Encryption keys held in a managed key service (SEC-03)
- [ ] Prices set

## From the ADRs and reviews

| Row | Source | Evidence to link |
| --- | --- | --- |
| The cloud file store refuses a second write to the same upload link, or the written fallback is built first | ADR 0004 rule 9 (ARCH-08) | Output of INFRA-02c's check, run against the cloud store |
| The cloud edge sets the client address itself, and the api trusts only that edge | ADR 0008 E9 (ARCH-08) | The chosen provider's settings and the E9 checks, run in the cloud |
| Requests for made-up workspace addresses are limited at the edge, in front of the api | ADR 0008 E3 (ARCH-08) | The edge rule and a load test |
| The file store's credentials are separate for setup and for the running product | ADR 0004 rule 1 (ARCH-08) | The two roles and what each may do |
| The cookie-signing key and the other secrets come from a secrets manager | ADR 0005, ADR 0008 E8 | The configuration, without values |
| Deleting a workspace deletes all its files, with a last pass after its final upload link has expired | ADR 0006 J5 (ARCH-08) | The merged story and its test |
| A workspace address that was given up cannot be taken by another workspace while an old cached answer may still name the first one | ADR 0008 E3 (ARCH-08) | The rule in the story that first lets an address change or be freed, and its test |
| Traces and error reports carry no customer data | ADR 0008 N3 (ARCH-08) | The merged story and its test |

## Decisions to look at again

| Decision | Why it comes back |
| --- | --- |
| None recorded yet | |
