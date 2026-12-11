Issue: #218

Epic: INFRA Infrastructure · Phase: P0 (build tooling) · Priority: MVP · Size: S
Persona: Mohsin (product owner)
Journey step: enabler
PRD refs: INFRA-05 (#190, PR #194) review follow-ups (code review 7592412320, QA 7592447841)
Owner agent: devops-engineer
Lanes: devops-engineer, test-engineer
Security review: no

## Story

As Mohsin, I want the loose ends from the INFRA-05 review tied up, so that the spend dashboard and the board script behave as documented.

## Acceptance criteria

- [ ] `.env.example` documents `HOST_UID` and `HOST_GID` (used by the compose file since PR #194), with placeholders only (checked by: review).
- [ ] `infra/grafana/dashboards/.gitignore` ignores the generator's temporary files `build-spend.json.tmp-*` (checked by: test).
- [ ] A test proves the generator writes the dashboard atomically: a reader never sees a half-written file (checked by: runtime test).
- [ ] `docs/stories/INFRA-05.md` matches issue #190, including the Fable-panel exception Mohsin accepted on 10 Dec 2026 (checked by: review).
- [ ] `scripts/board.sh` uses the "Helpdesk build" board (project 2) by default instead of the closed project 1 (checked by: test).

## Out of scope

New dashboard panels; alerts (INFRA-07).

**Test mapping:** `tests/infra/INFRA-05b.static.test.mjs` (run by `test:infra-static`): `.env.example` HOST_UID/HOST_GID, `.gitignore` temp-file rule (`git check-ignore`), atomic write (the real generator rewrites a stale file 5 times while the test polls it; no temp file left), `scripts/board.sh` default `BOARD_NUMBER` (script text only, no GitHub call). Criterion 4 (story file sync) is checked by review.
