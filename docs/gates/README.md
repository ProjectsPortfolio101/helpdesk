# Human approval gates

The orchestrator prepares a gate file. Mohsin signs it by committing a copy named `<gate>-SIGNED.md`
with his name, date and "Approved" (or "Approved with changes: ..."). Agents cannot write
`*-SIGNED.md` files (blocked by `.claude/hooks/guard-files.sh` and CODEOWNERS).

| Gate | When | Prepared file | What Mohsin checks |
| --- | --- | --- | --- |
| G0 | End of P0 design, before any P1 story | `G0-architecture.md` | ADRs, schema and RLS model, OpenAPI skeleton, CI green on an empty app, budget used |
| G1 | End of every phase | `G1-<phase>.md` | Demo script run on the Mac mini, scenarios passed vs planned, cuts, budget used, risks |
| G2 | Every PR labelled `security` | GitHub PR review | Security reviewer's findings resolved; you approve the PR on GitHub |
| G3 | MVP sign-off (week 11 to 12) | `G3-mvp.md` | Journeys J1 to J5 end to end, k6 load test (QA-04), axe clean, restore drill (SEC-09), open risks |
| G4 | Before any real customer data | `G4-cloud.md` | EU cloud chosen and running, DPA, sub-processor list, privacy notice, AI terms confirmed, KMS for keys |

A phase does not start until the previous gate is signed.
