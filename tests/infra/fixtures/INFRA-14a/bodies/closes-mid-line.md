<!-- Title: INFRA-99: Example title · Branch: story/INFRA-99-example -->

This change Closes #123 for the story issue.

## Story

INFRA-99 Example title · story file: `docs/stories/INFRA-99.md` · owner agent: devops-engineer

## What changed

- A synthetic example change used only as a test fixture.

## Acceptance criteria → tests

| Scenario | Test (file › name, tagged @INFRA-99) | Result |
| --- | --- | --- |
| An example scenario | tests/infra/INFRA-99.example.test.mjs › example | pass |

## Checklist

- [x] `pnpm verify` passes locally
- [x] No test was skipped, weakened or deleted
- [x] New tables have `tenant_id`, an RLS policy and a leak test (or: no new tables)
- [x] OpenAPI and migrations updated (or: not needed)
- [x] No files changed outside my lane (or: listed and approved in the story file)
- [x] No secrets, real personal data or `.env` changes
- [x] Security rule (CLAUDE.md rule 5) applies: no

## Notes for reviewers

None.
