# Design decisions log

Every design decision is written here once, so no question is asked twice.
Owner: product-designer. "Mohsin" rows are his recorded decisions; "Designer" rows are choices the
designer is allowed to make (layout, hierarchy, copy, focus, announcements, responsive behaviour).
A row marked **open** is waiting for Mohsin; the default is what the designs assume until he answers.

## Mohsin's decisions

| # | Date | Question | Decision | Source |
| --- | --- | --- | --- | --- |
| M1 | 8 Dec 2026 | Look and feel | Calm and neutral, light first, 8 px corners, one emerald accent | `DESIGN.md` |
| M2 | 10 Dec 2026 | Own chat tab or shared inbox | One shared inbox with a type filter | `docs/planning/chat-redesign-decisions.md` 3a, PRD WS-09 |
| M3 | 10 Dec 2026 | Home dashboard | Dropped from the MVP; agents land in the shared inbox | decisions 3b, PRD WS-09 |
| M4 | 10 Dec 2026 | Chat statuses | None. "Waiting" with queue and wait time, or the agent's name; "Ended" filter; a colleague can read and add a note | decisions 10a (decided) |
| M5 | 10 Dec 2026 | Agent reminder | On-screen alert after 2 minutes (proposed) until the agent replies | decisions 5a (revised), PRD CHT-07 |

## Open for Mohsin (ARCH-03, at most five)

| # | Question | Recommendation | Default assumed in the designs | Status |
| --- | --- | --- | --- | --- |
| D1 | Approve proposal 1: one navigation rail (no Home; Inbox, Customers, Knowledge base, Reports, Settings; Notifications and status at the bottom) and the DESIGN.md fixes listed in it | Approve | As recommended | **open** |
| D2 | The row of tabs above the list: "All / Chats / Tickets / Ended" replaces DESIGN.md's "Open / Later / Done" | Replace | Replaced | **open** |
| D3 | How chats and tickets share one list: chats grouped above tickets, or one mixed list by latest activity | Grouped | Grouped; open chats show whichever ticket list is chosen | **open** |
| D4 | New-chat alert: approve proposal 2 (offer bar, pinned chat tabs) and the sound and browser-notification defaults | Repeating soft tone made by the browser (no sound file), on by default, each agent can mute it; browser notification without visitor details | Offer bar designed; no sound or notification is built until this is answered | **open** |
| D5 | May an agent take a waiting chat from the list without being offered it | No, as PRD CHT-04 and ADR 0012 say today | No "Take chat" control; waiting chats can be read, not answered | **open** |

## Designer decisions (ARCH-03, 10 Dec 2026)

| # | Decision | Why |
| --- | --- | --- |
| G1 | The interface says "chat"; "conversation" is the engineering word | PRD strings ("Lee has this chat"); see `glossary.md` |
| G2 | The PRD's "chat panel" with "tabs" (CHT-09) is the tab strip above the open item: the agent's own chats are pinned there, with unread counts | One key press between 3 to 10 chats whatever the list is filtered to; reuses DESIGN.md "Ticket tabs" |
| G3 | A 40 px status row sits between the filter tabs and the rows at all times. It carries the waiting summary, the "3 new chats · Show" bar, "Reconnecting…" and refresh errors | A fixed slot means the list never jumps when a message appears |
| G4 | New rows never appear under the pointer or keyboard focus; they wait behind "n new chats · Show". Labels change in place; rows that end are removed within 2 seconds (PRD) | A live list must not move a row away from a click |
| G5 | The chat offer is a floating bar over the top of the rows (under the header on a phone). It never takes focus and never shifts the list | An offer must be seen without interrupting a sentence being typed in another chat |
| G6 | One notice slot directly above the composer shows at most one bar: connection, then the reminder, then information | The composer never moves; the thread gives up the space |
| G7 | The reminder "Tom is waiting for your reply" is an amber alert bar in that slot, repeated as an amber "4 min" badge on the chat's tab and list row. It makes no sound and cannot be dismissed | PRD CHT-07: "until she replies"; amber already means "due soon" |
| G8 | A colleague's chat opens with a note-only composer. There is no disabled Send button; a bar says "Lee has this chat." | A control that cannot work should not be drawn; the words say why |
| G9 | Chat messages use the helpdesk's thread anatomy (blocks, sender and time above the text), not bubbles; the agent's own messages are indented 32 px | Chat and tickets read as one family |
| G10 | Chat composer: Enter sends, Shift+Enter makes a new line | Chat convention in all benchmarked products that state it; stated beside the Send button |
| G11 | Shortcuts use Alt+Shift: A accept offer, D decline, N next waiting chat. No single-key shortcuts | WCAG 2.1.4; works while typing |
| G12 | Lists page with a "Show 50 more" button, not endless scrolling | Keyboard users can reach what is after the list; matches WS-01's page of 50 |
| G13 | Phone layout: bottom bar with Inbox, Customers, Notifications, More; the status control moves to the list header; the bottom bar is hidden while a chat is open | Four 44 px targets fit 375 px with labels; the composer needs the room |
| G14 | Selected row and current rail item get a 3 px emerald bar at the start edge (proposal 1) | Accent fill alone is 1.05:1 against white, below WCAG 1.4.11 |
| G15 | Routes proposed: `/` goes to `/inbox`; `/conversations/<id>` and `/tickets/<id>` open inside the inbox with the list beside them | A deep link lands in context; Back on a phone returns to the list |

## Assumptions (to confirm; none changes what the product does without a PRD edit)

| # | Assumption | Who confirms |
| --- | --- | --- |
| A1 | Every open chat in the agent's scope is listed whichever ticket list is chosen (the PRD does not say how chats relate to views) | Mohsin (D3), then PRD WS-09 |
| A2 | Wait time counts from when the chat last entered a queue (`requeued_at` after a transfer) | Architect |
| A3 | "Create ticket" is available on an ended chat and on a colleague's chat (CHT-11 limits it only to agents of the workspace) | Orchestrator, PRD CHT-11 |
| A4 | Internal notes can be added to a waiting chat; an ended chat takes no new notes | Orchestrator, PRD WS-09 |
| A5 | An unnamed visitor shows as "Visitor" and a short number, as the PRD proposes | PRD CHT-02 ("proposed") |
| A6 | The reminder threshold is 2 minutes, as the PRD proposes | PRD CHT-07 ("proposed") |
| A7 | An agent may hold more than one open offer at a time; the bar shows the oldest and "+1 more offered" | Architect (ADR 0012) |
| A8 | The three Alt+Shift shortcuts do not collide with browser or screen-reader commands; not verified on Windows with NVDA or JAWS | test-engineer |
| A9 | Inter is not installed on the rendering machine; screenshots show the system fallback font, so text widths differ slightly from the build | none |
