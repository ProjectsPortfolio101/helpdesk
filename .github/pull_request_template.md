<!-- Title: <ID>: <story title> · Branch: story/<ID>-<slug> -->

Closes #<issue>

## For Mohsin

<Three to five plain sentences: what this PR changes for Mohsin, what he is approving (for a
`security` PR, gate G2), and anything that happens after merge.>

Final head: `<40-character commit SHA>` · reviews that name it: code review, QA<, security>.
Rounds: <one line per fix round: what changed and why, or "none">.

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

## Deferred, and where it is tracked

| Item | Postponed by | Tracked in |
| --- | --- | --- |
| <what was left for later> | <review, ADR, Mohsin> | #<issue> |

<Or: "Nothing deferred.">

