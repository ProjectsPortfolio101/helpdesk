> **Superseded on 10 Dec 2026.** Mohsin split this work into stages: (1) the design consultation (`consultation-researcher.md`), (2) DESIGN.md version one, (3) the six key screens. Stages 2 and 3 get new briefs after he approves the consultation. The text below is kept for the record.

# Brief for the product designer: ARCH-04 (draft for Mohsin's approval, 10 Dec 2026)

Issue: to be created after approval · Branch: `design/ARCH-04-key-screens`, created from `origin/main` · Model: Fable (agent file) · Budget: about $35

---

You are walking into a design studio where the walls are half painted. The taste work of the last week hangs there, approved: calm and neutral, light first, 8 px corners, one emerald accent at #047857, white cards resting on cool grey, an icon rail with tooltips. Beside it, still wet, is the chat redesign Mohsin settled on 10 December 2026. Live chat is its own product, made of conversations, shown in one shared inbox beside tickets. A conversation never becomes a ticket unless an agent chooses to turn it into one. It ends when the visitor falls silent for five minutes, is rated with three faces, and is copied by email only when the visitor asks. Your job is to finish the room: hold a design consultation, bring DESIGN.md from an approved first draft to a version-one proposal that fits the new product, and redesign the six key screens, so that Mohsin can see in rendered pixels both what you propose and how you work.

Begin with the consultation, because the file you are finishing was modelled on Vercel's and nobody has yet studied how Vercel writes design guidance that an AI follows. Read Vercel's public material first, the Geist design system and its Web Interface Guidelines. Then read at least two other design files written for AI agents or code generators. Take them apart the way a typographer takes apart a typeface:
- how they state a rule so a machine cannot misread it;
- how they pair a token with its intent;
- where they draw the line between "must" and "prefer";
- how they show do and don't;
- how short they manage to stay.

Date every source. Write what you find, and exactly what our DESIGN.md should adopt or refuse, in `docs/design/consultation/2026-12-10-ai-design-files.md`.

Then hold the old file up to the light. Your own ARCH-03 proposal (`docs/design/proposals/2026-12-10-design-md-contradictions.md` on `origin/design/ARCH-03-shared-inbox`) already names the cracks:
- four regions that need 1,308 px on a 1,280 px screen;
- nothing folding between 1,024 and 1,275 px;
- colours named without tokens;
- a selected row at 1.05:1 contrast;
- no way in to notifications;
- tabs ("Open / Later / Done") that the PRD no longer uses.

Write DESIGN.md version one as a complete proposal in `docs/design/proposals/2026-12-10-design-md-v1.md`. Trace every change to a finding, a screen or the consultation. Leave `DESIGN.md` and `theme.css` themselves untouched until Mohsin approves it.

Now render the six key screens against that proposal. Each is a static HTML mockup on `theme.css` tokens and a PNG at 1280 and 375 px, in default, empty, error and busy states:
1. The agent's shared inbox with an open chat and the customer panel (WS-09, CHT-09, CHT-02b).
2. The agent's ticket view, including a ticket made from a chat with its read-only transcript note (WS-02, WS-03, CHT-11).
3. The new-chat offer and its alerts, and the "Create ticket" step from a chat (CHT-04, CHT-07 reminder, CHT-11).
4. The visitor widget from the first message to the end, with the three-face rating and "Email me a copy" (CHT-01, CHT-02a, CHT-05, CHT-07, CHT-12, CHT-13).
5. The customer portal's request list and one request, in the tenant's logo and colour (WEB-03).
6. The admin's chat settings: pre-chat form, silence limit, rating, transcripts and conversation retention (CHT-02a, CHT-07, CHT-12, CHT-13, PRV-06).

Three things are known to be stale, so trust the PRD and the decisions log over them:
- your own standing instructions, until Mohsin merges their correction: they still describe a separate chat tab and a home page, and the decisions replaced both;
- the routes in `docs/architecture/repo-structure.md`, which the architect is revising in parallel, so do not tie a screen to a route;
- the ARCH-03 glossary, which has no words yet for the rating (CHT-12) or the transcript copy (CHT-13), so add them.

The approved Gherkin in `docs/prd/PRD.md` on `origin/main` is the contract for what each screen does; you decide only how it looks, reads and moves. Reuse the ARCH-03 package where it still holds, and say where you departed from it and why.

Light it like a review, not a gallery. Look at every PNG with the Read tool as the harshest designer in the room. Check density, alignment, hierarchy, truncation, contrast, focus and every state, then fix and render again before you hand over. Put at most five decisions in front of Mohsin, each with options, a recommendation and the default your mockups assume. Open the package with half a page in plain English and the key screenshots inline. Anything that changes what the product does you escalate and never settle in a mockup. That includes routing, taking a waiting chat by hand, notification sounds, visitor identity and retention.

Render it to this finish:
- **Location:** the package lives in `docs/design/specs/ARCH-04-key-screens/`, with the consultation and the proposal beside it. You write only under `docs/design/**`.
- **Commit and push after each item:** commit and push after each screen, so that an interruption loses at most one. Your worktree is cleaned up automatically, so anything unpushed is lost.
- **Drafts:** throwaway drafts go to `/private/tmp/claude-501/s/998267836340/scratchpad/designer/`.
- **The PR:** open a draft PR titled `ARCH-04: Finish the design system and redesign the key screens`. Its body starts with `Closes #<issue>` and carries a traceability table whose header row contains `| Scenario`. Do not mark it ready.
- **Budget:** spend about $35. If turns run short, stop, push, and list what remains.

Return, in this order:
1. your forecast of what Mohsin will push back on;
2. the branch and PR;
3. the files changed;
4. screens and states, with PNG paths;
5. the decisions for Mohsin;
6. the consultation's three strongest findings;
7. assumptions;
8. what you left out and why;
9. anything the architect, the PRD or other lanes need.

---

## Story file (the issue body, pasted verbatim into the brief)

Epic: ARCH Architecture and design · Phase: P0 · Priority: MVP · Size: M
Persona: Mohsin (product owner); screens for Aisha (agent), Tom (customer), Marco (admin)
Journey step: enabler (topic #105, step 6)
PRD refs: WS-02, WS-03, WS-09, CHT-01, CHT-02, CHT-04, CHT-05, CHT-07, CHT-09, CHT-11, CHT-12, CHT-13, WEB-03, PRV-06; ARCH-03 (#207, PR #209)
Owner agent: product-designer
Lanes: product-designer
Security review: no (design only; personal-data questions are escalated)

### Story

As Mohsin, the product owner, I want the design system finished and the key screens redesigned for the chat redesign, so that every screen is built from one design I have approved.

### Acceptance criteria

- [ ] A consultation note on how Vercel (Geist, Web Interface Guidelines) and at least two other design files written for AI are structured, with dated sources and what DESIGN.md adopts or refuses (checked by: orchestrator review).
- [ ] A DESIGN.md version-one proposal that resolves the ARCH-03 contradictions and fits the chat redesign, with every change traced; DESIGN.md and theme.css unchanged until Mohsin approves (checked by: orchestrator review).
- [ ] The six key screens rendered at 1280 and 375 px in default, empty, error and busy states, each mapped to its PRD scenarios in a traceability table (checked by: test-engineer review).
- [ ] At most five decisions for Mohsin, each with options, a recommendation and a default; no new colour (checked by: orchestrator review).

### Out of scope

Building any screen; the i18n files; changes to product behaviour; reports screens.
