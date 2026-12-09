# Template: app or package README

**Copy to:** `apps/<app>/README.md` or `packages/<pkg>/README.md`, created by the first story that adds
code to that workspace. Keep it under 40 lines; link, don't repeat.

```markdown
# @helpdesk/<name>

<One sentence: what this workspace is for.>

## Imports

- May import: <from the dependency rules table>
- Imported by: <who uses it>
- Entry points (`exports`): `@helpdesk/<name>/<subpath>` - <what each is>

## Tests

- Unit: `pnpm test --filter @helpdesk/<name>`
- Integration: `pnpm test:integration --filter @helpdesk/<name>` (Testcontainers; Docker must be running)

## Owner

<agent lane> - see CLAUDE.md. Security review: <yes, rule 5 path | no>.

## Decisions

- ADR NNNN: <title> (`docs/adr/NNNN-<slug>.md`)
```
