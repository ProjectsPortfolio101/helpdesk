# Design decisions log

Every design decision is written here once, so no question is asked twice.
Owner: product-designer. "Mohsin" rows are his recorded decisions; "Designer" rows are choices the
designer is allowed to make (layout, hierarchy, copy, focus, announcements, responsive behaviour).
A row marked **open** is waiting for Mohsin; the default is what the designs assume until he answers.

This file copies decisions so that a designer or a developer finds them in one place. It is never
the master of a decision of Mohsin's: the master is the source named in the last column, and if the
two differ the source is right.

## Mohsin's decisions

Numbered rows (14 to 27) keep the numbers of `docs/planning/chat-redesign-decisions.md`, which is
on `origin/plan/P0` until the phase gate brings it to `main`. "M" rows are earlier decisions this
log numbered itself. "G0" rows are answers recorded in `docs/gates/G0-architecture-SIGNED.md`.

| # | Date | Question | Decision | Source |
| --- | --- | --- | --- | --- |
| M1 | 8 Dec 2026 | Look and feel | Calm and neutral, light first, 8 px corners, one emerald accent | `DESIGN.md` |
| M2 | 10 Dec 2026 | Own chat tab or shared inbox | One shared inbox with a type filter | `chat-redesign-decisions.md` 3a, PRD WS-09 |
| M3 | 10 Dec 2026 | Home dashboard | Dropped from the MVP; agents land in the shared inbox | decisions 3b, PRD WS-09; `nav-landing` |
| M4 | 10 Dec 2026 | Chat statuses | None. "Waiting" with queue and wait time, or the agent's name; "Ended" filter; a colleague can read and add a note | decisions 10a (decided); `inbox-row-chat` |
| M5 | 10 Dec 2026 | Agent reminder | On-screen alert after 2 minutes (proposed) until the agent replies | decisions 5a (revised), PRD CHT-07 |
| M6 | 10 Dec 2026 | Design consultation: which recommendations DESIGN.md adopts | Recommendations 1 to 9 and 12; linters later | decision 12 |
| 14 | 10 Dec 2026 | Mood board: which visual direction | A, calm and refined (cool grey, white cards, one emerald accent, comfortable spacing). Board B's wait-time block at the start of each inbox row is saved as a later proposal, after the inbox is built. DESIGN.md version one and the ARCH-03 mock-ups keep their look values | decision 14; `gap-row-wait-block` |
| 15 | 10 Dec 2026 | Font for the agent app, admin, portal and help centre | Inter, self-hosted, never loaded from a font service; the widget keeps the system font | decision 15; `type-font-source`, `widget-font` |
| 16 | 11 Dec 2026 | How far the business's brand colour reaches in the widget | Launcher, header, the visitor's own messages and the main button; text on it is white or black, whichever contrasts more | decision 16; `widget-brand` |
| 17 | 11 Dec 2026 | Name of the third rail item (first raised here as ARCH-03 D1) | "Knowledge base" | decision 17; `nav-rail-order` |
| 18 | 11 Dec 2026 | Replace DESIGN.md now or keep version one as a proposal | Replace now: version one is DESIGN.md; `theme.css` gains the type and size variables and the full-opacity focus ring; no colour changes | decision 18 |
| 19 | 11 Dec 2026 | Inbox layout from 768 to 1,023 px | One region at a time below 1,024 px, with "Back to inbox"; three breakpoints. The ARCH-03 1,000 px mock-up and its 1,276 and 1,308 px widths are aligned on the ARCH-03 branch | decision 19; `layout-fold-md`, `layout-breakpoints` |
| 20 | 11 Dec 2026 | P0 budget | Raised (not a design decision; listed so the numbering has no hole) | decision 20 |
| 21 | 11 Dec 2026 | Text on the widget brand colour is "white or black" but there was no black token | One colour token added, `brand-foreground-dark` `#000000` | decision 21; `widget-brand-contrast` |
| 22 | 11 Dec 2026 | Status badges felt too muted | Calm soft badge plus an 8 px vivid dot; three dot colours added (`accent-dot`, `warning-dot`, `secondary-dot`) | decision 22; `comp-badge` |
| 23 | 11 Dec 2026 | The words of the neutral badge were the loudest text in the inbox | `muted-foreground` for the words of the neutral badge (since decision 26, Solved only) | decision 23; `components.badge-neutral` |
| 24 | 11 Dec 2026 | Gap between a badge's dot and its word | 4 px | decision 24; `components.badge` |
| 25 | 11 Dec 2026 | More colour in the status set | Pending takes blue; Waiting takes purple; Due soon stays amber beside red Overdue | decision 25 |
| 26 | 11 Dec 2026 | How to show blue Pending and purple Waiting | Own soft badges: `pending`, `pending-foreground`, `pending-dot`, `waiting`, `waiting-foreground`, `waiting-dot`. Amber now means only deadlines and a lost connection | decision 26; `color-status-map`, `color-meaning` |
| 27 | 11 Dec 2026 | Does "a customer waiting for a reply" stay amber now that Waiting is purple | Yes: amber is the colour of every running clock; a chat with no agent is never amber | decision 27; `color-meaning` |
| G0 R9 | 11 Dec 2026 | Inbox order (raised here as ARCH-03 D3; ADR 0015 question 11) | Chats grouped above tickets | `G0-architecture-SIGNED.md` |
| G0 R8 | 11 Dec 2026 | May an agent take a waiting chat by hand (raised here as ARCH-03 D5; ADR 0015 question 9) | No, in the MVP | `G0-architecture-SIGNED.md` |
| G0 R10 | 11 Dec 2026 | What an agent limited to "assigned to me" sees of chats | Their own chats, plus the offer card (name, queue, first line) of a chat being offered to them | `G0-architecture-SIGNED.md`; ADR 0015 section 11 |
| G0 R5 | 11 Dec 2026 | May an agent link a chat to a customer while it is still going | Yes, with the standing line "Not verified: don't share account details" until the email is verified | `G0-architecture-SIGNED.md`; ADR 0016 R13 |
| G0 O9 | 11 Dec 2026 | Routes: `/inbox` or `/agent/inbox` | Keep the `/agent/` prefix | `G0-architecture-SIGNED.md`; `docs/architecture/repo-structure.md` |
| G0 0014 | 11 Dec 2026 | Notes, tickets from a chat, unread counts (ADR 0014 items 5, 6, 7) | Notes on waiting and active chats, not ended ones; any agent who can see a chat can make a ticket from it, ended chats included; unread counts are kept per agent on the server | `G0-architecture-SIGNED.md` |
| G0 0015 | 11 Dec 2026 | Offers (ADR 0015 item 2) | One offer at a time for 30 seconds, holding a slot | `G0-architecture-SIGNED.md` |
| G0 0009 | 11 Dec 2026 | How many colleagues' chats an agent can keep open to read | Up to 20 | `G0-architecture-SIGNED.md` |

## ARCH-03 questions for Mohsin

At most five are open at a time. Closed rows stay so that the question is not asked again.

| # | Question | Recommendation | Default assumed in the designs | Status |
| --- | --- | --- | --- | --- |
| D1 | One navigation rail, and the DESIGN.md fixes of proposal 1 | Approve | As recommended | **closed**, 11 Dec 2026: decision 17 and DESIGN.md 1.0 (`nav-rail-order`, `nav-rail-bottom`, `nav-landing`). Proposal 1 is superseded |
| D2 | The row of tabs above the list: "All / Chats / Tickets / Ended" replaces "Open / Later / Done" | Replace | Replaced | **closed**, 11 Dec 2026: DESIGN.md 1.0 (`inbox-filters`), in force by decision 18 |
| D3 | Chats grouped above tickets, or one mixed list | Grouped | Grouped | **closed**, 11 Dec 2026: G0 R9, grouped |
| D4 | New-chat alert: approve proposal 2 (offer bar, pinned chat tabs) and the sound and browser-notification defaults | Approve proposal 2. Repeating soft tone made by the browser (no sound file), on by default, each agent can mute it; browser notification without visitor details | Offer bar and chat tabs drawn as proposed; no sound or notification is built until this is answered (`gap-chat-components`, `gap-chat-alert`) | **open** |
| D5 | May an agent take a waiting chat from the list without being offered it | No | No "Take chat" control | **closed**, 11 Dec 2026: G0 R8, no in the MVP |
| D6 | How an unread count looks. DESIGN.md 1.0 has six badges, each a status, and no count; the 10 Dec mock-ups drew a green pill | Words in `caption`: "3 unread" on a row and a tab, the number under the Inbox icon. No proposal needed | Words, as recommended | **open** |
| D7 | Where the tabs of open chats and tickets sit at 1,280 px. DESIGN.md 1.0 puts them above the open item, inside its region (464 px wide at 1,280 px), where the 10 Dec mock-ups let them run over the customer panel as well (780 px) | Follow DESIGN.md 1.0. Fewer tabs fit before "+n more"; Alt+Shift+N and the reminder's "n more waiting" still reach the next chat in one step | Above the open item only | **open** |

## Designer decisions

### ARCH-03, 10 Dec 2026

| # | Decision | Why |
| --- | --- | --- |
| G1 | The interface says "chat"; "conversation" is the engineering word | PRD strings ("Lee has this chat"); see `glossary.md` |
| G2 | The PRD's "chat panel" with "tabs" (CHT-09) is the tab strip above the open item: the agent's own chats are pinned there, with unread counts. Where the strip sits: G42 | One key press between 3 to 10 chats whatever the list is filtered to; reuses `comp-item-tabs`. Confirmed at G0 (O4 A) |
| G3 | A 40 px status row sits between the filter tabs and the rows at all times. It carries the waiting summary, the "3 new chats · Show" bar, "Reconnecting…" and refresh errors | A fixed slot means the list never jumps when a message appears |
| G4 | New rows never appear under the pointer or keyboard focus; they wait behind "n new chats · Show". Labels change in place; rows that end are removed within 2 seconds (PRD) | A live list must not move a row away from a click. Now also `inbox-live-stable` |
| G5 | The chat offer is a floating bar over the top of the rows (under the header on a phone). It never takes focus and never shifts the list | An offer must be seen without interrupting a sentence being typed in another chat |
| G6 | One notice slot directly above the composer shows at most one bar: connection, then the reminder, then information | The composer never moves; the thread gives up the space |
| G7 | The reminder "Tom is waiting for your reply" is a warning alert bar in that slot, repeated as a warning badge on the chat's tab and list row (its words: G41). It makes no sound and cannot be dismissed | PRD CHT-07: "until she replies"; amber is the colour of every running clock (decision 27) |
| G8 | A colleague's chat opens with a note-only composer. There is no disabled Send button; a bar says "Lee has this chat." | A control that cannot work should not be drawn; the words say why |
| G9 | Chat messages use the helpdesk's thread anatomy (blocks, sender and time above the text), not bubbles; the agent's own messages are indented 32 px | Chat and tickets read as one family (`layout-thread`) |
| G10 | Chat composer: Enter sends, Shift+Enter makes a new line | Chat convention in all benchmarked products that state it; stated beside the Send button |
| G11 | Shortcuts use Alt+Shift: A accept offer, D decline, N next waiting chat. No single-key shortcuts | WCAG 2.1.4; `a11y-shortcuts`; works while typing |
| G12 | Lists page with a "Show 50 more" button, not endless scrolling | Keyboard users can reach what is after the list; matches WS-01's page of 50 |
| G13 | Phone layout: bottom bar with Inbox, Customers, Notifications, More; the status control moves to the list header; the bottom bar is hidden while a chat is open. This is the answer to `gap-phone-status` | Four 44 px targets fit 375 px with labels; the composer needs the room |
| G14 | Selected row and current rail item get a 3 px emerald bar at the start edge | Accent fill alone is 1.05:1 against white. Now `a11y-state-indicator` |
| G15 | Routes: `/agent` goes to `/agent/inbox`; `/agent/conversations/<id>` and `/agent/tickets/<number>` open inside the inbox with the list beside them | A deep link lands in context; Back on a phone returns to the list. The `/agent/` prefix is G0 O9 |

### ARCH-04b, DESIGN.md version one, 10 Dec 2026

Copied from `proposals/2026-12-10-design-md-v1.md`, "Designer decisions taken here".

| # | Decision | Why |
| --- | --- | --- |
| G16 | Rule IDs are `<section>-<slug>`, never renamed or reused | A reviewer can cite one; reordering the file does not change it |
| G17 | Values live only in the front matter; rules name tokens; `components` in the front matter is the one home of every composition | A new direction changes values without touching a rule |
| G18 | No new colour. Unnamed colours map to existing tokens; information is neutral | One accent; a new status is a word and an icon |
| G19 | Breakpoints are Tailwind's `md`, `lg`, `xl`; the workspace gap is 16 px at every width | No arbitrary values; one sum to check |
| G20 | Below 1,024 px one region at a time | The open item cannot reach its minimum beside the list. Decided by Mohsin as decision 19 |
| G21 | The state bar also marks the selected tab (bottom edge) | **Replaced by G27** for the segmented tabs; it still holds for the tab of the open item (`comp-item-tabs`) |
| G22 | Loading is a still skeleton; spinners only in busy buttons; no pulse | "No pulsing" already stood; one component per state |
| G23 | Tooltips and toasts are `background` text on `foreground` | No new token; it is also the shadcn default |
| G24 | The widget uses the system font stack | A font file is a dependency and counts against 60 KB. Decided by Mohsin as decision 15 |
| G25 | Links inside a sentence are underlined | Colour alone would mark them (WCAG 1.4.1) |

### ARCH-04b fix rounds, 11 Dec 2026

Copied from the description of pull request #267, section "What the ARCH-03 branch must align",
item 9. That description is the only place these were written down; the reasons there are one
clause each, and they are given here as they stand.

| # | Decision |
| --- | --- |
| G26 | Lengths in `theme.css` are in rem, so that regions and breakpoints grow together |
| G27 | The selected tab's mark is board A's outline, which replaces G21 |
| G28 | The warning family also means a lost connection |
| G29 | The surfaces of the rail, the bottom bar and the regions follow board A, and the bottom bar takes the rail's |
| G30 | The widget's main button and fields share the bubble radius |
| G31 | Generated shadcn/ui source is edited before it is committed (`comp-generated-source`) |
| G32 | The dot tokens are named after the fill each sits on (`accent-dot`, `warning-dot`, `secondary-dot`) and `sizes.badge-dot` holds the 8 px |
| G33 | The gap between dot and word is 4 px, a step of `spacing.scale`, not the 6 px of the picture |
| G34 | The dot is decoration, hidden from the accessibility tree, and needs 3:1 on its fill (`a11y-contrast-nontext`) |
| G35 | The waiting family means "a chat that no agent has yet", the glossary's words, and such a chat is never shown in the warning family |
| G36 | Where the pending and waiting families may appear is written in `color-one-accent` and what they mean in `color-meaning` |
| G37 | The Retired IDs table has a version column and `doc-ids-stable` is left as approved |
| G38 | `components.badge` is the one home of the dot's radius |
| G39 | The ratios of the contrast table are printed to the nearest hundredth |

### ARCH-03 alignment with DESIGN.md 1.0, 18 Dec 2026

| # | Decision | Why |
| --- | --- | --- |
| G40 | On a chat row the agent's name is words with a person icon, and an unread count is words ("3 unread"), not badges | `comp-badge` has six variants and each is a status; `primary` has no role as the fill of a count (`color-roles`). Mohsin's look at it: D6 |
| G41 | The warning badge for a visitor waiting for the agent's reply reads "No reply · {wait}" on the row and "{wait}" on the tab; its accessible name says "no reply for {wait}". The reminder bar keeps the PRD's words, "Tom is waiting for your reply" | In the glossary "Waiting" is a chat no agent has yet. The same word on an amber badge for a chat an agent has would give one word two meanings, one row apart |
| G42 | The tabs of open chats and tickets sit above the open item, inside its region. They no longer run over the customer panel | `color-surfaces-workspace`, `layout-regions`. Mohsin's look at it: D7 |
| G43 | One `h1` per screen: the name of the list while the list is on screen; the open item's title when the open item is the only region (below 1,024 px). Group headings and the open item's title are `h2` beside the list; customer panel cards are `h3` | `a11y-landmarks` |
| G44 | Every control outside the rail and the close buttons carries a visible word: "More" (was an icon), "New ticket" on a phone (was a plus), "Inbox" on the phone's back control (was a chevron), "Add" in the phone's reply box (was a plus and a paper clip) | `comp-words-over-icons` |
| G45 | "End chat" is in the "More" menu from 1,024 to 1,279 px and below 768 px, and in the header at every other width. This replaces "when the header is under 560 px wide" | At 1,280 px the open item is 464 px wide, so the old rule would have hidden the button on the screen that draws it. A breakpoint is testable |
| G46 | Search in the list header is a button that shows the word "Search" and opens search; it is not a field | `comp-field` bans a placeholder as a label; `nav-search` says search opens. What opens is the search story's to design |
| G47 | The "3 new chats · Show" row and the suggested-match prompt are neutral (`components.alert-info`), not on `accent` | `color-one-accent`: information is neutral; `color-accent-use` lists what `accent` is for |
| G48 | After "Link" the button reads "Linked" with a tick (`components.button-done`), then the prompt gives way to the card's heading "Customer". There is no "Linked to customer" badge | `comp-completed-action`; `comp-badge` |
| G49 | With nothing open, the customer panel is not drawn and the open item takes its width | An empty panel would be a third empty state on one screen |
| G50 | An empty Chats, Tickets or Ended filter offers one action, "Show all" | `state-empty-filter` |
| G51 | A message that failed offers "Try again", not "Retry" | `state-message-send` |
| G52 | "Internal note" on a note is words with a lock icon, on `note`. It is not a badge on `note-border` | `comp-internal-note`; `foreground` on `note-border` is not a pair of `color-pairs` |
| G53 | From 768 px the reply hint ("Enter to send"; in note mode "{first name} does not see notes") sits at the end of the line of the Reply / Internal note switch, above the text box. It never wraps and is never on the line of the tools and "Send". A colleague's chat has no switch, so its hint stays beside "Add note". This replaces "beside the Send button" (WS-UI-03.16) | The 18 Dec render at 1,280 px: in the 464 px open item the tools and "Send" take 333 of 424 px and the hint needs about 100, so it wrapped onto two lines. The line of the switch has 238 px free at 464 px, so one position works at every width from 768 px and does not depend on the font |
| G54 | A chat row's preview is the last message with no sender in front of it (WS-UI-02.6) | The 18 Dec render: "You  You: I’ve sent the return label." The label already names who has the chat, and "No reply" already says whose turn it is |
| G55 | A page address in the customer panel breaks after a "/" before it breaks inside a word (WS-UI-04.2) | The 18 Dec render left "t" and "y" alone on a line ("accoun / t/reset", "deliver / y") |
| G56 | After seeing the 18 Dec render, the recommendations for D6 (words) and D7 (tabs above the open item only) stand, with their measured cost written into the questions: the words take 50 to 68 px of a row where a pill took 24 to 34, and at 1,280 px on a busy day one chat tab fits beside "+7 more" | Measured on `busy-1280.png` and `default-1280.png` as rendered on 18 Dec, in the fallback font (A9). The list beside the tabs shows the agent's chats with "You", "No reply" and the count, so the tabs are not the only way to switch |
| G57 | Below 768 px, when the agent's own chats do not all fit as whole tabs after the words "Your chats", the strip shows no tab and one menu button, "{count} open" and "{n} unread", that opens the same menu as "+{n} more". When they all fit they stay tabs. The strip never scrolls sideways and never cuts a tab off (WS-UI-03.25) | The second 18 Dec render of `busy-375`: three tabs in 343 px, the second cut off at the end edge, against WS-UI-03.3 and DESIGN.md `a11y-reflow`. Measured there in the fallback font (A9): the words 64 px, Tom's tab with badge and count 235, "+n more · n unread" about 155, 271 free, so a tab and the menu button cannot both fit. Not taken: a strip that scrolls sideways (breaks `a11y-reflow`); tabs that shrink (03.3); no strip on a phone (it is CHT-09's panel, C6). D4, D6 and D7 are as they were: the second render showed nothing that moves them |
| G58 | Where the list is the only region on screen (below 1,024 px: WS-UI-01.9, 01.10) no row is marked as the open one: no `aria-current`, no `accent` fill, no start bar. After "Back to inbox" the row that was opened has focus and its focus ring, and nothing else. A row is marked only while its chat or ticket is on screen beside it (WS-UI-02.11) | The third 18 Dec render of `busy-375`: Tom's row carried the open-row mark and "3 unread" together, which WS-UI-02.9 rules out, and under the offer bar, which has the same `accent` and `selected-border`, it read as part of the offer. `aria-current` on a link to something that is not on screen tells a screen-reader user that it is. The default list at 1,000 and 375 px had the same mark. Not taken: keeping the mark to mean "the chat you last opened" (focus already says that, and the mark would then mean two things) |

## Assumptions (to confirm; none changes what the product does without a PRD edit)

| # | Assumption | Who confirms | Status, 18 Dec 2026 |
| --- | --- | --- | --- |
| A1 | Every open chat in the agent's scope is listed whichever ticket list is chosen | Mohsin, then PRD WS-09 | Consistent with G0 R9 and ADR 0015 section 11 (the chat read follows scope, not a list). The PRD line is still to be written |
| A2 | Wait time counts from when the chat last entered a queue | Architect | Not rechecked in this pass |
| A3 | "Create ticket" is available on an ended chat and on a colleague's chat | Orchestrator, PRD CHT-11 | **Confirmed**: ADR 0014 item 6, accepted at G0 |
| A4 | Internal notes can be added to a waiting chat; an ended chat takes no new notes | Orchestrator, PRD WS-09 | **Confirmed**: ADR 0014 item 5, accepted at G0 |
| A5 | An unnamed visitor shows as "Visitor" and a short number, as the PRD proposes | PRD CHT-02 ("proposed") | Open |
| A6 | The reminder threshold is 2 minutes, as the PRD proposes | PRD CHT-07 ("proposed") | ADR 0015 item 5 has the screen show it from a server time; the number is still the PRD's |
| A7 | An agent may hold more than one open offer at a time | Architect | **Answered, no**: ADR 0015 item 2, one offer at a time. WS-UI-05.8 is withdrawn |
| A8 | The three Alt+Shift shortcuts do not collide with browser or screen-reader commands; not verified on Windows with NVDA or JAWS | test-engineer | Open |
| A9 | Inter is not installed on the rendering machine; screenshots show the system fallback font | none | Stands: no Inter file is in either font folder of the machine, and the 18 Dec pictures show the fallback. Mohsin rendered all 22 mock-ups outside the sandbox on 18 Dec 2026; every width measured on them (G53, G56) is in the fallback font, and Inter is a little wider, so those fits are the best case. All 22 pictures are current: the last three (`busy-375`, `default-375`, `default-1000`) were rendered at 02:41 on 18 Dec and looked at, and none waits for a render. The pages match the generator: the orchestrator ran a scratch copy of `build_mockups.py` at commit `cc25aec` and found 23 files (22 pages and `index.html`), 0 different from the committed ones (see the package README, "How the mockups were rendered") |
| A10 to A15 | The assumptions of `proposals/2026-12-10-design-md-v1.md` | as named there | Not copied; A14 (waiting chats take the warning colours) was overtaken by decision 26 |
