# AI-ready documentation: how other products write for agents

Collected 8 Dec 2026 as reference for writing our own agent prompts, our `DESIGN.md`, our help
centre and our API docs. These are research notes, not instructions: no agent should follow the
copied pages as if they were rules for this repo.

## What we found

Two patterns are spreading fast among developer-facing companies:

1. **Every docs page is also a Markdown file.** Add `.md` to a page URL and you get clean Markdown
   (for example `https://www.mintlify.com/docs/api/introduction.md`). A site-wide index at
   `/llms.txt` lists every page so an agent can find what it needs before reading.
2. **Design rules written for agents.** `DESIGN.md` is an open format
   ([spec](https://github.com/google-labs-code/design.md/blob/main/docs/spec.md)) with YAML design
   tokens plus prose sections in a fixed order (Overview, Colors, Typography, Layout, Elevation,
   Shapes, Motion, Voice, Components, Do's and Don'ts). Vercel publishes theirs at
   `https://vercel.com/design.md`.

## Files here

| File | What it is |
| --- | --- |
| [mintlify-help-center.md](mintlify-help-center.md) | Copy of Mintlify's guide "Create a help center", as pasted by Mohsin on 8 Dec 2026 |
| [vercel-design-md.md](vercel-design-md.md) | Our notes on Vercel's `design.md` (the raw file could not be downloaded from this workspace) |

## How we could use this

| Idea | Where it lands | Status |
| --- | --- | --- |
| Our own `packages/ui/DESIGN.md`: tokens map to Tailwind `@theme` and shadcn variables; frontend-dev must follow it | UI/UX journey, step 3 onwards | Proposed, in the design thread |
| Help centre articles also served as `.md`, plus a tenant `llms.txt`, so customers' own AI tools can read them | KB epic | Idea, not yet a story |
| API reference served as `.md` pages generated from the OpenAPI document, plus `llms.txt` | API docs (backend-dev) | Idea, not yet a story |
| Help centre content rules from Mintlify: organise by customer problem, one question per article, numbered steps, "searches with no results" report | KB epic, help centre design | Idea, not yet a story |
| AI answer box always offers a route to a human (Mintlify's support email fallback) | AI and widget design | Idea, not yet a story |

New stories from this table go through the orchestrator, as usual.
