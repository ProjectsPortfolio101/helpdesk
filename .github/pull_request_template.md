<!-- Title: <ID>: <story title> · Branch: story/<ID>-<slug> -->

Closes #<issue>

## Story

<ID> <title> · story file: `docs/stories/<ID>.md` · owner agent: <name>

## What changed

<2-5 bullets, user-visible first>

## Acceptance criteria → tests

| Scenario | Test (file › name, tagged @<ID>) | Result |
| --- | --- | --- |
| <scenario title> | <path › test name> | pass |

## Checklist

- [ ] `pnpm verify` passes locally
- [ ] No test was skipped, weakened or deleted
- [ ] New tables have `tenant_id`, an RLS policy and a leak test (or: no new tables)
- [ ] OpenAPI and migrations updated (or: not needed)
- [ ] No files changed outside my lane (or: listed and approved in the story file)
- [ ] No secrets, real personal data or `.env` changes
- [ ] Security rule (CLAUDE.md rule 5) applies: yes / no. If yes, the `security` label is set

## Screenshots (UI stories, 1280 px and 375 px)

## Notes for reviewers
