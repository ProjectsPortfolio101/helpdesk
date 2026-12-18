# Brief for the product researcher: design consultation (approved by Mohsin, 10 Dec 2026)

Model: Sonnet (agent file) · Output: `docs/planning/research/design-files-for-ai.md` (committed by the orchestrator on `plan/P0`) · Feeds ARCH-04 stage 2 (DESIGN.md version one) after Mohsin approves the recommendations.

---

Deliver one file, `docs/planning/research/design-files-for-ai.md`. Two people must be able to use it. A product owner with no design training reads it in ten minutes and approves or refuses each recommendation. A designer turns it into DESIGN.md version one without asking you anything. It answers one question: how do the best design files written for AI tools state their rules, so that a model building screens follows them exactly, and what should our DESIGN.md adopt, adapt or refuse?

The file has five parts, in this order.

1. **Summary.** One screen: the six findings that matter most, one sentence each with a source tag, and one line on overall confidence.
2. **Source profiles.** At least four sources. Vercel's Geist design system and Vercel's Web Interface Guidelines are required. Add at least two other design guides written for AI or code-generating tools, such as a design-system team's published rules or AGENTS file, or a UI-generation tool's documented style rules. For each source give:
   - who maintains it, its page date, the date you read it, and its length in words;
   - how it is built: its sections, how a rule is phrased, how tokens are named and tied to their purpose, how it marks "must" against "should", whether it shows do and don't examples, how it covers empty, loading and error states, its accessibility rules, and how it tells the AI what not to do.
3. **Comparison table.** Rows are those techniques and columns are the sources. Each cell quotes the shortest real example (under 20 words) or says "absent".
4. **Our file against theirs.** Read `origin/main:docs/design/DESIGN.md` and `theme.css`. For each technique, say what ours does today, with its line number, and what the gap is. Include the contradictions already found on 10 December:
   - "Home first" (line 196) against a rail with no Home (line 126);
   - "Open / Later / Done" tabs (line 129) against the decided All / Chats / Tickets / Ended;
   - four regions needing 1,308 px on a 1,280 px desktop;
   - colours named without tokens;
   - a selected row at 1.05:1 contrast.

   The evidence is in `docs/design/proposals/2026-12-10-design-md-contradictions.md` on `origin/design/ARCH-03-shared-inbox`.
5. **Recommendations.** At most twelve, numbered. Mark each Adopt, Adapt or Refuse, and give the reason, the source it comes from, and a 10-to-30-word example of how the rule would read in our DESIGN.md. Mohsin approves them one by one, so each must stand alone.

**Evidence:**
- Read the maintainers' own pages first.
- Date every source.
- Mark anything seen only in a search summary.
- Write "not found" rather than guess.
- Make about 35 web calls at most, and keep the file under about 250 lines.
- The repository is public, so include no personal data and no secrets.

**Context, and only this:**
- The product is a helpdesk with live chat for teams of 2 to 25 agents.
- The approved taste is calm and neutral, light first, with 8 px corners, one emerald accent `#047857`, white cards on cool grey, and an icon rail with tooltips.
- An AI frontend agent (Next.js, Tailwind 4, shadcn/ui) will build the screens and reads DESIGN.md as a rule. The visitor widget is Preact, under 60 KB.
- Layout decisions: one shared inbox for chats and tickets, and no home page (decisions 3a, 3b and 10a in `origin/plan/P0:docs/planning/chat-redesign-decisions.md`).

**How you work:**
- You write only that one file and never commit; the orchestrator commits it.
- Save the file after each part, so an interruption loses at most one part.
- Leave the main checkout on `plan/P0`.

**Return:**
1. your forecast, in one line: the recommendation you expect Mohsin to resist;
2. the six findings;
3. the titles of the recommendations;
4. what you could not find.
