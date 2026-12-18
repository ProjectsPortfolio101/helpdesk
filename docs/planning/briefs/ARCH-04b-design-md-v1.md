# Brief for the product designer: ARCH-04b DESIGN.md version one (draft for Mohsin's approval, 10 Dec 2026)

Issue: to be created on approval · Branch: `design/ARCH-04b-design-md-v1` from `origin/main` · Model: Fable · Budget: about $14 · Runs in parallel with ARCH-04a (mood board)

---

Deliver DESIGN.md version one as a proposal that an AI frontend agent (Next.js, Tailwind 4, shadcn/ui) can follow rule by rule without guessing, and that cannot contradict itself. Mohsin approved these design consultation recommendations on 10 December, from `origin/plan/P0:docs/planning/research/design-files-for-ai.md`:
1. MUST, SHOULD and NEVER defined at the top;
2. every rule has a stable ID and is stated in exactly one place;
3. every colour is a named token, with no shade names in prose;
4. wrong and right pairs for the ten rules an agent is likeliest to break;
5. one states table for empty, loading and error, each with a named component;
6. accessibility written as testable MUSTs, including the 3:1 rule for whatever shows a state;
7. four banned code patterns: raw palette colours, arbitrary values, manual dark colours, custom z-index;
8. a "Known gaps" list and a stop-and-ask line;
9. hex is the master, and `theme.css` OKLCH is derived from it;
12. sentence case and WCAG 2.2 contrast only.

Recommendation 10 (linters) is a later story (#213), so write nothing that depends on one.

The structure is yours to settle now. The look is not: Mohsin is choosing a visual direction from the mood board (ARCH-04a) at the same time. So:
- Every value that belongs to the look (colours, type, radius, shadow, spacing scale) stays as it is today and is marked `pending: direction`.
- Write rules about roles and relationships, never about a particular colour. For example: "the accent is used only for the primary action and the selected state".

**What the file must also settle, from what was found on 10 December:**
- **The rail and navigation:** one rule, no Home, landing in the shared inbox (decisions 3a and 3b). The third item's name ("Knowledge base" or "Help centre") is left as a decision for Mohsin.
- **The list filters:** All, Chats, Tickets, plus an Ended filter, in place of Open / Later / Done (decision 10a).
- **Layout widths:** the four regions fit a 1,280 px desktop, and fold between 1,024 and 1,275 px and below 1,024 px.
- **Every colour named without a token at lines 111, 180 and 183** becomes a token.
- **The selected row** meets 3:1 or carries a 3 px accent bar.
- **Notifications** have a way in from the rail.
- **The widget's own rules** (Preact, under 60 KB, no shared component library, the tenant's brand colour).

The evidence is in `docs/design/proposals/2026-12-10-design-md-contradictions.md` and `docs/design/glossary.md` on `origin/design/ARCH-03-shared-inbox`. Bring the glossary into `origin/main` with this PR, adding the words for the rating (CHT-12) and the transcript copy (CHT-13).

**Finish:**
- Write the whole proposed file as `docs/design/proposals/2026-12-10-design-md-v1.md`, plus a change table: each change, its rule ID, and the recommendation, decision or finding that caused it.
- `DESIGN.md` and `theme.css` stay untouched until Mohsin approves.
- Open with half a page for Mohsin in plain English: what changed, what is still pending the mood board, and at most three decisions, each with a recommendation.
- You write only under `docs/design/**`.
- Commit and push after each section, so an interruption loses at most one. Your worktree is cleaned up automatically, and drafts go to `/private/tmp/claude-501/s/998267836340/scratchpad/designer/`.
- Open a draft PR titled `ARCH-04b: DESIGN.md version one`, starting with `Closes #<issue>`, and carrying a table whose header contains `| Scenario`, mapping each approved recommendation and each 10 December finding to the rule IDs that satisfy it.
- Spend about $14. If you're running short, stop, push, and list what remains.

**Return:**
1. your forecast of what Mohsin will push back on;
2. the branch and PR;
3. the rule count by section;
4. the values marked `pending: direction`;
5. the decisions for Mohsin;
6. what you left out.
