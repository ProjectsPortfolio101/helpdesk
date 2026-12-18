# How do the best design files written for AI tools state their rules, and what should our DESIGN.md adopt, adapt or refuse?

Brief: 10 Dec 2026 · Sources dated Jan to Dec 2026 · Read 10 Dec 2026 · Web calls: 28 of about 35 · Our file read from `origin/main` (DESIGN.md v0.1, 209 lines, 1,861 words; theme.css, 85 lines)
Key: [F] fact read in the source · [I] my inference · [O] opinion, attributed · [?] not found. Confidence: High · Medium · Low
Source tags: S1 Vercel Web Interface Guidelines · S2 Geist · S3 Vercel `design.md` · S4 shadcn/ui skill · S5 Google DESIGN.md spec · S6 Anthropic frontend-design skill · S7 Vercel blog posts · S8 `@shadcn/lint` · S9 Google DESIGN.md README

## 1. Summary

1. The strongest files write each rule as one short, checkable command with a strength word (MUST, SHOULD, NEVER), not an adjective; Vercel uses the words but never defines them. [F] S1, S7
2. Colour tokens are named by job and the job is written beside the name (Geist: steps 900 and 1000 are text; shadcn: `bg-primary`, never `bg-blue-500`). Our status colours are still named by shade ("red 50", "slate 400"). [F] S2, S4
3. The code-facing guide pairs each rule with a wrong and a right snippet (1 of 6 sources); 5 of 6 have some do/don't lines; ours has six "Do's and Don'ts" bullets and no pair. [F] S4, S2
4. Empty, loading and error states each get a named rule or component; ours covers empty and error and has no loading rule. [F] S1, S2, S4
5. shadcn's own skill reads a DESIGN.md directly and expects a "Known Gaps" section, hex values kept as written, and a report of every deviation; our file has none of the three. [F] S4 (the section list comes from the reader's summary of one file; see section 4)
6. Prose is not enforcement: two linters exist (6 shadcn rules; Google's contrast and broken-reference checks), and neither reads layout prose, so the 10 Dec contradictions need a review step. [F] S8, S9; [I] on the layout point

Overall confidence: Medium. All six sources were read at the maintainer's own page, but through a summarising reader, so word counts are its estimates. No source publishes a test showing that its rule style makes a model comply better. [?]

## 2. Source profiles

Six sources, all maintainers' own pages. Chosen because they are the files an agent loads (AGENTS.md, a skill, a spec), not articles about them. Dates are the last-commit date from GitHub's API where the page shows none. All are current (within 12 months).

**S1. Vercel Web Interface Guidelines** (Vercel Labs, MIT). `github.com/vercel-labs/web-interface-guidelines`, `AGENTS.md`. Last commit 5 Oct 2026 ("Add desktop overscroll guideline"); announced 12 Jan 2026; the web page `vercel.com/design/guidelines` has no date. Read 10 Dec. About 1,100 words. [F]
- Built as: nine headed lists (Interactions, Animation, Layout, Content & Accessibility, Content Handling, Performance, Dark Mode & Theming, Hydration, Design); one rule per line.
- Rule phrase: `MUST:` / `SHOULD:` / `NEVER:` then the command. Its one sentence on the words is "Use MUST/SHOULD/NEVER to guide decisions"; it defines none of the three and cites no standard.
- Tokens: none; rules name CSS properties and HTML, not design tokens. Do/don't pairs: none. Empty/loading/error: one line each, no component named. Accessibility: focus, hit targets (24 px, 44 px mobile), contrast (prefers APCA over WCAG 2). Not-to-do: the NEVER lines.
- Meant for agents: the README says to add AGENTS.md "so agents apply these guidelines during generation". Its own web page calls it "a living, non-exhaustive list". The page version uses "Prefer" and "Avoid", not capitals, so the two copies differ in tone.

**S2. Geist design system** (Vercel). `vercel.com/geist/*` (read: introduction, colors, button, empty-state; append `.md` for the plain-text version). No page dates. Read 10 Dec. Length per page not counted. [F]
- Built as: Foundations (colours, typography, materials, grid), Assets, Components; each component page ends in "Best Practices".
- Tokens: `--ds-{scale}-{step}`; each non-background scale has 10 steps with fixed jobs: 100 to 300 backgrounds, 400 to 600 borders, 700 to 800 high-contrast fills, 900 to 1000 text and icons.
- Rule phrase: imperative, no strength words ("Pass `loading` instead of swapping in a spinner"). Do/don't: yes on Empty State, as a list of Do and Don't lines, and as "Don't" lines on Colors. States: loading and disabled have their own sections with code; empty state has four named variants plus no-results, cleared, permission and error. Accessibility: scattered ("Don't set `aria-label` on a button that already has visible text"). Contrast ratios: not given.
- Caution: the introduction lists a "Markdown for agents" section but no rules file for product screens; the agent-facing file is S3.

**S3. Vercel `design.md`** (Vercel), `vercel.com/design.md`, a "vercel-brand-guidelines" skill, version 2.3.0, no date. Read 10 Dec. About 9,000 words (reader's estimate). [F]
- Built as: eleven headed sections, including "Work in four passes", "Reject generated-design reflexes", "Foundation values", "Use the published CSS API", "Accessibility and responsive behavior".
- Scope: for Vercel-authored reports and slides. It says not to use it "for Vercel product interfaces, which use Geist components". So Vercel keeps brand rules and product-UI rules in separate files. [F]
- Rule phrase: "Never", "Do not", "Prefer", "normally"; no capitals. Tokens: `--vbg-border-subtle`, `--vbg-chart-1` to `-6`, named by role. Empty/loading/error: absent for UI (it covers layout gaps only). Accessibility: three lines (WCAG AA, source order, no colour alone). Not-to-do: a whole section of "reflexes" to reject, e.g. "Do not wrap every section, metric, or comparison in a card."

**S4. shadcn/ui skill** (shadcn-ui/ui). `skills/shadcn/SKILL.md` (last commit 3 Dec 2026), `rules/styling.md`, `design-system.md`. No page dates; the skills docs page is undated. Read 10 Dec. About 3,000 + 850 + 2,750 words (estimates). [F]
- Built as: Principles, "Critical Rules" ("always enforced"), Key Patterns, Workflow, "Design Systems from DESIGN.md". Rules sit in separate files (styling, forms, composition, icons).
- Rule phrase: terse imperatives ("Use semantic colors."); one tier only, with "Never" and bold capitals for the few hard stops. Do/don't: Incorrect/Correct code pairs in every rule. Tokens tied to purpose: "Status colors: Badge variants or semantic tokens, not raw colors."
- States: "Empty states use `Empty`", "Use `Skeleton` for loading placeholders"; errors via `Alert` and `aria-invalid`. Accessibility: required dialog titles, `AvatarFallback`, `sr-only`.
- DESIGN.md handling (`design-system.md`): read frontmatter, Do's and Don'ts, "Iteration Guide" and "Known Gaps" first; map roles to shadcn variables; keep hex, "Don't convert them to OKLCH"; turn each Don't into a check; "Report every deliberate deviation".

**S5. Google DESIGN.md format spec** (Google Labs, Apache-2.0). `google-labs-code/design.md`, `docs/spec.md`; last commit 18 Nov 2026; status `alpha` ("Expect changes"). Read 10 Dec. About 5,000 words (estimate). [F]
- Built as: YAML front matter for tokens, then ten prose sections in a fixed order (Overview, Colors, Typography, Layout, Elevation & Depth, Shapes, Motion & Micro-interaction, Voice & Content Strategy, Components, Do's and Don'ts). Our file already follows this order.
- Tokens: typed groups, kebab-case, references as `{colors.primary-60}`. Strength: "must" for requirements ("At least the `primary` color palette must be defined"), "may" and "recommended" for the rest. Do/don't: four examples. States: component variants are separate entries ("button-primary-hover"); the example shows hover only. Empty/loading: absent; error: one line in Voice. Accessibility: AA 4.5:1 and reduced motion in prose; the linter's `contrast-ratio` rule checks component background and text pairs (S9).

**S6. Anthropic frontend-design skill** (Anthropic, `anthropics/skills`). Last commit 3 Sep 2026 ("avoid generic design defaults"). No page date. Read 10 Dec. About 1,300 words (estimate). [F]
- Built as: subject-matter grounding, design principles, a plan-review-build-critique process, "Restraint and self-critique", writing notes. One tier of strength; "all guidance carries the same weight" (reader's judgement). No tokens, no CSS variables. Empty and error states in prose; loading absent; accessibility a short "quality floor".
- Counter-example: it steers toward distinctive, bold design ("Spend your boldness in one place"). Third-party mirrors seen only in a search summary describe an older version that names Inter as overused; the official file as read does not. I did not use the mirrors.

Also read, not profiled: Vercel's June 2026 post on its internal product-design skill (rules carry IDs and cite a source; "Buttons should be clear" is called unusable, "Destructive actions use Verb + Noun" usable; the skill files are not public) [F] S7; and Vercel's January 2026 eval post, a vendor's own test on Next.js API lookup, where an always-loaded AGENTS.md index scored 100% and skills scored 53% (the skill went unused in 56% of cases) [F] S7. It is not about design rules.

## 3. Comparison table

Cells are verbatim and under 20 words, or say "absent". "Heading list" means the real section headings, shortened. Quotes were returned by the reader tool, not copied by me.

| Technique | S1 Web Interface | S2 Geist | S3 Vercel design.md | S4 shadcn skill | S5 Google spec | S6 Anthropic skill |
| --- | --- | --- | --- | --- | --- | --- |
| Sections | Heading list: Interactions, Animation, Layout, Content, Performance, Design | Heading list: Foundations, Assets, Components, Markdown for agents | Heading list: Reject generated-design reflexes, Foundation values, Accessibility | Heading list: Principles, Critical Rules, Key Patterns, Design Systems from DESIGN.md | Heading list: Overview, Colors, Typography, Layout, Elevation, Shapes, Motion, Voice, Components, Do's and Don'ts | Heading list: Design principles, Restraint and self-critique |
| How a rule is phrased | "NEVER: Block paste in `<input>`/`<textarea>`" | "Pass `loading` instead of swapping in a spinner" | "Default to stillness." | "`className` for layout, not styling." | "Do use the primary color only for the single most important action per screen." | "Spend your boldness in one place." |
| Tokens tied to purpose | absent | "`900` — Secondary text and icons" | "Data: `--vbg-chart-1` through `--vbg-chart-6`." | "`bg-primary`, `text-muted-foreground` — never raw values like `bg-blue-500`." | `{colors.primary-60}` | absent (asks for 4 to 6 named hex values; reader's paraphrase) |
| Must against should | "SHOULD: Prefer CSS > Web Animations API > JS libraries" (words undefined) | absent | absent ("Never", "Do not", "Prefer") | "These rules are **always enforced**." (one tier) | "At least the `primary` color palette must be defined." | absent |
| Do and don't examples | absent | "Never `Get Started`, `Continue`, or `OK`." | "Do not wrap every section, metric, or comparison in a card." | `<span className="text-green-500">` against `<Badge>Active</Badge>` | "Don't mix rounded and sharp corners in the same view." | "Save changes" for a button; "Submit" is the don't (reader's paraphrase) |
| Empty, loading, error | "MUST: Design empty/sparse/dense/error states" | "Don’t put critical persistent warnings here." (empty state) | absent | "Empty states use `Empty`." · "Use `Skeleton` for loading placeholders." | "Error messages state what failed and suggest a specific next action." | loading absent; empty and error in prose, no line read verbatim |
| Accessibility | "MUST: Visible, unobscured focus rings" | "Don’t set `aria-label` on a button that already has visible text" | "Meet WCAG AA and never rely on color alone." | "`DialogTitle`, `SheetTitle`, `DrawerTitle` required for accessibility." | "Do maintain WCAG AA contrast ratios (4.5:1 for normal text)." | absent as rules; a short "quality floor" (paraphrase) |
| What not to do | "NEVER: `transition: all`—list properties explicitly" | "Don't use gray-alpha for text" (paraphrase; no verbatim line read) | "Never use an off-scale value to make something fit." | "Never add `z-50` or `z-[999]`." | absent beyond the Do's and Don'ts section | "Avoid these default typographic treatments; they are the commonest tells of a generated page:" |

Count, 6 sources: strength words in 2 (S1, S5); do/don't lines in 5 (all but S1); paired wrong/right code snippets in 1 (S4); a named component for each state in 1 (S4); tokens named by job in 4 (S2, S3, S4, S5). Finding 3 in the summary rests on S4 alone for code pairs.

## 4. Our file against theirs

Read from `origin/main:docs/design/DESIGN.md` (v0.1, updated 8 Dec 2026) and `theme.css`. Line numbers are DESIGN.md unless marked. The 10 Dec proposal is on the unmerged branch `origin/design/ARCH-03-shared-inbox` and awaits Mohsin (D1, D2); I treat its facts as internal evidence, not as decided.

| Technique | What ours does today | Gap |
| --- | --- | --- |
| Sections | Ten sections in the S5 order (lines 85 to 209), front matter lines 1 to 74. But layout is described twice: "Layout" (121 to 139) and "Layouts" under Components (194 to 200). | Two homes for one fact. Every contradiction below except contrast and tokens sits across that split. No "Known gaps" section (S4 reads one). |
| Rule phrasing | Mixed. Checkable: "Default height 40 px (shadcn's is 36)" (172). Not checkable: "Calm, neutral and light" (87), "One obvious primary action" (93). No rule has an ID. | A reviewer cannot cite a rule, and an agent cannot tell a measurement from a mood. |
| Tokens tied to purpose | Front matter names by job (`muted-foreground`, `danger-soft`, lines 7 to 27); theme.css comments give the use (line 26: "selected row, active nav"). | Colours named in prose with no token: `#334155` (111), "red 50", "blue 50", "amber 50" (183), "slate 400" (180). `primary-dark` (14) has no use and no CSS variable. Component entries use `bg`/`fg` (70); S9's contrast rule is described with `backgroundColor`/`textColor` [I: ours may not be checked; I did not run the linter]. |
| Must against should | None. "Never" (106, 184), "always" (97, 189), "Do/Don't" (202 to 209), "Use only these values" (78). | No legend. Every line has the same weight, as in S6, where the reader had to judge how binding each line is. |
| Do and don't examples | Six bullets, prose only (204 to 209). | No wrong/right pair anywhere. Nothing shows what a banned Tailwind class looks like. |
| Empty, loading, error | Empty: line 190. Error: alert bar (183), field errors (185). Loading: not found (searched "loading", "skeleton", "spinner"). | No loading rule, no skeleton rule, no error rule for a failed list. |
| Accessibility | Word with every colour (97, 206); 1.4.11 for field borders (107); AA text (114); 2 px focus ring (179); 44 px touch targets (205); reduced motion (158). | No keyboard order rule, no rule on state indicators, and the selected row breaks line 107's own reasoning (next table). |
| What not to do | Do's and Don'ts (202 to 209); principle 2 (94). | No ban on arbitrary values, raw palette classes, manual `dark:`, or custom z-index (S4). No instruction for a screen the file does not cover (CLAUDE.md has one; DESIGN.md does not). Hex master and OKLCH copy: theme.css (13 to 41) is OKLCH; S4 says keep hex and do not convert. |

The five contradictions from 10 December, and the technique that would have caught each:

| Found on 10 Dec | Where | Technique that prevents it |
| --- | --- | --- |
| "Home first" against a rail with no Home | 196 against 125 to 127 (and decision 3b: no home dashboard) | One home per fact; rule IDs, so "nav-rail-order" exists once |
| "Open / Later / Done" tabs against All / Chats / Tickets / Ended | 128 to 129 against decision 3a and PRD WS-09 | Same; plus a "Known gaps / not decided" list |
| Four regions need 1,308 px on a 1,280 px desktop | 123 to 124 (72 + 380 + 460 + 300 + gutters); fold at 1,024 (138) leaves 1,024 to 1,275 px unfolded | A stated width budget as a MUST with the sum shown; not catchable by either linter [I] |
| Colours named without tokens | 111, 180, 183 | Tokens named by job; `no-raw-colors` in code (S8) |
| Selected row at 1.05:1 contrast | 109; accent on white, from the proposal's script (I did not recompute) | Accessibility rule on state indicators; axe in tests |

Ours is 1,861 words, between S1 (about 1,100) and S3 (about 9,000, a brand file), so length is not the problem; duplication is. [I]

## 5. Recommendations

Twelve, each standing alone. The example is a draft of how the rule would read in DESIGN.md; the designer owns the final words. Count: 2 Adopt, 8 Adapt, 2 Refuse. Where a recommendation rests on our own 10 Dec evidence and not on a source, it says so.

**1. Define MUST, SHOULD and NEVER. Adapt.** Why: S1 uses the three words and never says what they mean; S5 uses "must" for hard requirements only; ours has no strength scale, so every line weighs the same. Source: S1, S5. Example: `MUST: a screen that breaks it fails review. SHOULD: break it only with a written reason in the PR. NEVER: no exceptions.`

**2. Give every rule an ID and state it once. Adapt.** Why: the rail and the list tabs are each described in two places, which is how 10 Dec's contradictions arose [I, internal proposal]. Vercel's own skill gives rules stable IDs and calls checkable rules usable (S7). Source: S7, S1 (one rule per line). Example (wording pending decision D1 on "Knowledge base"): `nav-rail-order MUST: Inbox, Customers, Knowledge base, Reports, Settings. Notifications and avatar sit at the bottom. There is no Home.`

**3. Name every colour once as a token; ban shade names in prose. Adopt.** Why: S2 and S4 both tie a colour name to its job; ours still says "red 50", "blue 50", "slate 400" and `#334155` (lines 111, 180, 183), which the agent cannot map. The 10 Dec proposal already lists the replacements. Source: S2, S4. Example: `NEVER: write a hex value or palette name in a rule. Info alert bar: muted with a border. Neutral badge: secondary-foreground on secondary.`

**4. Add a wrong and right pair to the ten rules an agent is likeliest to break. Adapt.** Why: S4 shows every rule as an Incorrect/Correct pair; ours has six bullets and no pair. Adapt: ours should use our token names, not shadcn's. Source: S4 (`rules/styling.md`). Example: `Wrong: <span className="text-green-500">Open</span>. Right: <Badge>Open</Badge> using the Open colours from the Colors section.`

**5. Add one states table: empty, loading, error, each with a named component. Adopt.** Why: S4 names a component per state; S1 and S2 give one rule each; ours has no loading rule. Choosing skeletons over spinners is my suggestion [I], so the designer decides. Source: S1, S2, S4. Example: `List loading: Skeleton rows, no spinner. Button loading: keep the label, add a spinner. Empty: Empty, one line why, one line what appears. Error: alert bar.`

**6. Write accessibility as testable MUSTs, including state indicators and keyboard. Adapt.** Why: S1 and S5 state focus, hit-target and contrast rules as checkable lines; ours has none for the thing that shows a selected state, which is how a 1.05:1 row (line 109) passed. Source: S1, S5. Example: `MUST: whatever shows a state (selected row, active tab) has 3:1 against its neighbour or carries a 3 px primary bar. axe and a contrast test check it.`

**7. Ban four code patterns by name. Adapt.** Why: S4's styling file bans raw palette colours, arbitrary values, manual `dark:` colours and custom z-index. I take those four only; its `space-y` and `size-*` rules are code style, not design. Source: S4. Example: `NEVER: bg-blue-500, rounded-[10px], z-[999], manual dark: colours. Use tokens, rounded-lg, the overlay's own layering.`

**8. Add "Known gaps" and a stop-and-ask line. Adapt.** Why: S4 tells the agent to read "Known Gaps" first and to report every deviation; CLAUDE.md already says to ask, but DESIGN.md itself is silent, and ours has no hover, pressed or dark colours. S5 does not list that section, so it is an S4 expectation, not part of the Google format. Source: S4. Example: `Known gaps: dark mode, hover and pressed colours, skeleton shape. If a screen needs one of these, stop and ask. List every deviation from this file in the PR.`

**9. Make hex the master and say theme.css is derived. Adapt.** Why: S4 says keep hex and do not convert to OKLCH; our theme.css is OKLCH with hex in comments (lines 13 to 41), and the contrast ratios were computed from hex. Adapt: keep OKLCH in the CSS, because Tailwind 4 and shadcn expect it, but say which copy wins. Source: S4. Example: `Hex in the front matter is the master. theme.css OKLCH values are derived from it. Never edit one without the other; the contrast check reads the hex.`

**10. Check DESIGN.md and the code with two linters, warnings first. Adapt.** Why: S9 lints references, missing primary and contrast pairs; S8 bans raw colours and arbitrary values in code. Both are new dependencies, so an ADR is needed (CLAUDE.md), and S5 is alpha. Neither lint reads layout prose. I have not run either on our files. Source: S8, S9. Example: `CI MUST run @google/design.md lint on DESIGN.md and shadcn/no-raw-colors on code. A failure on the second blocks the PR; the first only warns.`

**11. Do not adopt an aesthetics-first skill as an instruction. Refuse.** Why: S6 pushes "distinctive" and "boldness"; S3 says "Design in monochrome" for Vercel's own brand. Both pull against the taste Mohsin approved on 8 Dec (calm, neutral, one accent). S3 itself says not to use it for product screens. Example of our counter-rule: `Overview: calm and neutral. NEVER add an effect, gradient or new accent to be distinctive. The approved look is the brief; do not redesign it.`

**12. Do not copy Vercel's Title Case labels or APCA contrast. Refuse.** Why: S2 sets button labels in Title Case "Verb + Noun" and S1 prefers APCA to WCAG 2; ours is sentence case (lines 118, 162) and tested against WCAG with axe (CLAUDE.md). Mixing the two would give the agent two answers. Source: S1, S2. Example: `Labels: sentence case, "Send and close". Contrast: WCAG 2.2 AA ratios only; do not use APCA values from other design guides.`

## Not found, and method

- Not found [?]: any published test showing that MUST/SHOULD wording, rule IDs or wrong/right pairs make a model comply better (searched S7 and a search for "AI agent ignores design system"; the only eval found, S7, tests documentation lookup, not design). The "agents drift without a linter" claim came from search summaries of blogs I did not read in full: Low confidence.
- Not found: Vercel's internal product-design skill and its `STYLE_GUIDE.md` (S7 says they are not public); page dates for Geist and `vercel.com/design.md` (v2.3.0 only); Geist pages on loading and error states beyond Button and Empty State; the exact typography property names in S5 (I did not read that part).
- Conflict: S4 tells the agent to read "Iteration Guide" and "Known Gaps"; S5's section list has neither. I take S4's list from the reader's summary of one file and did not open a second copy. A human could confirm by reading `skills/shadcn/design-system.md` on GitHub.
- Human follow-up: the designer runs `npx @google/design.md lint` on our file once, and counts what it flags. That settles whether `bg`/`fg` (line 70) are ignored.
- Method: 28 web calls (5 searches, 23 fetches, including 4 GitHub API date lookups). The fetch tool summarises pages, so every quote and word count is the reader's output, not mine; none of the fetched pages contained text addressed to AI agents beyond their own install instructions, and I ran none of it. No project text was sent to any site. The 10 Dec contradiction facts come from the proposal on the unmerged branch; I did not recompute its contrast ratios.

