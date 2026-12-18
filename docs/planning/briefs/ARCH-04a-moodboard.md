# Brief for the product designer: ARCH-04a mood board (draft for Mohsin's approval, 10 Dec 2026)

Issue: to be created on approval · Branch: `design/ARCH-04a-moodboard` from `origin/main` · Model: Fable · Budget: about $18 · Runs in parallel with ARCH-04b (DESIGN.md version one)

---

Deliver a mood board that Mohsin can lay four visual directions side by side on and choose from in one sitting. He approved a calm, neutral taste on 8 December and now wants it reassessed, with the aesthetics-first guides (the Anthropic frontend-design skill, S6 in `origin/plan/P0:docs/planning/research/design-files-for-ai.md`) counted as an input, not refused. The board must make the difference between directions visible at a glance, and must make the cost of each one visible too: contrast, density, eye strain over an eight-hour shift, and how a tenant's brand colour sits on the visitor widget.

**Four directions, each on one board:**
- **A. Calm, refined.** The 8 December taste executed at its best: cool grey, white cards, one emerald accent `#047857`, 8 px corners, comfortable spacing. It is the honest baseline, not a straw man.
- **B. Distinctive.** The approach the aesthetics-first guide argues for: a strong typographic personality, a confident accent and a memorable detail, while still a work tool.
- **C. Warm and human.** A softer palette and friendlier type for small support teams talking to shoppers.
- **D. Your own fourth direction.** The one you think Mohsin has not considered. Name it and say why.

**Every board is one PNG, 1600 × 1200 px, built from one HTML file, and holds the same parts in the same places, so they compare like for like:**
1. The direction's name and its idea in one sentence.
2. The palette as swatches, each with hex, role (background, surface, text, muted text, accent, accent text, border, success, warning, danger, info) and the contrast ratio of every text-on-background pair, with any pair under WCAG 2.2 AA marked.
3. A type specimen: family, the sizes and weights for page title, section title, body, small and code. If the family is not a system font, say so: it is a new dependency Mohsin must approve.
4. Shape and depth: corner radius, border, shadow and spacing scale, shown on one card.
5. The same five components: an inbox row in three states (a waiting chat, a chat with an agent, a ticket with an SLA badge); message bubbles (visitor, agent, internal note); buttons (primary, secondary, destructive); the badge set; the composer.
6. Two crops at real scale: the shared inbox with an open chat at 1280 px, and the visitor widget at 375 px in a tenant colour other than the accent.
7. Three products the direction borrows from, each with what is borrowed and the date you looked.

**Rules:**
- Every direction passes WCAG 2.2 AA for text and states.
- Status colours stay distinguishable under the common forms of colour blindness.
- Labels are sentence case.
- No direction may need a second accent to work.
- Use the content and layout of the approved stories (WS-09, CHT-09, CHT-12) and synthetic people (`@example.com`), so the boards show the real product.

**Finish:**
- Put everything in `docs/design/moodboard/`: one folder per direction (HTML and PNG) and a `README.md`.
- The README opens with half a page for Mohsin in plain English and the four boards inline. It then gives a comparison table (direction against contrast, density, eye strain, brand-colour fit, build cost and risk) and your recommendation with a runner-up.
- Look at every PNG with the Read tool as the harshest designer in the room, fix it, and render again before you hand over.
- You write only under `docs/design/**`, and you do not touch DESIGN.md or `theme.css`.
- Commit and push after each board, so an interruption loses at most one. Your worktree is cleaned up automatically, and drafts go to `/private/tmp/claude-501/s/998267836340/scratchpad/designer/`.
- Open a draft PR titled `ARCH-04a: Mood board for the visual direction`, starting with `Closes #<issue>`, and carrying a table whose header contains `| Scenario`, mapping each board part to the story it draws on.
- Spend about $18. If you're running short, stop, push, and list what remains.

**Return:**
1. your forecast of which board Mohsin will pick and why;
2. the branch and PR;
3. the PNG paths;
4. your recommendation and runner-up;
5. any new dependency, such as a font;
6. what you left out.
