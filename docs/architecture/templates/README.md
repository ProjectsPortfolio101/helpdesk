# Module templates

Part of the repo structure blueprint (`docs/architecture/repo-structure.md`). Status: **proposed**,
awaiting Mohsin's approval. Nothing here is wired into the build.

Each file shows one kind of module: where it goes, what it is called, how it imports, and the
annotation rule from the agent files (file header, TSDoc on exports, comments that say why).
Copy the code block into the path named at the top, then replace every `<placeholder>`.

Templates are Markdown on purpose: `.ts` files here would be picked up by Oxlint, ESLint and
Prettier before the packages they import exist.

| Template | Copy to | Lane |
| --- | --- | --- |
| [component.md](component.md) | `apps/web/src/features/<feature>/components/<name>.tsx` | frontend-dev |
| [api-route.md](api-route.md) | `apps/api/src/routes/<area>/<area>.routes.ts` and `<area>.handlers.ts` | backend-dev |
| [use-case.md](use-case.md) | `packages/services/src/<aggregate>/<verb>-<noun>.ts` | backend-dev |
| [repository.md](repository.md) | `packages/services/src/<aggregate>/<aggregate>.repository.ts` | backend-dev |
| [job.md](job.md) | `apps/worker/src/queues/<queue>.queue.ts` and `apps/worker/src/jobs/<area>/<name>.job.ts` | backend-dev |
| [vitest-test.md](vitest-test.md) | `<file>.test.ts` and `<area>.integration.test.ts`, next to the code | test-engineer |
| [playwright-spec.md](playwright-spec.md) | `e2e/specs/<epic>/<ID>-<slug>.spec.ts` | test-engineer |
| [page-object.md](page-object.md) | `e2e/pages/<surface>/<name>.page.ts` | test-engineer |
| [fixture.md](fixture.md) | `e2e/fixtures/test.ts` and `e2e/fixtures/<name>.fixture.ts` | test-engineer |
| [migration.md](migration.md) | `packages/db/migrations/NNNN_<slug>.sql` and `.down.sql`; required for every migration from `0015` (the guard line, the forced-RLS block for any statement that reads existing tenant rows, and the review checklist to paste into the PR; ADR 0002) | backend-dev |
| [adr.md](adr.md) | `docs/adr/NNNN-<slug>.md` | architect |
| [lint-boundaries.md](lint-boundaries.md) | `packages/eslint-config/boundaries.json` and the ESLint layer | devops-engineer |
| [package-readme.md](package-readme.md) | `apps/<app>/README.md`, `packages/<pkg>/README.md` | docs-writer |

Library details that ARCH stories still decide (the Fastify Zod type provider, the generated
client's shape, Better Auth's session helper) are marked `// decided in ARCH-…` in the code.
