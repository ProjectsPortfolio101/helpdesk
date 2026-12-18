# WS-09 Shared inbox and agent chat screens

Design package for ARCH-03 (issue #337, which replaces #207). Status: **ready for Mohsin's
review; not yet ready to build** (three decisions open, one proposal awaiting approval, and three
pictures of 22 to render once more). Author: product-designer, 10 Dec 2026. Aligned with
DESIGN.md 1.0 on 18 Dec 2026: the rule IDs in backticks below are DESIGN.md's, and where this page
and DESIGN.md differ, DESIGN.md is right (`doc-sources`).

> **Nineteen of the 22 pictures are current. Three are held back: `busy-375` (the busy list on a
> phone) and the default list at 375 and 1,000 px (`default-375`, `default-1000`).** Mohsin
> rendered the mock-ups three times on 18 Dec 2026 and the designer looked at every picture. The
> third render showed that the fix to "Your chats" in `busy-375` is right: one button that reads
> "3 open" and "3 unread", nothing cut off at the edge (WS-UI-03.25). It also showed a fault the
> earlier looks missed. On these three screens the list is alone and no chat is open, yet Tom's
> row was drawn with the green mark of the open chat. The three pages are fixed (WS-UI-02.11,
> G58) and their new pictures have not been made. `mockups/busy-375.png` is still the render of
> 10 Dec 2026 and shows the **old design**: do not review it; open
> [busy-375.html](mockups/busy-375.html). `default-375.png` and `default-1000.png` are right
> except for the green mark on Tom's row. To finish, run
> `sh docs/design/specs/WS/WS-09-shared-inbox/mockups/render.sh` outside the agent sandbox
> (headless Chrome cannot start inside it); the designer then looks at the three pictures before
> they are committed. No decision below depends on them.

## For Mohsin

**What this is.** The screens an agent lives in once chat and tickets share one inbox: the rail,
the list, an open chat with its reply box and customer panel, the 30-second offer of a new chat,
the "Tom is waiting for your reply" reminder, reading a colleague's chat, the "This email belongs
to Tom Baker. Link?" prompt and the "Create ticket" button. Nothing here changes what the product
does; where the PRD is silent I have assumed the smallest thing and listed it.

**What an agent sees at 9:03.** One list. Chats sit above tickets. Each chat says who has it:
"Waiting · Support · 2 min" on a purple badge, or the name of the agent who has it. Her own chats
are also pinned as tabs above the open chat, with unread counts in words, so moving between chats
is one click or one key.

![Default, 1280 px](mockups/default-1280.png)

**A bad Monday.** 143 items, an offer running out, a message that failed to send, a visitor whose
connection dropped, and a customer who has waited four minutes. Nothing moves under the pointer:
new chats wait behind "3 new chats · Show", the offer floats over the list, the reminder sits above
the reply box.

![Busy, 1280 px](mockups/busy-1280.png)

**On a phone.** The list and the chat are separate screens; the rail becomes a bottom bar.

| List | Open chat | Offer while in a chat | Colleague's chat |
| --- | --- | --- | --- |
| ![](mockups/default-375.png) | ![](mockups/default-chat-375.png) | ![](mockups/offer-chat-375.png) | ![](mockups/readonly-chat-375.png) |

In the "List" picture Tom's row still has the green mark of an open chat. On a phone list no chat
is open, and the page no longer draws that mark; its picture waits for one more render (see the
note at the top).

Empty, loading, error and reconnecting are shown in "Screens and states" below.

### Three decisions for you

Each has a default the designs already assume, so nothing waits on you; say "defaults" to accept all.

Four of the five questions of 10 Dec are closed and are not asked again:

| Was | Your answer | Where it is recorded |
| --- | --- | --- |
| D1, one rail and its third item | "Knowledge base"; no Home | Decision 17; DESIGN.md `nav-rail-order`. [Proposal 1](../../../proposals/2026-12-10-design-md-contradictions.md) is superseded |
| D2, the tabs above the list | "All / Chats / Tickets / Ended" | DESIGN.md `inbox-filters` (decision 18) |
| D3, chats and tickets in one list | Chats grouped above tickets | G0, R9 (11 Dec 2026) |
| D5, taking a waiting chat by hand | No, in the MVP | G0, R8 (11 Dec 2026) |

**D4. How a new chat gets the agent's attention (proposal 2). Still open from 10 Dec.**
The PRD already requires a sound. The most common complaint in the research is alerts that are missed.
- A (recommended): the offer bar in the screenshots, plus a soft tone that repeats every 5 seconds until the offer is answered or ends, made by the browser itself (no sound file), on by default, with a mute switch per agent. If the tab is hidden, a browser notification that says only "New chat offered · Support", never the visitor's name or message. The browser asks permission the first time the agent goes Online. Cost: frontend-dev must confirm the tone can be made without a file; the security reviewer checks the notification wording.
- B: one chime, and the notification shows the visitor's name and first line. Cost: easier to miss; a customer's words on a lock screen.
- Picture: [offer at 1280](mockups/offer-1280.png).
- Default: the offer bar is designed; no sound or notification is specified further until you choose.

DESIGN.md 1.0 lists the offer bar and the pinned chat tabs as "do not build" until you answer
(`gap-chat-components`, `gap-chat-alert`), so CHT-04 and CHT-09 cannot start without this one.

**D6. How an unread count looks. New.**
On 10 Dec the count was a small green pill with a number. DESIGN.md 1.0 has six badges, each one a
status with a dot and a word, and gives the green no job as the background of a number.
Why it matters: the count is how an agent sees which of her chats has something new.
- A (recommended): words. "3 unread" at the end of the chat's row and on its tab, the number under the Inbox icon in the rail. Cost: quieter than a pill, and wider; nothing to add to DESIGN.md.
- B: keep a pill. Cost: a proposal for a seventh, count-only badge and a colour role for it; DESIGN.md changes before CHT-09 can be built.
- What the 18 Dec render showed (A, at 1,280 and 375 px): the words are readable and cannot be mistaken for a status. They are the same size as the time above them, so the eye goes to the amber "No reply" badge first and to the count second; that is the right order, because "No reply" is the chat that needs her now. The words take about 50 px ("3 unread") to 68 px ("99+ unread") of a row's second line, where a pill took about 24 to 34. On a row that also has a "No reply" badge that leaves 9 to 14 characters of the message at both widths. On a tab the words add about 56 px, which is part of why D7 matters.
- Picture: A is in [busy at 1280](mockups/busy-1280.png), on the rows "Visitor 4821" and the long name, and in the "Busy, 1280 px" picture above. On a phone the same rows are in [busy-375.html](mockups/busy-375.html) (HTML; its picture waits for one more render, for a reason that is not the count). No picture of B was drawn.
- Default: A.

**D7. Where the tabs of open chats and tickets sit at 1,280 px. New.**
On 10 Dec the tabs ran across the open chat and the customer panel (780 px). DESIGN.md 1.0 puts
them above the open chat only, with the customer panel as a region of its own beside it (464 px).
Why it matters: how many of her chats an agent can see as tabs on a 1,280 px screen. Measured on
the 18 Dec render, in the fallback font (Inter is a little wider, so read these as the best case):
on a quiet morning the open chat (112 px) and one ticket (205 px) fit with room for one more short
name; on a bad Monday the open chat with its "4 min" badge (178 px) and "+7 more · 2 unread"
(155 px) are all that fit, because the next chat needs about 270 px and 123 are left. So at
1,280 px, when it is busy, the strip names the open chat and holds a menu; it is not where she
switches chats. The list beside it is: her chats are there with "You", "No reply" and the count.
- A (recommended): follow DESIGN.md 1.0. The next chat that needs a reply is still one step away: Alt+Shift+N, "1 more waiting" on the reminder, or its row in the list. Cost: one chat tab in view at 1,280 px when it is busy, two or three when it is quiet.
- B: let the tabs run over the customer panel from 1,280 px (780 px). About three busy chat tabs would fit, of the eight in the busy picture. Cost: a proposal to change `color-surfaces-workspace`; the panel no longer lines up with the list at the top; and the menu is still needed.
- Picture: A is [busy at 1280](mockups/busy-1280.png) when it is busy and [default at 1280](mockups/default-1280.png) when it is quiet. No picture of B exists now.
- Default: A.

---

## 1. Brief, users and primary job

Restatement. **Who:** Aisha, the agent with three to ten chats open and constant interruptions, who
also works a ticket queue; Marco, the admin, only where the shell shows or hides things. **Job:**
below. **In scope:** shell and rail, shared inbox list, open chat with composer and customer panel,
offer and alerts, agent reminder, colleague's chat read-only with notes, suggested-match prompt,
entry point to "Create ticket". **Out of scope:** visitor widget, the "Create ticket" dialog,
transfer and end-chat dialogs, reports, settings, the notification list, the ticket view.
**Conflicts found:** listed in section 12; none was settled silently.

Primary job: *When several customers are writing at once and tickets are also waiting, I want one
list that shows who has each chat and which of mine needs a reply, so I can answer the
longest-waiting customer first and never answer a chat a colleague already has.*

| Screen | Its one job | Observable sign that it works |
| --- | --- | --- |
| Inbox list | Show what is waiting and who has it | Every chat row shows "Waiting · queue · time" or a name; a new waiting chat is counted within 2 s without any row moving under the pointer |
| Open chat | Read and reply | Opening my chat puts focus in the reply box; Enter sends |
| Tab strip | Move between my chats | Alt+Shift+N opens my chat that has waited longest for a reply in one key press |
| Customer panel | Know who this is | The typed email, the page they are on and earlier chats are visible without scrolling at 900 px high |
| Offer bar | Accept or decline within 30 s | Accept is reachable with Alt+Shift+A without leaving the text being typed |

Right-to-left is not designed at launch. Positions below say "start" and "end", never left and right.

## 2. Information architecture

| Question | Answer |
| --- | --- |
| What are the products | Chat (chats) and the helpdesk (tickets). They share one inbox, one rail, one set of tokens and one thread anatomy |
| Where agents land | `/agent` redirects to `/agent/inbox`. No home page (PRD WS-09, `nav-landing`) |
| Routes (from `docs/architecture/repo-structure.md`; the `/agent/` prefix was kept at G0, O9) | `/agent/inbox?list=<view id>&show=all\|chats\|tickets\|ended`; `/agent/conversations/<id>`; `/agent/tickets/<number>`. The last two render inside the inbox with the list beside them. The query names `list` and `show` are proposed; frontend-dev confirms them |
| Deep link to a chat | From 1,024 px: opens it in a tab with the list beside it. Below 1,024 px: opens the open-item screen, and "Back to inbox" goes to `/agent/inbox`, not to the previous site (`layout-fold-md`, `layout-fold-sm`) |
| Deep link the agent may not see | "You can't open this chat" (WS-UI-01.11); nothing about the chat is shown |
| A role without a rail item's permission | The item is not drawn |
| Chat not installed on the website | Under "Chats": an admin sees "Chat is not on your website yet." and a "Set up chat" link; an agent sees "Ask an admin to add chat to your website." (WS-UI-01.12) |
| How a chat and its tickets point at each other | Chat header fact "Tickets: #42, #43"; a notice in the thread; panel section "Tickets from this chat". The ticket's link back is part of the ticket view (not in this package) |

Lifecycle of a chat as the agent sees it (labels only; there are no statuses):

```mermaid
stateDiagram-v2
  [*] --> Waiting: visitor writes
  Waiting --> Offered: offer bar shown to one agent (30 s)
  Offered --> Waiting: declined, timed out, or taken by nobody
  Offered --> WithAgent: accepted
  WithAgent --> Waiting: transferred to a group
  WithAgent --> Ended: agent, visitor, silence, or visitor left
  Waiting --> Ended: missed, or visitor left before an answer
  Ended --> [*]
  note right of Waiting: label "Waiting · queue · time"
  note right of WithAgent: label is the agent's name ("You")
  note right of Ended: leaves All and Chats, listed under Ended
```

## 3. Flows

**F1. Take a new chat.** 1. Offer bar appears over the list; one announcement; sound and
notification per D4. 2. Aisha presses Alt+Shift+A or "Accept". 3. The bar closes; the chat opens as
a pinned tab; focus is in the reply box. 4. She types and presses Enter; the message shows
"Sending…", then "Sent".

| Deviation | What she sees | Design ID |
| --- | --- | --- |
| Declines | Bar closes; focus returns to where it was | 05.7 |
| 30 s pass | "The offer ended" for 4 s | 05.7 |
| Lee accepted first | "This chat was taken" for 4 s | 05.6 |
| Visitor left | "The visitor left before the chat started" for 4 s | 05.7 |
| Connection lost while offered | Bar stays until the next read of offers; on reconnect it is redrawn from that read or removed | 05.9 |

**F2. Answer the customer who has waited longest.** 1. Reminder bar above the reply box: "Tom is
waiting for your reply · 4 min". 2. Alt+Shift+N (or "Open chat" / "1 more waiting"). 3. Tom's chat
opens; focus in the reply box. 4. She replies; the bar and the "No reply" badges go.

**F3. Read a colleague's chat and leave a note.** 1. She opens a row labelled "Lee". 2. A closable
tab opens; the bar says "Lee has this chat."; the box below takes notes only. 3. She types a note,
presses "Add note"; it appears in the thread in note colours, labelled "Internal note".

**F4. Link a visitor to a customer.** 1. Prompt in the panel: "This email belongs to Tom Baker.
Link?" 2. "Link". 3. The button reads "Linked"; then the card's heading becomes "Customer" and Tom's
tickets show. Deviation: "Not the same person" hides the prompt for this chat.

**F5. Create a ticket from a chat.** 1. "Create ticket" in the chat header. 2. The dialog (CHT-11,
not in this package) opens with the name and email already filled. 3. On success the thread shows
"You created ticket #93 from this chat", the header fact "Tickets" lists #93, focus returns to
"Create ticket", and the chat goes on.

## 4. Screens and states

| State | 1280 px | 375 px |
| --- | --- | --- |
| Default | [default-1280](mockups/default-1280.png) · 1,024 px, panel behind "Customer": [default-1024](mockups/default-1024.png) · 1,000 px, one region at a time: [list](mockups/default-1000.html) (HTML; waits for the render), [chat](mockups/default-chat-1000.png) | [list](mockups/default-375.html) (HTML; waits for the render) · [chat](mockups/default-chat-375.png) |
| Empty | [empty-1280](mockups/empty-1280.png) | [empty-375](mockups/empty-375.png) |
| Loading | [loading-1280](mockups/loading-1280.png) | [loading-375](mockups/loading-375.png) |
| Error | [error-1280](mockups/error-1280.png) | [error-375](mockups/error-375.png) |
| Reconnecting | [reconnecting-1280](mockups/reconnecting-1280.png) | [chat](mockups/reconnecting-chat-375.png) |
| Busy (offer, reminder, failed send, 99+, long names) | [busy-1280](mockups/busy-1280.png) | [list](mockups/busy-375.html) (HTML; waits for the render) · [chat](mockups/busy-chat-375.png) |
| Offer | [offer-1280](mockups/offer-1280.png) | [offer-chat-375](mockups/offer-chat-375.png) |
| Colleague's chat | [readonly-1280](mockups/readonly-1280.png) | [readonly-chat-375](mockups/readonly-chat-375.png) |
| Ended | [ended-1280](mockups/ended-1280.png) | not drawn (same list and chat screens) |

HTML beside each PNG; [index](mockups/index.html). The mockups are throwaway documents, not code to copy.
Every picture linked here is the 18 Dec render of the page as it is now. The three links marked
"waits for the render" go back to their PNGs when `busy-375`, `default-375` and `default-1000`
have been rendered and looked at.

![Empty](mockups/empty-1280.png)
![Error](mockups/error-1280.png)
![Colleague's chat](mockups/readonly-1280.png)

### Measurements (tokens of DESIGN.md 1.0; a number in brackets is the token's value today)

Widths at each fold, from `layout-regions` and the worked check under `layout-width-budget`:
1,280 px shows rail 72, list 380, open item 464 and customer panel 300, with one 16 px gap after
each (72 + 380 + 464 + 300 + 4 × 16 = 1,280). From 1,024 to 1,279 px the panel is behind the
"Customer" button and the open item is 524 px at 1,024. From 768 to 1,023 px one region shows
beside the rail: 896 px at 1,000. Below 768 px one region fills the width. There is no other
breakpoint (`layout-breakpoints`).

| Region | 1280 px | 375 px | Padding | Gap | Type | Colour | Radius |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Rail / bottom bar | `sizes.rail` (72) wide, items `sizes.target-touch` (44 × 44) | bottom bar `sizes.bottom-bar` (64) high, 4 items each 93 × 64 | 16 top, 12 bottom | 8 | bar words and counts `caption` | `components.rail`, `components.bottom-bar`; current item `components.rail-item-current` | `rounded.base` on an item; none on the rail or the bar |
| Workspace | one `spacing.workspace-gap` (16) after each region, and above and below them | no gap; the one region fills the width | | | | `background` | |
| List card | `sizes.inbox-list` (380) wide, full height | full width | header 16, 16, 8 | 12 | list name `card-heading` | `components.card` | `rounded.base` |
| Search button | `sizes.control` (40) high | `sizes.control-lg` (44) | 0 12 | 8 | `body-sm` | the colours of `components.input` | `rounded.base` |
| Filter tabs | `sizes.tab-height` (36) in a 44 track | 44 high in a 52 track | track 4 | 4 | the tab label of `packages/ui` (14 px medium) | `components.tabs`: track `background`; selected `card` with a 1 px outline in `input` | track `rounded.base`, tab `rounded.md` |
| Status row | 40 high | 44 high | 0 12 | 8 | `label` | `components.alert-info`; reconnecting: `components.alert-warning` | `rounded.base` |
| Group heading | 32 high | 32 | 0 16 | | `label` | `muted`, `border` below | 0 |
| Row | `sizes.inbox-list-item` (76) high | 76 | 12 16 | 6 between lines, 8 in a line | name or subject `body`; second line `body-sm`; time `caption` | divider `border`; open row `components.row-selected` | 0 |
| Badge | 20 high | 20 | 2 8 | 4 between dot and word | `caption`, tabular figures | `components.badge-waiting` on a waiting chat; `components.badge-warning` on "No reply" and "Due in"; `components.badge-danger` on "Overdue". Dot `sizes.badge-dot` (8) | `rounded.full` |
| Agent's name, unread count | words | words | | 4 between icon and name | name `body-sm` in `foreground` after a 16 px person icon; count `caption` in `foreground`, tabular | not badges (G40) | |
| Item tabs | `sizes.tab-height` (36) high, above the open item and as wide as it (464) | "Your chats" strip 44 high on the list screen: tabs when they all fit in the 343 px, otherwise one menu button (03.25) | tab 0 10 | 4 between tabs, 8 below | `body-sm` | `card` + `border`; open tab `accent` + `selected-border` + a `sizes.state-bar` (3) bar in `primary` at the bottom edge (proposal 2) | `rounded.base` |
| Chat card | all the width left, never under `sizes.open-item-min` (460); 464 at 1280 | full width | header 16 20 12 | 8 | name `ticket-subject`; facts `body-sm`, fact labels `label` | `components.card` | `rounded.base` |
| Message | up to 720 (`sizes.reading-max`) | full width less 32 | 8 12 | 12 between messages | text `body`, sender and time `label` | visitor `muted`; agent `card` + `border`, 32 start indent (24 at 375); note `note` + `note-border` | 8 |
| Notice slot | height of its one bar (min 40) | same | 0 20 8 | 8 | `body-sm` | one of `components.alert-info`, `-warning`, `-error` | `rounded.base` |
| Composer | text box min 64, grows to 8 lines | same; stays above the on-screen keyboard (`layout-reply-box`) | 12 20 16 | 8 | `body` | `card`; note mode `components.internal-note`; box `components.input` | `rounded.base` |
| Composer buttons | `sizes.control-sm` (36) | `sizes.control-lg` (44) | 0 12 | 4 | the button label of `packages/ui` | Send `components.button-primary`; the others `components.button-ghost` | `rounded.base` |
| Customer panel | `sizes.customer-panel` (300) wide from 1,280 px (`layout-fold-xl`) | side sheet, full width (`layout-fold-sm`) | card `spacing.card-padding` (20) | `spacing.workspace-gap` (16) between cards, 12 in a card | heading `card-heading`, values `body-sm`, labels `label` | each card `components.card` on `background`; the panel has no surface of its own (`color-surfaces-workspace`) | `rounded.base` |
| Offer bar (proposal 2) | 362 wide, over the rows, 8 inside the list card | full width less 16, under the header | 12 | 8 | heading `field-label`, text `body-sm`, countdown `label` | `accent`, `selected-border`, `shadows.floating` | `rounded.base` |

### Component inventory

| Element | DESIGN.md component | Note |
| --- | --- | --- |
| Rail, bottom bar | `nav-rail-order`, `nav-rail-bottom`, `nav-rail-items`, `nav-rail-current`, `nav-bottom-bar`; `components.rail`, `components.bottom-bar` | As DESIGN.md 1.0; nothing added |
| Filter tabs, composer mode switch | `comp-tabs`, `inbox-filters`; `components.tabs` | The selected tab has the 1 px outline in `input` |
| Status row, reminder, reconnecting, read-only and ended bars, list error | `comp-alert-bar`; `components.alert-info`, `-warning`, `-error` | The reminder, reconnecting, read-only and ended bars have no dismiss button: each shows something that is still true (question Q7) |
| Row | `inbox-row-chat`, `inbox-row-ticket`, `inbox-row-selected`; `sizes.inbox-list-item` | Same anatomy for chats and tickets |
| "Waiting", "No reply", SLA | `comp-badge`, `color-status-map` | Three of the six variants appear here: waiting, warning, danger. Positive, pending and neutral are a ticket's status and belong to the ticket view. Every badge is a dot and then a word; the dot is `aria-hidden` |
| Agent's name, unread counts | none: words (`typography.scale.body-sm`, `caption`) | Not badges (G40, D6) |
| Item tabs | `comp-item-tabs` | The chat form (pinned, no close button, reminder badge, unread words): **`gap-chat-components`, proposal 2, waits for D4** |
| Offer bar | none yet | **`gap-chat-components`, proposal 2, waits for D4** |
| Thread, note | `layout-thread`, `a11y-thread`, `comp-internal-note`; `components.message-customer`, `components.internal-note` | Same blocks as a ticket |
| Reply box, details form | `layout-reply-box`, `comp-field`, `comp-field-error`, `comp-button-variants` | |
| Customer panel cards | `layout-customer-panel`, `comp-card` | |
| Customer panel below 1,280 px | `comp-side-sheet`, `layout-fold-lg` | `sizes.side-sheet` (480) wide; full width below 768 px |
| Empty and "Nothing open" | `comp-empty`, `state-empty-first`, `state-empty-filter`, `state-error-denied` | |
| Rail tooltips | `comp-tooltip` | |
| Status menu | `comp-status-words` | The menu itself is the shadcn dropdown menu |
| Skeleton rows | `comp-skeleton`, `state-loading-first` | Still blocks; nothing moves |

## 5. Numbered design statements

IDs are `WS-UI-<screen>.<n>`. Each is one testable statement.

### 01 Shell and navigation

- **WS-UI-01.1** After sign-in, and at `/agent`, the agent app shows the shared inbox at `/agent/inbox`. There is no home page.
- **WS-UI-01.2** The rail is a `nav` named "Main" holding links in this order: Inbox, Customers, Knowledge base, Reports, Settings; then, at the bottom, Notifications and the status control. Each target is 44 × 44 px; the name is the accessible name and a tooltip on hover and focus.
- **WS-UI-01.3** The current item has `aria-current="page"`, the `accent` background and a 3 px `primary` bar at the start edge.
- **WS-UI-01.4** A rail item the signed-in role may not use is not in the DOM.
- **WS-UI-01.5** The Inbox item shows a count under its icon, as a number in `caption` (not a badge): the number of the agent's own chats with unread messages; "99+" above 99; absent at 0. Its accessible name becomes "Inbox, 2 chats with unread messages". In the bottom bar the count follows the word: "Inbox · 2". The document title starts "(2) ".
- **WS-UI-01.6** The status control is a button showing the avatar, a dot and the word "Online", "Away" or "Offline". Its accessible name is "{name}, your status: {status}. Change status". It opens a menu of three `menuitemradio` items, each with a one-line meaning. Choosing one announces "Your status is now {status}" politely. Online uses a filled `primary` dot; Away and Offline a hollow dot with an `input` ring; the word always shows.
- **WS-UI-01.7** From 1,280 px wide (`layout-fold-xl`) four regions show, in this order from the start edge: rail 72, list 380, open item (all the width left, at least 460), customer panel 300. One 16 px gap follows each region, at every width from 768 px; there is no wider gap at any width.
- **WS-UI-01.8** From 1,024 to 1,279 px (`layout-fold-lg`) the rail, the list and the open item show. The customer panel is not shown beside the chat; a "Customer" button in the chat header opens it as a side sheet (04.10).
- **WS-UI-01.9** From 768 to 1,023 px (`layout-fold-md`) the rail and one region show: the list, or the open item. Opening a row replaces the list with the open item. A "Back to inbox" button (outline, with a chevron) sits at the start of the row of item tabs and returns to the list with its filter and scroll position restored and focus on the row that was opened.
- **WS-UI-01.10** Below 768 px (`layout-fold-sm`) it is as 01.9, and: the rail is a bottom bar 64 px high with four items, each with its word under the icon: Inbox, Customers, Notifications, More. The status control is in the list screen's header (this settles `gap-phone-status`). The bottom bar is not shown on an open chat or ticket. The back control is in the open item's header and shows the word "Inbox" after a chevron, then "· {n}" when other chats of the agent have unread messages; its accessible name is "Back to inbox" plus, when there are any, "{n} unread chats". It returns to `/agent/inbox`, also when the chat was opened by a direct link.
- **WS-UI-01.11** A chat the agent may not see, or that does not exist, shows in the chat area: "You can't open this chat" and "It may be outside your groups or no longer exist.", with a "Back to inbox" link. Both cases look the same.
- **WS-UI-01.12** When chat is not installed on any website: under "Chats" an admin sees "Chat is not on your website yet." with a "Set up chat" link to settings; an agent sees "Ask an admin to add chat to your website." No item is disabled.
- **WS-UI-01.13** The first three focusable elements are skip links: "Skip to list", "Skip to open chat or ticket", "Skip to reply box".
- **WS-UI-01.14** At 200% zoom and at 320 CSS px wide the screens reflow to the below-768 layout with no horizontal scrolling.
- **WS-UI-01.15** Each screen has exactly one `h1`. While the list is on screen it is the name of the list (the list picker's text). When the open item is the only region (below 1,024 px) it is the open item's title. Beside the list, the open item's title and the group headings "Chats" and "Tickets" are `h2`, and the customer panel's card headings are `h3` (`a11y-landmarks`).
- **WS-UI-01.16** Every control on these screens shows a word, except rail items and the close button of a tab (`comp-words-over-icons`). No control is an icon alone at any width: the phone screens show "New ticket", "Inbox" (back), "Customer", "More" and "Add".

### 02 Inbox list

- **WS-UI-02.1** The list header holds, in this order (`inbox-header`): a list picker button showing the current list's name (accessible name "List: {name}. Change list"), which is the screen's `h1` (01.15); a "New ticket" button; then a search button that shows a search icon, the word "Search" and "Ctrl K", has the accessible name "Search chats, tickets and customers" and opens search (`nav-search`). It is a button, not a field: nothing is typed in the list header (G46).
- **WS-UI-02.2** Below it is a `tablist` named "Show" with four tabs in this order: All, Chats, Tickets, Ended. All, Chats and Tickets show a count (up to 999, then "999+"); Ended shows none. The choice survives a reload. The default is All.
- **WS-UI-02.3** "All" shows a "Chats" group then a "Tickets" group, each under a heading. "Chats" shows only chat rows, "Tickets" only ticket rows, "Ended" only ended chats.
- **WS-UI-02.4** The Chats group holds every chat that is waiting or with an agent and inside the agent's scope, whichever ticket list is chosen (assumption A1). Order: waiting chats, longest wait first; then the agent's own, longest-unanswered visitor message first; then colleagues', by agent name.
- **WS-UI-02.5** The Tickets group holds the tickets of the chosen list, 50 at a time, with a "Sort: {column}" control in its heading (WS-01's columns) and a "Show 50 more" button after the last row.
- **WS-UI-02.6** A chat row is 76 px high. Line 1: chat icon, the visitor's name (or "Visitor {number}"), time of the last message. Line 2: the chat label, one line of the last message, the unread count. The message is shown with no sender in front of it ("One moment while I check.", never "Sam: One moment while I check."): the label already names who has the chat, and beside "You" a "You:" reads twice (G54).
- **WS-UI-02.7** The chat label of a waiting chat is the waiting badge (`components.badge-waiting`): its dot, then "Waiting · {queue} · {wait}". Wait reads "under 1 min", "{n} min" or "{h} h {m} min" and is refreshed at least every 60 s. The label of a chat an agent has is not a badge: a 16 px person icon and the agent's first name, or "You", in `body-sm`. No other label exists, and a waiting chat is never drawn in the warning colours (`color-meaning`).
- **WS-UI-02.8** When a visitor has waited 2 minutes or more for the agent's reply, the warning badge (`components.badge-warning`) follows that agent's name: its dot, then "No reply · {n} min" (see 06). The row's accessible name says "no reply for {n} min".
- **WS-UI-02.9** An unread count shows only on the agent's own chats, at the end of line 2: the words "{n} unread" in `caption`, "99+ unread" above 99. It is not a badge and the name's weight does not change. It clears when the chat is open and its newest message is in view.
- **WS-UI-02.10** Each row is a link whose accessible name reads, in order: type, name or subject, label, unread count, time. Examples: "Chat, Nadia Rahman, Waiting, Support, 2 min, last message 10:40"; "Chat, Tom Baker, You, 3 unread messages, last message 10:42"; "Ticket 101, Refund for order 5521 not received, Maya Lindqvist, Email, Due in 40 min, updated 10:31".
- **WS-UI-02.11** Rows sit in a list (`role="list"`). The open one has `aria-current="true"`, the `accent` background, `selected-border` and a 3 px `primary` start bar. Where the list is the only region on screen (below 1,024 px: 01.9, 01.10) nothing is open, so no row has `aria-current` or that styling; on the way back the row that was opened gets focus and nothing else (G58). Enter opens a row; Up and Down move between rows while focus is on a row.
- **WS-UI-02.12** A status row, 40 px high, is always present between the tabs and the rows, with `role="status"`. At rest it reads "{n} chats waiting · longest wait {t}" or "No chats waiting".
- **WS-UI-02.13** While the pointer is over the rows or keyboard focus is inside them, new rows are not inserted. The status row changes to "{n} new chats", "{n} new tickets" or "{n} new chats and tickets" with a "Show" button. "Show" inserts them in order and moves focus to the first new row. When neither pointer nor focus is in the rows, new rows are inserted at once.
- **WS-UI-02.14** New arrivals are announced through one polite live region at most once every 10 seconds, as a count: "2 new chats waiting"; for tickets "1 new ticket". Focus does not move.
- **WS-UI-02.15** A label change (waiting to an agent's name, or one agent to another) appears in place within 2 seconds. The row keeps its position while pointer or focus is in the rows; the order is refreshed on "Show", on a filter change, or when both have left.
- **WS-UI-02.16** When a chat ends, its row leaves All and Chats within 2 seconds and is first under Ended. If the row had focus, focus moves to the next row (the previous one if it was last; the status row if none remain) and "Chat with {name} ended" is announced politely.
- **WS-UI-02.17** "Ended" lists ended chats newest first, 50 at a time with "Show 50 more". Line 2 of a row reads "{agent} · {reason}"; the reasons are "Ended by you", "Ended by {agent}", "Ended by visitor", "Ended after silence", "Visitor left", "Visitor left before an answer" and "Missed" (with "Nobody answered" in place of an agent).
- **WS-UI-02.18** Empty lists use the Empty state component. All: "No chats or tickets here" / "New chats and tickets that match “{list}” appear here on their own." Chats: "No chats here" / "New chats appear here as soon as a visitor writes." Tickets: "No tickets here" / "Tickets that match “{list}” appear here on their own." Ended: "No ended chats yet" / "Chats appear here after they end." Under Chats, Tickets and Ended the Empty state has one action, "Show all", which selects the All tab, and its first line is announced politely once (`state-empty-filter`); under All it has no action (`state-empty-first`).
- **WS-UI-02.19** First load: eight still skeleton rows (`state-loading-first`), the list has `aria-busy="true"`, the status row reads "Loading your inbox…" and that is announced politely once, counts read "–". A later refresh keeps the rows and shows "Updating…" in the status row (`state-loading-refresh`).
- **WS-UI-02.20** If the first load fails, the rows area shows an error alert bar with `role="alert"`: "We couldn’t load your inbox. Check your connection, then try again." and a "Try again" button. If a refresh fails, rows stay and the status row reads "Couldn’t update the list." with "Try again".
- **WS-UI-02.21** While the live connection is down, the status row takes `components.alert-warning` and reads "Reconnecting… List as of {time}". Rows stay. When it returns, the list is read again and the status row goes back to rest.
- **WS-UI-02.22** Names, subjects and previews are one line with an ellipsis; the full text is in the accessible name and a tooltip. A 60-character name or an unbroken URL does not widen the row.
- **WS-UI-02.23** The Chats group shows up to 50 chats, then "Show 50 more".
- **WS-UI-02.24** A row is drawn only from a list read made with the agent's own permissions, never from the content of a live event (ADR 0009 section 5).

### 03 Open chat

- **WS-UI-03.1** Above the open item, inside its region and as wide as it, is a `tablist` named "Open chats and tickets" (`comp-item-tabs`). It does not run over the customer panel (G42, D7). The agent's own open chats are pinned first, in the order accepted, with no close control. Tickets, colleagues' chats and ended chats the agent opens follow, each with a close control. An agent can keep up to 20 colleagues' chats open (ADR 0009 amendment); opening a twenty-first shows "Close a chat you are reading to open another." in the notice slot.
- **WS-UI-03.2** A chat tab shows a chat icon, the visitor's name (up to 140 px, then an ellipsis), the warning badge with "{n} min" when 06 applies, and the words "{n} unread". Its accessible name is "Chat, {name}, {n} unread messages, no reply for {n} min" (parts with nothing to say are left out). The open tab has the 3 px `primary` bar at its bottom edge and `aria-selected="true"` (`a11y-state-indicator`).
- **WS-UI-03.3** Tabs never shrink below their content. Tabs that do not fit move into a "+{n} more" menu button that shows how many hidden tabs have unread messages. The selected tab is always visible.
- **WS-UI-03.4** In the tab strip, Left and Right move focus, Home and End jump to the ends, Enter or Space opens the focused tab, Delete closes a closable tab. Moving focus does not open a tab.
- **WS-UI-03.5** Opening a chat from a row, a tab, an accepted offer or a link moves focus to the reply box if the chat is the agent's, otherwise to the chat's heading. Its unread count clears when the newest message is in view.
- **WS-UI-03.6** The chat header shows the visitor's name as its title in `ticket-subject` (one line, ellipsis; an `h2` beside the list and the `h1` when the open item is the only region, 01.15) and a row of labelled facts: With, Queue, Started, Visitor ("Online" with a filled dot, or "Lost connection" with a hollow dot), Tickets ("None yet", or a link per ticket). An ended chat shows Ended ("{time} · {reason}") in place of Visitor.
- **WS-UI-03.7** The header of the agent's own chat has "Create ticket", "End chat" and a menu button that shows the word "More" (accessible name "More actions") holding "Transfer". From 1,024 to 1,279 px and below 768 px, "End chat" is in the menu instead of the header (G45); below 768 px "Create ticket" is in the menu too (08.1). All are outline buttons; the only primary button on the card is "Send" (`comp-button-one-primary`).
- **WS-UI-03.8** The thread has `role="log"` and the name "Messages with {name}" (`a11y-thread`). Each message's accessible name starts with the sender and the time. Visitor messages use `components.message-customer`. Agent messages are on `card` with a border and a 32 px start indent. Internal notes use `components.internal-note`, show the words "Internal note" after a lock icon in their sender line (words, not a badge), and their accessible name starts "Internal note from" (`comp-internal-note`).
- **WS-UI-03.9** Events (an agent joined, a transfer, a ticket created, the chat ended, the visitor lost connection) are centred lines in `label` and `muted-foreground` in the thread, not messages.
- **WS-UI-03.10** Message text is shown exactly as typed, as text. Long words and URLs wrap inside the message; the thread never scrolls sideways.
- **WS-UI-03.11** The thread stays at the newest message. If the agent has scrolled up by more than 48 px, it does not move; a "{n} new messages" button appears at the bottom centre of the thread, and pressing it scrolls to the first unread message and puts focus on it.
- **WS-UI-03.12** A new message from the visitor in the open chat is announced politely as "{sender}: {first 120 characters}". The agent's own messages and typing are not announced.
- **WS-UI-03.13** "{first name} is typing…" shows as `label` text in a line reserved at the end of the thread, with no animation, and goes 5 seconds after typing stops.
- **WS-UI-03.14** When the visitor's connection drops, the Visitor fact reads "Lost connection" and the thread shows "{name} lost connection at {time}. The chat ends at {time + 10 min} if they do not come back." Both go when the visitor returns.
- **WS-UI-03.15** The composer has a mode switch (`tablist` "Message type": Reply, Internal note). In note mode the composer is on `note`, the text box is labelled "Internal note", the button reads "Add note" and a hint reads "{first name} does not see notes". After a note is added the mode returns to Reply.
- **WS-UI-03.16** Enter sends, Shift+Enter starts a new line. From 768 px the hint "Enter to send" (in note mode, 03.15's "{first name} does not see notes") is written at the end of the line that holds the mode switch, above the text box; it is one line and never wraps, it is never on the line of "Macros", "Articles", "Attach file" and "Send", and the text box is described by it (`aria-describedby`). In a colleague's chat, which has no mode switch, the hint is beside "Add note". Below 768 px the reply hint is not shown (G53). Send is disabled while the box is empty. The box grows from 2 to 8 lines, then scrolls. Unsent text is kept per chat when the agent switches tabs.
- **WS-UI-03.17** "Macros" and "Articles" place text in the box at the cursor, return focus to the box and send nothing. If a macro has ticket actions and the chat has no ticket, the notice slot shows "Ticket actions apply once this chat has a ticket". If the chat has more than one ticket, a menu asks which.
- **WS-UI-03.18** The agent's message shows, at the end of its sender line, "Sending…" with a clock icon, then "Sent" with a tick, or "Not sent" with a warning icon in `destructive` and a "Try again" button (`state-message-send`). A failure is announced assertively: "Message not sent. Try again." The message keeps its place and its text.
- **WS-UI-03.19** From 9,000 characters a counter "{n} / 10,000" shows. Over 10,000, Send is disabled, the box has `aria-invalid="true"` and the text below reads "Messages must be 10,000 characters or less".
- **WS-UI-03.20** A notice slot directly above the composer shows at most one alert bar, chosen in this order: connection (09), reminder (06), information. When a bar appears the thread gives up the height; the composer does not move.
- **WS-UI-03.21** When a chat ends, the composer is replaced by an information bar: "This chat ended at {time}. If {name} writes again, a new chat starts." The tab becomes closable.
- **WS-UI-03.22** While a chat loads for the first time, its card has `aria-busy="true"` and shows still skeleton blocks in the shape of the header (one title line, one line of facts) and three messages; "Loading chat" is announced politely once (`state-loading-first`). There is no spinner. If it fails, an error alert bar in the place of the thread reads "We couldn’t load this chat." with "Try again" (`state-error-load`). This state is specified in words and is not drawn.
- **WS-UI-03.23** With nothing open (from 1,024 px, where the list and the open item show together), the open item's card shows the Empty state "Nothing open" / "Choose a chat or ticket from the list to read and reply.", and the customer panel is not drawn: the open item takes its width (G49). If the list itself is empty, loading or failed to load, the card shows only the words "Nothing open", with no icon and no instruction, so one screen never carries two empty states.
- **WS-UI-03.24** The composer is never covered: below 768 px it sits above the on-screen keyboard, and a focused element is never hidden behind it (the thread scrolls it into view).
- **WS-UI-03.25** Below 768 px the "Your chats" strip on the list screen is one line that never scrolls sideways and never cuts a tab off (`a11y-reflow`). If all of the agent's own chats fit as whole tabs (03.2) after the words "Your chats", they are shown as tabs. If they do not all fit, no tab is shown: after the words is one menu button that reads "{count} open" and, when any of those chats has unread messages, "{n} unread" (a number of chats, as on "+{n} more"), then a down arrow. It opens the same menu as "+{n} more" (03.3), listing every one of her chats with its "No reply" badge and its unread words; choosing one opens that chat. The button has `aria-haspopup="menu"` and `aria-expanded`, its accessible name is the words "Your chats" followed by its own text, and it is at least 44 px high. Reason and measurements: G57.

### 04 Customer panel and the suggested match

- **WS-UI-04.1** The panel is an `aside` named "Customer details", 300 px wide, made of cards that sit on `background` one 16 px gap apart; the panel has no surface of its own (`color-surfaces-workspace`). The cards: "Visitor" (or "Customer" once linked), "Earlier chats", "Tickets", and "Tickets from this chat" when there are any. Each heading is `card-heading`.
- **WS-UI-04.2** The first card shows Name (or "Visitor {number}"), Email (followed by "(typed in chat)" until the chat is linked), Phone if known, and "On page" with the address of the page the visitor is on, as text that wraps. The address breaks after a "/" before it breaks inside a word (a break opportunity after each "/"), so a short last part is never left as one letter on a line of its own (G55). For an ended chat the label is "Last page".
- **WS-UI-04.3** With no email, the card reads "No email yet. This chat can’t continue by email." and offers "Add details".
- **WS-UI-04.4** "Edit details" or "Add details" opens a form inside the card: Name and Email with labels above, "Save" and "Cancel". What the visitor already gave is filled in. An invalid email shows "Enter a valid email" under the field with `aria-invalid`. After saving, focus returns to "Edit details" and "Details saved" is announced politely.
- **WS-UI-04.5** When the email belongs to an existing customer of this workspace, a prompt in the colours of `components.alert-info` (neutral; G47) sits in the Visitor card with `role="group"` and the name "Suggested customer": "This email belongs to {name}. Link?", a primary "Link" button and an outline "Not the same person" button. It is announced politely once; focus does not move.
- **WS-UI-04.6** "Link": the button is busy until done (`state-loading-action`), then reads "Linked" with a tick (`components.button-done`, `comp-completed-action`); the prompt then gives way to the card's heading "Customer" (there is no "Linked to customer" badge), the Tickets card fills, focus moves to the card's heading and "Linked to {name}" is announced. "Not the same person" removes the prompt for this chat and moves focus to "Edit details".
- **WS-UI-04.7** If a colleague links the chat first, the prompt is replaced by the linked state without moving focus.
- **WS-UI-04.8** "Earlier chats" shows "{n} earlier chats from this browser" and a list (date as a link, first line). A link opens that chat in a closable tab, where it can be linked. Once linked, the customer's earlier chats are listed. Five show, then an "All earlier chats" link. With none: "No earlier chats."
- **WS-UI-04.9** "Tickets" reads "Link this chat to a customer to see their tickets." until linked; then "{n} open · {n} solved" and the five most recent (number as a link, subject).
- **WS-UI-04.10** Below 1,280 px the panel opens from the "Customer" button as a side sheet (`comp-side-sheet`: `sizes.side-sheet`, 480 px, from the end edge; full width below 768 px). The sheet's title is "Customer details". Esc closes it and focus returns to the button. If a suggested match exists while the panel is closed, an alert bar under the chat header reads "This email belongs to {name}. Link?" with a "Review" button that opens the sheet with focus on the prompt.
- **WS-UI-04.11** While loading, each card shows three static skeleton lines. If it fails, the card reads "We couldn’t load customer details." with "Try again"; the chat stays usable.
- **WS-UI-04.12** While the chat is open and its email is not verified, the first card shows the standing line "Not verified: don’t share account details" in `body-sm` directly under its heading, and the Tickets card shows the same line above the customer's ticket list, whether the chat is linked or only has a suggested match (ADR 0016 R13; G0 R5). The line goes when the email is verified or the chat ends. It is text, not an alert bar, and is not announced on its own: it is read in order with the card.

### 05 Chat offer and alerts

- **WS-UI-05.1** An offer shows as a bar that floats over the top of the list's rows (from 768 px) or under the screen header (below 768 px, on any screen). It has `role="region"` and the name "Chat offer". It does not take focus and does not move any row.
- **WS-UI-05.2** It shows: "New chat · {queue}"; the visitor's name or "Visitor {number}"; the first message, two lines at most; "Accept" (primary) and "Decline" (outline); and "Offer ends in {n} s", which counts down each second and is not a live region.
- **WS-UI-05.3** When it appears, one announcement is made: "New chat offered from {name} in {queue}. 30 seconds to accept." (polite, as PRD WS-06 says; see open question Q1).
- **WS-UI-05.4** Alt+Shift+A accepts and Alt+Shift+D declines from anywhere in the app, including inside a text box. In Tab order the bar follows the status row.
- **WS-UI-05.5** After "Accept" both buttons are busy and the first reads "Accepting…". On success the bar closes, the chat opens as a pinned tab and focus moves to its reply box.
- **WS-UI-05.6** If a colleague's acceptance won, the bar reads "This chat was taken" for 4 seconds and closes; it is announced politely; focus returns to where it was before the bar was used.
- **WS-UI-05.7** "Decline" closes the bar at once. When the 30 seconds end it reads "The offer ended" for 4 seconds. If the visitor left it reads "The visitor left before the chat started" for 4 seconds.
- **WS-UI-05.8** Withdrawn on 18 Dec 2026. An agent holds one offer at a time (ADR 0015 item 2, accepted at G0), so the bar never shows "+{n} more offered". The ID is not reused.
- **WS-UI-05.9** The bar is drawn from the agent's open offers as read from the server, and the seconds left come from the offer's end time (ADR 0012 section 9). After a reconnect it is redrawn from a new read.
- **WS-UI-05.10** The offer bar is the in-app notification for "a chat is routed" (WS-06) and appears within 2 seconds.
- **WS-UI-05.11** Sound and browser notification: not specified until D4 is answered.
- **WS-UI-05.12** While the offer bar shows, the rows area has top scroll padding equal to the bar's height, so a row that receives focus is never wholly under the bar.

### 06 Agent reminder

- **WS-UI-06.1** When a visitor's message in the agent's chat has had no reply for 2 minutes, a warning alert bar (`components.alert-warning`; amber is the colour of a running clock, decision 27) with a clock icon shows in the notice slot: "{name} is waiting for your reply" followed by " · {n} min". It has `role="status"`, no dismiss control, and stays until the agent sends a reply (a note does not count).
- **WS-UI-06.2** If the waiting chat is not the one open, the bar shows in the notice slot of whatever is open (chat or ticket) with an "Open chat" button that opens it and puts focus in its reply box.
- **WS-UI-06.3** If several are waiting, the bar names the one that has waited longest and adds a "{n} more waiting" button that opens the next. Alt+Shift+N opens the longest-waiting chat from anywhere.
- **WS-UI-06.4** The chat's tab and list row show the warning badge of 03.2 and 02.8 for as long as the bar does. The badge never uses the word "Waiting", which belongs to a chat no agent has yet (G41).
- **WS-UI-06.5** "{name} is waiting for your reply" is announced politely once when it starts, not each minute.
- **WS-UI-06.6** The reminder ends nothing, makes no sound and does not move focus.

### 07 A colleague's chat

- **WS-UI-07.1** A chat another agent has opens in a closable tab. Its thread updates as messages arrive, and the typing line shows.
- **WS-UI-07.2** The notice slot shows an information bar with an eye icon and `role="status"`: "{agent} has this chat." then "You can read it and add internal notes." It is announced politely when the chat opens.
- **WS-UI-07.3** The composer takes notes only: no mode switch, `note` colours, a text box labelled "Internal note", an "Add note" button and the hint "{first name} does not see notes". No control on the screen sends a message to the visitor, enabled or disabled.
- **WS-UI-07.4** The header shows "Create ticket" only: no "End chat", no "Transfer".
- **WS-UI-07.5** A waiting chat opens the same way; its bar reads "Waiting in {queue} for {wait}. It will be offered to the next available agent." (assumption A4).
- **WS-UI-07.6** If the agent accepts an offer for a chat they are reading, the tab becomes pinned, the full composer replaces the note box, "You have this chat now" is announced and focus moves to the reply box.

### 08 "Create ticket" entry point

- **WS-UI-08.1** "Create ticket" is an outline button in the header of every chat the agent can open (assumption A3). Below 768 px it is the first item of the "More" menu.
- **WS-UI-08.2** It opens the Create ticket dialog (CHT-11; not in this package) with the visitor's name and email already filled.
- **WS-UI-08.3** After a ticket is created: the thread shows "{agent} created ticket #{n} from this chat · {time}"; the header fact Tickets lists it as a link; the panel shows it under "Tickets from this chat"; "Ticket {n} created" is announced politely; focus returns to "Create ticket"; the composer is unchanged.
- **WS-UI-08.4** "Create ticket" stays enabled after a ticket exists.
- **WS-UI-08.5** A ticket link opens the ticket as a closable tab.

### 09 Connection

- **WS-UI-09.1** When the live connection is lost: the status row changes (02.21); the notice slot of an open chat shows a warning alert bar (`state-connection-lost`) "Reconnecting… Messages you send will go when the connection is back."; and "Connection lost. Reconnecting." is announced assertively once.
- **WS-UI-09.2** While it is down the composer stays enabled; messages show "Sending…" and, after the retries of ADR 0010 section 6 are used up, "Not sent" with "Try again" (`state-message-send`).
- **WS-UI-09.3** When the connection returns, both bars go and "Connection is back." is announced politely.
- **WS-UI-09.4** Leaving the page with a message still "Sending…" or "Not sent" triggers the browser's own leave-page question.

## 6. State matrix

Cells name what shows, the component, the copy key and the announcement. "—" means the state cannot occur there.

| State | Inbox list | Open chat | Customer panel | Offer bar |
| --- | --- | --- | --- | --- |
| Default, with data | Groups and rows (02.3 to 02.11); status row `inbox.status.waiting` | Thread, composer (03.6 to 03.16) | Cards (04.1, 04.2) | Hidden |
| First-time empty | Empty state `inbox.empty.all.*`; if chat not installed `inbox.setup.*` (01.12) | Empty state `chat.none.*` | Not drawn | Hidden |
| Empty because of a filter (`state-empty-filter`) | Empty state `inbox.empty.chats.*`, `.tickets.*`, `.ended.*` with the action `inbox.empty.showAll`; the first line is announced politely once | Unchanged | Unchanged | Unchanged |
| Loading, first (`state-loading-first`) | 8 skeleton rows, `aria-busy`; `inbox.status.loading`, announced politely once | Skeleton blocks, `aria-busy`; `chat.loading` announced politely once (03.22) | 3 skeleton lines per card | — |
| Loading, refresh | Rows stay; `inbox.status.updating` | Thread stays | Cards stay | — |
| Error, can retry | Alert bar (error) `inbox.error.load` + `common.tryAgain`; `role="alert"` | Alert bar (error) `chat.error.load`; a failed message: `chat.send.failed` + `common.tryAgain`, assertive `chat.send.failedAnnounce` | In the card: `customer.error.load` | Accept failed: bar reads `chat.offer.failed` "Couldn’t accept. Try again" with Accept enabled while time remains |
| Error, permanent | `inbox.error.load` stays until fixed | `chat.denied.*` (01.11) | — | — |
| Reconnecting | Status row (warning) `inbox.status.reconnecting`; rows stay, marked "as of" | Alert bar (warning) `chat.connection.reconnecting`; assertive `chat.connection.lost`, then polite `chat.connection.back` | Cards stay | Stays until re-read (05.9) |
| Permission denied | Rows outside scope never exist (02.24) | `chat.denied.*` | Not drawn | Never offered |
| Many items | Counts "999+"; rail "99+"; 50 rows then `inbox.more`; `inbox.status.new*` + `inbox.status.show` | Tabs overflow into `chat.tabs.more` (03.3); below 768 px "Your chats" becomes `chat.tabs.open` (03.25) | Earlier chats: 5, then "All earlier chats" link | One offer at a time (05.8 withdrawn) |
| Long content | One line, ellipsis, full text in name and tooltip (02.22) | Wraps anywhere (03.10); name ellipsis in header and tab | Values wrap anywhere | Name one line; message 2 lines |
| Slow send | — | `chat.send.sending` on the message | "Link" and "Save" show busy | `chat.offer.accepting` |
| Failed send | — | `chat.send.failed`, `common.tryAgain` | Form stays open with `customer.error.save` | See error row |
| Concurrent change | Label changes in place (02.15); ended row removed, polite `inbox.announce.ended` (02.16) | Chat ended: `chat.ended.bar` (03.21); taken over by accept (07.6) | Linked by a colleague (04.7) | `chat.offer.taken` (05.6) |
| Product not enabled | `inbox.setup.admin` / `inbox.setup.agent` under Chats | — | — | — |

## 7. Interaction

### Keyboard map

| Key | Action | Works | Conflicts checked |
| --- | --- | --- | --- |
| Tab / Shift+Tab | Next and previous control, in visual order: skip links, rail, list header, tabs, status row, offer bar, rows, tab strip, chat header, thread, notice slot, composer, panel | Everywhere | none |
| Ctrl K | Focus search | Everywhere | existing shortcut, kept |
| Up / Down | Previous and next row | Focus on a row | none; not captured elsewhere |
| Left / Right, Home / End | Move between tabs | Filter tabs, tab strip, composer mode | standard tab pattern |
| Enter | Open the focused row or tab; in the reply box, send | Rows, tabs, reply box | in the reply box Enter does not insert a line |
| Shift+Enter | New line | Reply box | none |
| Delete | Close the focused closable tab | Tab strip | none |
| Alt+Shift+A | Accept the offer | Everywhere, including text boxes | assumption A8 |
| Alt+Shift+D | Decline the offer | Everywhere | assumption A8 |
| Alt+Shift+N | Open my chat that has waited longest for a reply | Everywhere | assumption A8 |
| Esc | Close the open menu, tooltip or side sheet; never clears the reply box | Menus, tooltips, sheet | none |

No shortcut is a single character (WCAG 2.1.4). There is no keyboard trap (2.1.2).

### Where focus goes

| After | Focus lands on |
| --- | --- |
| Opening my chat (row, tab, link, Alt+Shift+N) | Its reply box |
| Opening a colleague's, waiting or ended chat | The chat's title (its heading, 01.15) |
| "Back to inbox" (below 1,024 px) | The row that was opened |
| Accepting an offer | The new chat's reply box |
| Declining, or the offer ending while focus was on it | Where focus was before the bar was used; the status row if unknown |
| "Show" on the status row | The first new row |
| The focused row is removed | The next row; else the previous; else the status row |
| Closing a tab | The tab before it; its content does not open until Enter |
| Closing the customer side sheet | The "Customer" button |
| "Link" | The customer card's heading |
| "Not the same person"; saving details | "Edit details" |
| A ticket is created | The "Create ticket" button |
| Sending a message | Stays in the reply box |
| "{n} new messages" | The first unread message |

### Live regions

| Event | Politeness | Text | Limit |
| --- | --- | --- | --- |
| New waiting chats, new tickets | polite | "2 new chats waiting", "1 new ticket" | once per 10 s, as a count |
| Chat offered | polite (PRD WS-06; Q1 asks for assertive) | "New chat offered from {name} in {queue}. 30 seconds to accept." | once per offer |
| Offer taken or ended | polite | "This chat was taken" / "The offer ended" | once |
| New visitor message in the open chat | polite | "{sender}: {first 120 characters}" | per message |
| Typing | not announced | | |
| Reminder | polite | "{name} is waiting for your reply" | once per waiting spell |
| Message not sent | assertive | "Message not sent. Try again." | per failure |
| Connection lost / back | assertive / polite | "Connection lost. Reconnecting." / "Connection is back." | once each |
| Chat ended (focused row or open chat) | polite | "Chat with {name} ended" | once |
| Linked, details saved, ticket created, status changed | polite | "Linked to {name}", "Details saved", "Ticket {n} created", "Your status is now {status}" | once |
| Colleague's chat opened | polite | "{agent} has this chat. You can read it and add internal notes." | on open |

### Motion

Only opacity, 150 ms ease-out, for the offer bar, menus, tooltips and the side sheet (the sheet may
also translate). Nothing pulses, blinks or bounces. The countdown and wait times are text that
changes. With reduced motion, changes are instant.

## 8. Accessibility

Target: WCAG 2.2 AA. **I cannot run a screen reader or axe here; everything below is the intended
behaviour, for test-engineer to verify. Nothing in this section is claimed as tested.**

| Criterion | How the design meets it | Design IDs |
| --- | --- | --- |
| 1.3.1, 4.1.2 Structure, name, role, value | Landmarks `nav`, `main`, `aside`; lists; `tablist`; `log`; every control has a name from an i18n key | 01.2, 02.10, 03.8, section 10 |
| 1.4.1 Use of colour | Every badge is a dot and words, and the dot is decoration (`aria-hidden`); an unread count is words; selected also has a bar and `aria-current`; status has a word | 02.7, 02.9, 02.11, 01.6 |
| 1.4.3, 1.4.11 Contrast | Token pairs only; ratios computed below | table below |
| 1.4.10, 1.4.12 Reflow, text spacing | Below-768 layout at 320 px; rows grow with text spacing (min-height, not fixed, in the build) | 01.14 |
| 1.4.13 Content on hover or focus | Tooltips can be hovered, dismissed with Esc, and never hold the only copy of anything | 01.2, 02.22 |
| 2.1.1, 2.1.2, 2.1.4 Keyboard | Keyboard map above; Esc leaves every menu and sheet; no single-character shortcut | section 7 |
| 2.2.1 Timing adjustable | The 30 s offer is a real-time event (exception); nothing else times out | 05.2 |
| 2.4.1 Bypass blocks | Three skip links | 01.13 |
| 2.4.3, 2.4.7 Focus order and visibility | Order in the keyboard map; 2 px `ring` outline with 2 px offset on every control | section 7 |
| 2.4.11 Focus not obscured | The offer bar overlays rows: the rows area uses scroll padding equal to the bar's height while it shows; the composer never covers a focused message | 05.12, 03.24 |
| 2.5.7 Dragging | Nothing is dragged | |
| 2.5.8 Target size | 24 px minimum everywhere (text buttons have a 24 px minimum height); 44 px for the rail, the bottom bar and every control below 768 px | measurements |
| 3.2.1, 3.2.2 On focus, on input | Focusing a tab does not open it; nothing moves focus by itself except the cases in the focus table | 03.4 |
| 3.3.1, 3.3.3 Errors | Errors say what happened and what to do; inline, with `aria-invalid` | 03.19, 04.4 |
| 3.3.7 Redundant entry | What the visitor gave is prefilled in the details form and the ticket dialog | 04.4, 08.2 |
| 4.1.3 Status messages | Live regions table | section 7 |

Computed contrast (script: relative luminance per WCAG, from DESIGN.md's hex values):

| Foreground | Background | Ratio | Needs | Used for |
| --- | --- | --- | --- | --- |
| foreground #0F172A | card #FFFFFF | 17.85:1 | 4.5 | Text on cards |
| foreground | muted #F8FAFC | 17.06:1 | 4.5 | Visitor message |
| foreground | accent #ECFDF5 | 16.95:1 | 4.5 | Selected row, offer text |
| foreground | note #FFFBEB | 17.22:1 | 4.5 | Note text |
| muted-foreground #475569 | card | 7.58:1 | 4.5 | Secondary text |
| muted-foreground | background | 6.92:1 | 4.5 | Tab labels |
| muted-foreground | muted | 7.24:1 | 4.5 | Status row |
| muted-foreground | accent | 7.19:1 | 4.5 | Preview on selected row |
| muted-foreground | note | 7.31:1 | 4.5 | Hint in note box |
| primary #047857 | card | 5.48:1 | 4.5 | Links, focus ring, selected bar |
| primary-foreground #FFFFFF | primary | 5.48:1 | 4.5 | Send, Accept, Link, Add note |
| accent-foreground #065F46 | accent | 7.29:1 | 4.5 | Offer heading, open item tab, current rail icon |
| warning-foreground #92400E | warning #FEF3C7 | 6.37:1 | 4.5 | "No reply" and "Due in" badges, reminder, reconnecting |
| waiting-foreground #701A75 | waiting #FAE8FF | 8.62:1 | 4.5 | "Waiting" badge |
| waiting-dot #7E2998 | waiting | 6.79:1 | 3 | Dot of the "Waiting" badge |
| warning-dot #D76F04 | warning | 3.06:1 | 3 | Dot of the "No reply" and "Due in" badges |
| destructive | danger-soft | 5.30:1 | 3 | Dot of the "Overdue" badge |
| danger-soft-foreground #991B1B | danger-soft #FEE2E2 | 6.80:1 | 4.5 | Error bar, Overdue |
| destructive #B91C1C | card | 6.47:1 | 4.5 | "Not sent" |
| input #7F8DA3 | card | 3.36:1 | 3 | Field and outline borders, hollow dot; the outline of the selected filter tab against its own fill |
| input | background | 3.07:1 | 3 | The outline of the selected filter tab against the track |
| primary | accent | 5.21:1 | 3 | Selected bar on a selected row |
| primary | background | 5.01:1 | 3 | Focus ring on the canvas |
| selected-border #A7F3D0 | card | 1.28:1 | 3 | **Fails alone**; the 3 px `primary` bar carries the state (`a11y-state-indicator`) |
| accent | card | 1.05:1 | 3 | **Fails alone**; same |

The selected filter tab is `card` on the `background` track (1.10:1), so its mark is the 1 px
outline in `input` of `components.tabs`: 3.36:1 against the tab's own fill and 3.07:1 against the
track (`a11y-state-indicator`). The closest pair on these screens to its floor is `warning-dot` on
`warning`, 3.06:1 against a floor of 3. All ratios above were recomputed by script from the hex
values in DESIGN.md's front matter on 18 Dec 2026 and agree with its contrast table (`color-pairs`).

### Screen-reader walk-through (script for test-engineer; not run)

1. Page loads. Title: "(2) Inbox · Helpdesk". First Tab: "Skip to list, link".
2. Rail: "Main, navigation. Inbox, 2 chats with unread messages, current page, link." … "Aisha Khan, your status: Online. Change status, menu button."
3. List: "Heading level 1. List: Unassigned in my group. Change list, menu button." "New ticket, button." "Search chats, tickets and customers, button." "Show, tab list. All, 16, tab, selected, 1 of 4."
4. Status: "2 chats waiting, longest wait 2 min."
5. Rows: "Chats, heading level 2." "Chat, Nadia Rahman, Waiting, Support, 2 min, last message 10:40, link." "Chat, Tom Baker, You, 3 unread messages, last message 10:42, link, current."
6. A chat arrives while she reads row 3: after at most 10 s, "1 new chat waiting". Focus stays on row 3.
7. Enter on Tom's row: focus is in "Reply to Tom Baker, edit, multi-line". Tom's unread count is gone from the row and tab.
8. Tom writes: "Tom Baker: 5521. My email is tom@example.com if you need it."
9. The panel prompt appears: "This email belongs to Tom Baker. Link?" Focus stays in the reply box.
10. An offer arrives: "New chat offered from Nadia Rahman in Support. 30 seconds to accept." She presses Alt+Shift+A; focus is in "Reply to Nadia Rahman".
11. Two minutes later: "Tom Baker is waiting for your reply." Alt+Shift+N; focus is in "Reply to Tom Baker".
12. She opens Oliver's row (Lee's chat): "Oliver Grant, heading level 2." then "Lee has this chat. You can read it and add internal notes." Tab reaches "Internal note, edit" and "Add note, button"; there is no Send button.
13. The connection drops: "Connection lost. Reconnecting." It returns: "Connection is back."

## 9. Copy table

Frontend-dev adds these keys to `packages/i18n`; the designer names them. Sentence case. Maximum
length is for the English text. Strings fixed by PRD Gherkin are marked **PRD**.

| Key | English | Where | Variables | Max |
| --- | --- | --- | --- | --- |
| `shell.nav.label` | Main | Rail and bottom bar name | | 20 |
| `shell.nav.inbox` / `.customers` / `.knowledgeBase` / `.reports` / `.settings` / `.notifications` / `.more` | Inbox / Customers / Knowledge base / Reports / Settings / Notifications / More | Rail tooltips and names; bottom bar labels | | 14 |
| `shell.nav.inboxUnread` | Inbox, {count, plural, one {# chat with unread messages} other {# chats with unread messages}} | Inbox item's accessible name | count | 60 |
| `shell.status.button` | {name}, your status: {status}. Change status | Status control name | name, status | 80 |
| `shell.status.online` / `.away` / `.offline` | Online / Away / Offline | Status word, menu | | 8 |
| `shell.status.onlineHelp` / `.awayHelp` / `.offlineHelp` | You can be offered new chats / No new chats. Your open chats stay with you / No new chats. Your open chats stay with you | Menu, one line each | | 50 |
| `shell.status.changed` | Your status is now {status} | Announcement | status | 40 |
| `shell.skip.list` / `.open` / `.reply` | Skip to list / Skip to open chat or ticket / Skip to reply box | Skip links | | 30 |
| `inbox.list.picker` | List: {list}. Change list | List picker name | list | 80 |
| `inbox.newTicket` | New ticket | Button | | 12 |
| `inbox.search.label` / `.word` | Search chats, tickets and customers / Search | Search button: accessible name / visible word | | 40 |
| `inbox.show.label` | Show | Filter tabs name | | 10 |
| `inbox.show.all` / `.chats` / `.tickets` / `.ended` | All / Chats / Tickets / Ended (**PRD**) | Filter tabs | | 8 |
| `inbox.group.chats` / `.tickets` | Chats / Tickets | Group headings | | 10 |
| `inbox.sort` | Sort: {column} | Tickets heading | column | 24 |
| `inbox.status.waiting` | {count, plural, one {# chat waiting} other {# chats waiting}} · longest wait {wait} | Status row | count, wait | 44 |
| `inbox.status.noneWaiting` | No chats waiting | Status row | | 20 |
| `inbox.status.newChats` | {count, plural, one {# new chat} other {# new chats}} | Status row | count | 16 |
| `inbox.status.newTickets` | {count, plural, one {# new ticket} other {# new tickets}} (**PRD** "1 new ticket") | Status row, announcement | count | 16 |
| `inbox.status.newBoth` | {count} new chats and tickets | Status row | count | 28 |
| `inbox.status.show` | Show | Status row button | | 6 |
| `inbox.status.loading` / `.updating` | Loading your inbox… / Updating… | Status row | | 24 |
| `inbox.status.reconnecting` | Reconnecting… List as of {time} (**PRD** "Reconnecting") | Status row | time | 36 |
| `inbox.status.refreshFailed` | Couldn’t update the list. | Status row | | 28 |
| `inbox.announce.newWaiting` | {count, plural, one {# new chat waiting} other {# new chats waiting}} | Announcement | count | 24 |
| `inbox.announce.ended` | Chat with {name} ended | Announcement | name | 80 |
| `inbox.row.chat` | Chat, {name}, {label}, {unread}, last message {time} | Row accessible name | name, label, unread, time | — |
| `inbox.row.ticket` | Ticket {number}, {subject}, {requester}, {channel}, {sla}, updated {time} | Row accessible name | as named | — |
| `inbox.label.waiting` | Waiting · {queue} · {wait} (**PRD** "Waiting") | Chat label | queue, wait | 40 |
| `inbox.label.you` | You | Chat label | | 4 |
| `inbox.label.noReply` / `.noReplyName` | No reply · {wait} / no reply for {wait} | Warning badge after the agent's name on a row / the same in the row's accessible name | wait | 24 |
| `inbox.wait.underMinute` / `.minutes` / `.hours` | under 1 min / {n} min / {h} h {m} min | Wait times | n, h, m | 12 |
| `inbox.unread` | {count, plural, one {# unread message} other {# unread messages}} | Accessible names | count | 22 |
| `inbox.unreadShort` | {count} unread | The words on a row and a tab; `count` is the number, or "99+" above 99 | count | 12 |
| `chat.visitor.unnamed` | Visitor {number} | Everywhere a name shows | number | 14 |
| `inbox.empty.all.title` / `.body` | No chats or tickets here / New chats and tickets that match “{list}” appear here on their own. | Empty state | list | 90 |
| `inbox.empty.chats.title` / `.body` | No chats here / New chats appear here as soon as a visitor writes. | Empty state | | 60 |
| `inbox.empty.tickets.title` / `.body` | No tickets here (**PRD**) / Tickets that match “{list}” appear here on their own. | Empty state | list | 80 |
| `inbox.empty.ended.title` / `.body` | No ended chats yet / Chats appear here after they end. | Empty state | | 40 |
| `inbox.empty.showAll` | Show all | The one action of an empty Chats, Tickets or Ended filter | | 10 |
| `inbox.setup.admin` / `.adminAction` / `.agent` | Chat is not on your website yet. / Set up chat / Ask an admin to add chat to your website. | Chats empty state | | 50 |
| `inbox.error.load` | We couldn’t load your inbox. Check your connection, then try again. | Alert bar | | 80 |
| `common.tryAgain` | Try again | Buttons | | 10 |
| `inbox.more` | Show 50 more | After the last row | | 14 |
| `inbox.ended.byYou` / `.byAgent` / `.byVisitor` / `.silence` / `.left` / `.leftUnanswered` / `.missed` / `.nobody` | Ended by you / Ended by {agent} / Ended by visitor / Ended after silence / Visitor left / Visitor left before an answer / Missed / Nobody answered | Ended rows, header fact | agent | 30 |
| `chat.tabs.label` / `.yours` | Open chats and tickets / Your chats | Tab strip name; label at 375 | | 24 |
| `chat.tab.name` | Chat, {name} | Tab accessible name (with `inbox.unread`, `chat.tab.noReply`) | name | — |
| `chat.tab.noReply` | no reply for {wait} | Tab accessible name; the tab's badge shows `{wait}` alone | wait | 36 |
| `chat.tabs.limit` | Close a chat you are reading to open another. | Notice slot, at the 20-chat limit (03.1) | | 50 |
| `chat.tabs.more` | +{count} more | Overflow button | count | 10 |
| `chat.tabs.open` | {count} open | Menu button after "Your chats" below 768 px, when the tabs do not all fit (03.25); followed by the same "{n} unread" words as the overflow button | count | 10 |
| `chat.header.with` / `.queue` / `.started` / `.visitor` / `.tickets` / `.ended` | With / Queue / Started / Visitor / Tickets / Ended | Fact labels | | 8 |
| `chat.header.noTickets` | None yet | Tickets fact | | 10 |
| `chat.visitor.online` / `.lost` | Online / Lost connection | Visitor fact | | 16 |
| `chat.action.createTicket` / `.endChat` / `.transfer` / `.customer` | Create ticket / End chat / Transfer / Customer | Header | | 14 |
| `chat.action.more` / `.moreWord` | More actions / More | Menu button: accessible name / visible word | | 14 |
| `chat.back` / `.backUnread` / `.backWord` | Back to inbox / Back to inbox, {count, plural, one {# unread chat} other {# unread chats}} / Inbox | Back control: visible words from 768 to 1,023 px and accessible name at every width / accessible name with a count / visible word below 768 px | count | 40 |
| `chat.thread.label` | Messages with {name} | Thread name | name | — |
| `chat.message.name` / `chat.note.name` | {sender}, {time} / Internal note from {sender}, {time} | Message accessible names | sender, time | — |
| `chat.note.label` | Internal note | The words on a note, the mode tab, the note box's label | | 14 |
| `chat.notice.joined` / `.ticketCreated` / `.ended` | {agent} joined the chat · {time} / {agent} created ticket #{number} from this chat · {time} / {who} ended the chat · {time} | Thread notices ("You" for self) | as named | 60 |
| `chat.notice.lost` | {name} lost connection at {time}. The chat ends at {endTime} if they do not come back. | Thread notice | name, time, endTime | 100 |
| `chat.typing` | {name} is typing… | Thread | name | 40 |
| `chat.newMessages` | {count, plural, one {# new message} other {# new messages}} | Button in thread | count | 18 |
| `chat.announce.message` | {sender}: {text} | Announcement | sender, text (120) | — |
| `chat.composer.mode` / `.reply` | Message type / Reply | Mode switch | | 12 |
| `chat.composer.replyLabel` / `.replyPlaceholder` | Reply to {name} / Reply to {firstName}… | Reply box | name | 40 |
| `chat.composer.notePlaceholder` / `.noteHint` | Add an internal note. Only agents see it. / {firstName} does not see notes | Note box | firstName | 44 |
| `chat.composer.send` / `.addNote` / `.hint` | Send / Add note / Enter to send | Composer | | 14 |
| `chat.composer.macros` / `.articles` / `.attach` | Macros / Articles / Attach file | Composer tools from 768 px | | 12 |
| `chat.composer.add` / `.addLabel` | Add / Add a macro, an article or a file | Composer menu button below 768 px: visible word / accessible name | | 40 |
| `chat.composer.counter` | {count} / 10,000 | Composer | count | 16 |
| `chat.composer.tooLong` | Messages must be 10,000 characters or less (**PRD**) | Under the box | | 44 |
| `chat.macro.ticketActions` | Ticket actions apply once this chat has a ticket (**PRD**) | Notice slot | | 50 |
| `chat.send.sending` / `.sent` / `.failed` | Sending… / Sent / Not sent | Message. The button on a failed message is `common.tryAgain` | | 10 |
| `chat.send.failedAnnounce` | Message not sent. Try again. | Announcement | | 30 |
| `chat.connection.reconnecting` | Reconnecting… Messages you send will go when the connection is back. | Notice slot | | 70 |
| `chat.connection.lost` / `.back` | Connection lost. Reconnecting. / Connection is back. | Announcements | | 30 |
| `chat.ended.bar` | This chat ended at {time}. If {name} writes again, a new chat starts. | Notice slot | time, name | 100 |
| `chat.readonly.title` / `.help` | {agent} has this chat. (**PRD** "Lee has this chat") / You can read it and add internal notes. | Notice slot | agent | 50 |
| `chat.readonly.waiting` | Waiting in {queue} for {wait}. It will be offered to the next available agent. | Notice slot | queue, wait | 90 |
| `chat.readonly.nowYours` | You have this chat now | Announcement | | 24 |
| `chat.none.title` / `.body` | Nothing open / Choose a chat or ticket from the list to read and reply. | Empty state | | 60 |
| `chat.denied.title` / `.body` / `.back` | You can’t open this chat / It may be outside your groups or no longer exist. / Back to inbox | Chat area | | 50 |
| `chat.loading` / `chat.error.load` | Loading chat / We couldn’t load this chat. | Announcement while the skeleton shows / error alert bar | | 28 |
| `chat.offer.region` | Chat offer | Bar name | | 12 |
| `chat.offer.heading` | New chat · {queue} | Bar heading | queue | 36 |
| `chat.offer.accept` / `.decline` / `.accepting` | Accept / Decline / Accepting… | Buttons | | 12 |
| `chat.offer.endsIn` | Offer ends in {seconds} s | Bar | seconds | 22 |
| `chat.offer.announce` | New chat offered from {name} in {queue}. 30 seconds to accept. | Announcement | name, queue | — |
| `chat.offer.taken` | This chat was taken (**PRD**) | Bar | | 20 |
| `chat.offer.ended` / `.visitorLeft` / `.failed` | The offer ended / The visitor left before the chat started / Couldn’t accept. Try again | Bar | | 44 |
| `chat.reminder.bar` | {name} is waiting for your reply (**PRD**) | Notice slot, announcement | name | — |
| `chat.reminder.open` / `.more` | Open chat / {count} more waiting | Bar buttons | count | 18 |
| `customer.panel.label` | Customer details | Panel name | | 20 |
| `customer.heading.visitor` / `.customer` | Visitor / Customer | Card heading | | 10 |
| `customer.field.name` / `.email` / `.phone` / `.onPage` / `.lastPage` | Name / Email / Phone / On page / Last page | Field labels | | 10 |
| `customer.email.typed` | (typed in chat) | After an unverified email | | 18 |
| `customer.noEmail` | No email yet. This chat can’t continue by email. | Visitor card | | 50 |
| `customer.notVerified` | Not verified: don’t share account details (ADR 0016 R13) | First card and Tickets card, while the chat is open and its email is not verified (04.12) | | 44 |
| `customer.addDetails` / `.editDetails` / `.save` / `.cancel` / `.saved` | Add details / Edit details / Save / Cancel / Details saved | Card, form, announcement | | 14 |
| `customer.email.invalid` | Enter a valid email (**PRD**) | Under the field | | 22 |
| `customer.error.load` / `.save` | We couldn’t load customer details. / We couldn’t save. Try again. | Card | | 40 |
| `chat.match.label` | Suggested customer | Prompt name | | 20 |
| `chat.match.prompt` | This email belongs to {name}. Link? (**PRD**) | Prompt | name | — |
| `chat.match.link` / `.notSame` / `.review` | Link / Not the same person / Review | Prompt buttons | | 20 |
| `chat.match.linked` / `.linkedAnnounce` | Linked / Linked to {name} | The "Link" button once it has done its job / announcement | name | 24 |
| `customer.earlier.title` | Earlier chats | Card heading | | 14 |
| `customer.earlier.count` | {count, plural, one {# earlier chat from this browser} other {# earlier chats from this browser}} (**PRD**) | Card | count | 40 |
| `customer.earlier.none` / `.all` | No earlier chats. / All earlier chats | Card | | 20 |
| `customer.tickets.title` / `.fromChat` | Tickets / Tickets from this chat | Card headings | | 24 |
| `customer.tickets.unlinked` | Link this chat to a customer to see their tickets. | Card | | 52 |
| `customer.tickets.counts` | {open} open · {solved} solved | Card | open, solved | 24 |
| `chat.ticket.created` | Ticket {number} created | Announcement | number | 24 |

## 10. Test hooks

Roles and names first; a `data-testid` only where no stable role and name exists.

| Element | Role | Accessible name (key) | State attributes | `data-testid` / `data-state` |
| --- | --- | --- | --- | --- |
| Rail | `navigation` | `shell.nav.label` | | |
| Rail item | `link` | `shell.nav.*` | `aria-current="page"` | |
| Status control | `button` (menu) | `shell.status.button` | `aria-haspopup="menu"`, `aria-expanded` | |
| List picker | `button` | `inbox.list.picker` | `aria-haspopup="menu"` | |
| Filter | `tablist` / `tab` | `inbox.show.label` / `inbox.show.*` | `aria-selected` | |
| Status row | `status` | its text | | `inbox-status`; `data-state="quiet\|new\|busy\|warn"` |
| List | `list` | "Chats and tickets" / "Ended chats" | `aria-busy` | |
| Row | `link` | `inbox.row.chat` / `inbox.row.ticket` | `aria-current="true"` | `inbox-row`; `data-type="chat\|ticket"`; `data-state="waiting\|assigned\|ended"` |
| Empty state | | | | `inbox-empty` |
| List error | `alert` | `inbox.error.load` | | `inbox-error` |
| Tab strip | `tablist` / `tab` | `chat.tabs.label` / `chat.tab.name` | `aria-selected` | |
| "Your chats" menu button (below 768 px, 03.25) | `button` | `chat.tabs.yours` then `chat.tabs.open` | `aria-haspopup="menu"`, `aria-expanded` | |
| Open chat | `region` | "Chat with {name}" | `aria-busy` | `chat-open`; `data-state` |
| Thread | `log` | `chat.thread.label` | | |
| Message | `listitem` | `chat.message.name` / `chat.note.name` | | `chat-message`; `data-kind="visitor\|agent\|note\|notice"`; `data-state="sending\|sent\|failed"` |
| Typing line | | | | `chat-typing` |
| Composer mode | `tablist` / `tab` | `chat.composer.mode` | `aria-selected` | |
| Search | `button` | `inbox.search.label` | | |
| Back to inbox | `link` | `chat.back` / `chat.backUnread` | | |
| Badge | none; assert its text | the word alone; the dot has `aria-hidden="true"` | | `data-variant="waiting\|warning\|danger"` on the badge |
| "Not verified" line | none; assert its text | `customer.notVerified` | | `customer-not-verified` |
| Reply box | `textbox` | `chat.composer.replyLabel` / `chat.note.label` | `aria-multiline`, `aria-invalid` | `chat-composer`; `data-state="reply\|note\|note-only"` |
| Send / Add note | `button` | `chat.composer.send` / `.addNote` | `disabled`, `aria-busy` | |
| Reminder | `status` | `chat.reminder.bar` | | `chat-reminder` |
| Connection bar | `alert` | `chat.connection.reconnecting` | | `chat-connection`; `data-state="reconnecting"` |
| Read-only bar, ended bar | `status` | `chat.readonly.title`, `chat.ended.bar` | | `chat-readonly`, `chat-ended` |
| Offer bar | `region` | `chat.offer.region` | | `chat-offer`; `data-state="open\|accepting\|taken\|ended"` |
| Accept / Decline | `button` | `chat.offer.accept` / `.decline` | `aria-busy` | |
| Customer panel | `complementary` | `customer.panel.label` | | |
| Match prompt | `group` | `chat.match.label` | | `chat-match`; `data-state="suggested\|linked"` |

### Assertions (Given, When, Then)

- **Filter.** Given chat 7 is waiting and ticket 101 is unassigned in Aisha's group; when she selects the tab named "Chats"; then `getByTestId('inbox-row')` has 1 item with `data-type="chat"`, and none with `data-type="ticket"`.
- **Label, waiting.** Given chat 7 has waited 2 minutes in Support; then the row whose name starts "Chat, " contains the text "Waiting · Support · 2 min" inside a badge with `data-variant="waiting"` whose dot has `aria-hidden="true"`, and has `data-state="waiting"`.
- **Folds.** Given Tom's chat is open; at 1280 × 900 the `complementary` region "Customer details" is visible and no button named "Customer" exists; at 1024 × 900 the button "Customer" exists and the region is absent until it is pressed, when it is a dialog titled "Customer details" and Esc returns focus to the button; at 1000 × 900 no `inbox-row` is visible and a link named "Back to inbox" is; when it is pressed, the rows are visible, Tom's row has focus and no `inbox-row` has `aria-current` (02.11); at 375 × 812 the same holds with the link named "Back to inbox" showing the word "Inbox", and no `navigation` named "Main" is drawn while the chat is open.
- **Label, taken.** Given Lee accepts chat 7 in a second browser; then within 2 s the same row contains "Lee", does not contain "Waiting", and has `data-state="assigned"`.
- **Ended.** Given chat 7 is in the list; when it ends; then within 2 s no row for chat 7 exists under "All"; when she selects "Ended"; then the first row is chat 7.
- **Stable list.** Given the pointer is over the rows; when a new chat starts; then the count of rows is unchanged, `inbox-status` has `data-state="new"` and contains "1 new chat"; when "Show" is pressed; then the row exists and has focus.
- **Announcement.** Given three chats start within 5 s; then the polite live region's text is set once, to "3 new chats waiting", and `document.activeElement` is unchanged.
- **Colleague's chat.** Given Lee has chat 7; when Aisha opens it; then `getByText('Lee has this chat.')` is visible, `getByRole('button', { name: 'Send' })` has count 0, `getByRole('textbox', { name: 'Internal note' })` is visible, and a message Tom sends appears in the `log` without a reload.
- **Note.** When Aisha adds a note there; then a `chat-message` with `data-kind="note"` appears in her thread and in Lee's, and none appears in the visitor's widget.
- **Offer.** Given Aisha is offered Tom's chat; then `getByRole('region', { name: 'Chat offer' })` is visible within 2 s, focus has not moved, and "Accept" and "Decline" are reachable with Tab; when she presses Alt+Shift+A; then the region is gone, a tab named "Chat, Tom Baker" is selected and the reply box has focus.
- **Offer lost.** Given Lee's acceptance wins; then the region contains "This chat was taken" and is gone after 4 s.
- **Reminder.** Given Tom's message is the last and 2 minutes pass; then `chat-reminder` contains "Tom is waiting for your reply"; when Aisha sends a reply; then `chat-reminder` has count 0; when she adds a note instead; then it remains.
- **Unread.** Given chat 2 has 3 unread messages; then its tab's name contains "3 unread messages"; when she opens it; then the name no longer contains "unread".
- **Match.** Given the prompt "This email belongs to Tom Baker. Link?" is visible; when she presses "Link"; then `chat-match` has `data-state="linked"`, the button reads "Linked", the card's heading becomes "Customer" and the Tickets card no longer shows `customer.tickets.unlinked`.
- **Reconnecting.** Given the socket is closed; then `inbox-status` contains "Reconnecting" and `chat-connection` is visible; when it reopens; then both are back to rest without a page reload.
- **Failed send.** Given sending fails five times; then the message has `data-state="failed"`, shows "Not sent" and a "Try again" button, and its text is unchanged.

Suggested stress fixtures: 100 open chats and 120 tickets; a visitor name of 60 characters; a
2,000-character message; an unbroken 300-character URL; emoji; 10 chats of the agent's own with 3
past the reminder; two open offers; a chat with 3 tickets; a visitor with 12 earlier chats; an
unnamed visitor with no email.

## 11. Traceability

Type: P = Playwright, A = axe in Playwright, C = component test, I = integration (no UI), M = manual screen reader.

Checked on 18 Dec 2026 against the scenario titles in `docs/prd/PRD.md` on `main`: WS-09 has 7
scenarios, CHT-04 has 10 (the rows below keep the story split CHT-04a and CHT-04b), CHT-07 has 8
and CHT-09 has 7. Every one has a row. Two rows point at something this package does not design:
the sound of "Chat is offered to an available agent" (D4) and the four transfer scenarios of
CHT-07 (entry point only). I compared titles, not the steps inside each scenario.

| Scenario | Design IDs | State | Test |
| --- | --- | --- | --- |
| WS-09 One list with a filter by type (All, Chats, Tickets) | 02.2, 02.3 | default | P |
| WS-09 Each open chat shows who has it (waiting in Support 2 min; accepted by Lee) | 02.6, 02.7, 02.10, 02.15 | default | P (two browsers), C |
| WS-09 An ended chat leaves the open list | 02.16, 02.17 | concurrent change | P |
| WS-09 A colleague can read a chat and add a note but not reply | 07.1, 07.2, 07.3, 07.4, 03.8 | colleague's chat | P, A |
| WS-09 Agents land in the shared inbox | 01.1 | default | P |
| WS-09 Chats outside my scope never reach me | 02.24 (no visible design; the rule is that rows come only from scoped reads) | permission | I |
| WS-09 The inbox works with a screen reader | 02.10, 02.9, 02.14 | default, many | A, C, M |
| CHT-04a Chat is offered to an available agent (sound and visual alert) | 05.1, 05.2, 05.3, 05.10; **sound: no design until D4** | offer | P |
| CHT-04a Agent accepts | 05.5 | offer | P |
| CHT-04a Offer times out | 05.7 | offer | P |
| CHT-04a Agent declines | 05.7 | offer | P |
| CHT-04a Two agents accept at the same moment | 05.6 | concurrent change | P (two browsers) |
| CHT-04a Agents only get chats from their own workspace and groups | 05.9 (no visible design) | permission | I |
| CHT-04a Offer alerts are accessible | 05.1, 05.3, 05.4 | offer | A, M |
| CHT-04b Visitor leaves while queued | 05.7, 02.17 ("Visitor left before an answer") | offer | P |
| CHT-04b Nobody is available | 02.17 ("Missed"); the rest is the widget | ended | P |
| CHT-04b Queue position is shown | widget; out of scope | | |
| CHT-07 An agent who has not replied is reminded | 06.1 to 06.6, 02.8, 03.2 | busy | P |
| CHT-07 A chat ends (by agent, by visitor) | 02.16, 03.21, 03.7 (entry point only) | concurrent change | P |
| CHT-07 A chat ends when the visitor stays silent | 02.16, 02.17, 03.21 | ended | P |
| CHT-07 Visitor leaves | 03.14, 02.17 | busy, ended | P |
| CHT-07 Transfer to a group; Transfer to a group with nobody available; Only agents can transfer a chat; Transfer cannot target another workspace | 03.7 (entry point only: "Transfer" in the "More" menu, drawn only for the agent who has the chat). **The transfer dialog and "Nobody in Billing is available" are not designed in this package** (the story's scope is the entry points) | | none yet |
| CHT-09 Chat panel (tabs, unread counts, earlier chats, tickets once linked, page URL) | 03.1, 03.2, 03.25 (phone, busy), 04.2, 04.8, 04.9 | default | P |
| CHT-09 Macros and KB in chat | 03.17 | default | P |
| CHT-09 Status control | 01.6 | default | P |
| CHT-09 Unread count clears when I read a chat | 03.5, 02.9 | default | P |
| CHT-09 A macro's ticket actions apply only to a ticket | 03.17 | default | P |
| CHT-09 Chat tabs work with a keyboard and a screen reader | 03.2, 03.4 | default | A, C, M |
| CHT-09 Colleagues' chats are not in my panel | 03.1 (pinned tabs are the agent's own; a colleague's chat is a tab only after she opens it herself) | default | P |
| CHT-02b The agent confirms a suggested match | 04.5, 04.6, 04.7 | default | P |
| CHT-02b The agent adds or corrects a visitor's details | 04.3, 04.4 | default | P, A |
| CHT-02b Earlier chats from the same browser are linked only by hand | 04.8 | default | P |
| CHT-02a The agent sees that the chat cannot continue by email | 04.3 | default | P |
| CHT-02b The standing line while the email is not verified (ADR 0016 R13; its scenario is still to be added to CHT-02b) | 04.12 | default | P |
| CHT-11 Agent turns a chat into a ticket (links both ways; the chat continues) | 08.1, 08.3, 08.4, 08.5, 03.6 | default | P |
| CHT-11 The customer's email is needed first | 08.2 (entry point; the dialog is not in this package) | | |
| CHT-11 One conversation can make several tickets | 08.4, 03.6, 03.17 | default | P |
| CHT-11 Works with a keyboard and a screen reader | 08.3 (announcement and focus); the dialog is not in this package | | A, M |
| CHT-05b Message too long | 03.19 | error | P |
| CHT-05b Messages are stored as plain text | 03.10 | long content | P |
| CHT-05b New messages are announced politely (agent side) | 03.12, 03.13 | default | C, M |
| CHT-05a Delivery, duplicate, ordering (agent side) | 03.18 | slow and failed send | P |
| WS-01 The live queue recovers after a lost connection | 02.21, 09.1, 09.3 | reconnecting | P |
| WS-01 An empty view says so | 02.18 | empty | P |
| WS-01 New tickets are announced politely | 02.14 | many | C |
| WS-01 Sorting and paging | 02.5 | many | P |
| WS-05 Status control is accessible | 01.6 | default | A, M |
| WS-06 Notification is delivered (a chat is routed) | 05.10 | offer | P |
| WS-06 Notifications are announced politely | 05.3 | offer | C |
| DESIGN.md `layout-fold-xl`, `-lg`, `-md`, `-sm` (no PRD scenario; CLAUDE.md asks for screenshot tests at 1280 and 375) | 01.7 to 01.10, 04.10 | default at 1280, 1024, 1000 and 375 | P (the Folds assertion), visual |
| DESIGN.md `comp-badge`, `color-status-map`, `color-meaning` | 02.7, 02.8, 03.2, 06.4 | default, busy | C, A |
| DESIGN.md `comp-words-over-icons`, `a11y-landmarks` | 01.15, 01.16 | every state | A, C |

Designs with no acceptance criterion behind them (flagged, each a designer decision in
`decisions.md`): the status row and "Show" bar (02.12, 02.13); the visitor's "Lost connection"
notice (03.14); "Create ticket" on ended chats (08.1, assumption A3); the chat-not-installed empty
state (01.12); the three Alt+Shift shortcuts; "Show all" on an empty filter (02.18, from
`state-empty-filter`); the message at the 20-chat limit (03.1, from the ADR 0009 amendment).

Criteria with no design, or with a design that cannot be shown yet: the sound of CHT-04a (waits
for D4); the transfer dialog of CHT-07 (out of this story's scope); nine of the 22 PNG renders
of the redrawn mock-ups, which the story's third criterion asks for (see the notice at the top of
this page; thirteen are in place).

## 12. Conflicts and open questions

Conflicts between sources. None was settled silently; each has a default.

| # | Conflict | What the designs do | Who settles it |
| --- | --- | --- | --- |
| C1 | The designer's standing brief says chat has its own tab and a unified home page. Decisions 3a and 3b (10 Dec) and PRD WS-09 say shared inbox, no home | Follow the story and the PRD | Already settled by Mohsin; the agent brief needs updating |
| C2 | DESIGN.md 0.1's two rail orders, and Home | `nav-rail-order`, `nav-landing` | **Settled**: decision 17 and DESIGN.md 1.0 |
| C3 | DESIGN.md 0.1 "Open / Later / Done" against the PRD's filters | "All / Chats / Tickets / Ended" (`inbox-filters`) | **Settled**: DESIGN.md 1.0 |
| C4 | DESIGN.md 0.1's widths needed 1,308 px at a 1,280 px desktop; nothing folded between 1,024 and 1,275 | 16 px gaps at every width; the panel folds below 1,280 px; one region below 1,024 px | **Settled**: decision 19; `layout-width-budget` and the four fold rules |
| C5 | DESIGN.md 0.1 named colours with no token | Tokens only | **Settled**: `token-names-only`, `color-pairs` |
| C6 | PRD CHT-09 speaks of a "chat panel" with tabs, written before the shared inbox; WS-09 puts chats in the list | Both: list rows, plus pinned tabs as the "panel" | **Settled** at G0 (O4, A): "panel" means the agent's own pinned tabs |
| C7 | Glossary: the standing brief says "conversation" in the UI; PRD strings say "chat" | "Chat" in the UI | Recorded in `glossary.md` |
| C8 | ADR 0009 to 0013 still treat a chat as a ticket (`ticket.assignee_id`, `GET /tickets/{id}/comments`) | Design is independent of the storage model | **Settled**: ADR 0014 to 0016 (ARCH-05), accepted at G0; ADR 0015 supersedes ADR 0012 |
| C9 | DESIGN.md 1.0 `comp-alert-bar` gives an alert bar "one sentence" and "a dismiss button". `state-connection-lost` keeps its bar "for as long as it lasts", PRD CHT-07 keeps the reminder "until she replies", and PRD WS-09 fixes "Lee has this chat", which needs a second sentence to say what the agent can do | The reconnecting, reminder, read-only and ended bars have no dismiss button, and the read-only bar has two short sentences | Orchestrator (Q7): a clause in `comp-alert-bar` by proposal, or tell the designer to add the button |

Open questions for the orchestrator (not for Mohsin unless they change behaviour):

| # | Question | Default assumed |
| --- | --- | --- |
| Q1 | PRD WS-06 says notifications are announced politely. A 30-second offer may be heard late if a screen reader is mid-sentence. Should the offer alone be assertive? Needs a PRD line | Polite, as the PRD says. My recommendation is assertive for the offer only |
| Q2 | Which chats does a ticket list (view) show? | All open chats in scope, in every list (A1). Consistent with G0 R9 and ADR 0015 section 11; the PRD WS-09 line is still to be written |
| Q3 | "Create ticket" on an ended chat and on a colleague's chat? | **Answered, yes**: ADR 0014 item 6, accepted at G0 |
| Q4 | Notes on waiting chats and ended chats? | **Answered**: waiting and active yes, ended no (ADR 0014 item 5, accepted at G0) |
| Q5 | Where does the WS-06 notification list open from? | **Answered**: the Notifications item of `nav-rail-bottom`. The list itself is `gap-notification-list` and is not designed |
| Q6 | The offer bar shows the visitor's name and first message to the offered agent before acceptance. Is that inside what an agent may see? | **Answered, yes**: G0 R10, the offer card is name, queue and first line, also for an agent limited to "assigned to me" |
| Q7 | Conflict C9: may an alert bar that shows a state that is still true go without a dismiss button, and may the read-only bar keep two short sentences? | Yes to both, as drawn. If the answer is no, each of the four bars gains a dismiss button and comes back when the state is next read |
| Q8 | Does a visitor's typing reach a colleague who is reading the chat? (section 13) | The line shows if the event arrives; the design does not depend on it |
| Q9 | The wording and the place of the standing line of ADR 0016 R13 are the ADR's; PRD CHT-02b has no scenario for it yet | As 04.12 |

## 13. What the design needs from the architect

Status, 18 Dec 2026. The architect answered this list in ADR 0014, 0015 and 0016 (ARCH-05), which
Mohsin accepted at G0 on 11 Dec 2026. The list is kept as the record of what the design asked for.
It was checked again against the story's fourth criterion and holds all three parts: data shown
together (first table), live updates (second table), sort and paging (third table). The alignment
with DESIGN.md 1.0 adds no read and no live update. Four things have changed since 10 Dec: an
agent holds one offer at a time (ADR 0015 item 2), which answers the question in the "My open
offers" row; an agent can keep up to 20 colleagues' chats open (ADR 0009 amendment); unread counts
are kept per agent on the server (ADR 0014 item 7); and the panel reads the chat's `email_status`
to show the "Not verified" line (ADR 0016 R13, no new field). One question is still open: whether
a visitor's typing reaches a colleague who is reading (Q8). I did not re-read ADR 0014 to 0016 line
by line against the three tables; a row here that an ADR words differently is settled by the ADR.

### Data shown together (one read per region, so a screen never shows half an answer)

| Read | Fields the screen shows | Notes |
| --- | --- | --- |
| Open chats in my scope | id, display number; visitor name or short number; waiting or with an agent; queue (group) name; time it entered the queue; agent id and first name; last public message (first 120 characters) and its time; time of the oldest visitor message still without an agent reply (drives the reminder and "waiting 4 min"); my unread count; visitor connected | Scope-filtered on the server. Also needs: count of open chats, count waiting, longest wait |
| Tickets of the chosen list | As WS-01: number, subject, requester, channel, updated, SLA state, assignee; total count | 50 per page |
| Ended chats | id, visitor name or number, ended at, end reason, last agent or none | Newest first, 50 per page, for as long as retention keeps them |
| One chat | Header facts; tickets made from it (number, subject); messages (sender, time, public or note, sequence); events with times (joined, transferred, ticket created, ended with reason, visitor connection lost); visitor connected and, if not, since when and when the chat will end; what I may do (reply, note, create ticket, end, transfer) | The "what I may do" flags let the UI hide controls instead of guessing from roles |
| Customer panel | Visitor or customer details; whether the email is verified or typed; the page the visitor is on; suggested match (customer id and name) or none; earlier chats (count and list); the customer's ticket counts and five most recent; whether the chat can continue by email | Suggested match must never be sent for another workspace's customer (CHT-02b) |
| My open offers | ADR 0012 lists `id`, `chat_session_id`, `ticket_id`, `group_id`, `queued_at`, `expires_at`. The bar also needs the queue name, the visitor's name or number and the first message (120 characters) | Answered: one offer at a time (ADR 0015 item 2) |
| My read position per chat | Unread counts must survive a reload and be per agent | New |
| Workspace facts | Whether chat is installed on any site (01.12) | One boolean |

### Live updates

| The screen must change when | Within | Design ID | Shape the design assumes |
| --- | --- | --- | --- |
| A chat starts, is accepted, transferred or ends (anything that changes the Chats group or its counts) | 2 s | 02.13 to 02.16 | A poke, then a scoped read (as `queue:changed` in ADR 0012); the row is never built from the event |
| A ticket enters or leaves the chosen list | 2 s | 02.13 | As WS-01 (`view` room poke) |
| A message arrives in a chat I have or am reading | 500 ms p95 | 03.8, 03.12 | Chat room event; colleagues reading it get it too, notes included |
| A message arrives in one of my chats that is not open | 2 s | 02.9, 03.2, 01.5 | Unread count goes up on the row, the tab and the rail |
| Someone types | 1 s on, 5 s off | 03.13 | Visitor typing reaches the assigned agent; **does it reach a colleague who is reading?** The design shows it if it does |
| The visitor's connection drops or returns | up to 10 s (ADR 0011) | 03.14 | `chat:visitor_presence`, plus the time the chat will end |
| The visitor moves to another page | not time-critical; 10 s is enough | 04.2 | New |
| A visitor message passes 2 minutes unanswered | on the minute | 06.1 | The client can time it from the read's "oldest unanswered" time; the server stays the source of that time |
| An offer opens or closes | 2 s | 05.1, 05.6, 05.7 | As ADR 0012: event, then read |
| A suggested match appears; a colleague links the chat or edits details; a ticket is made from the chat | 2 s | 04.5, 04.7, 08.3 | A "chat changed" poke, then read the chat and panel |
| A colleague's status changes | up to 10 s (ADR 0011) | not shown on these screens | Nothing new |
| The connection is lost and returns | words at once; data after the reads of ADR 0010 section 6 | 02.21, 09.1 to 09.3 | The client needs to know "socket down" and "caught up" as two separate moments |

### Sort and paging

| List | Order | Paging |
| --- | --- | --- |
| Chats group | Waiting first, longest wait first; then mine, oldest unanswered visitor message first; then colleagues', by agent first name then start time | 50, then "Show 50 more". If the server returns all open chats in scope in one read (2 to 25 agents at up to 10 chats each, plus the queue), the client can sort and page; the architect chooses |
| Tickets group | The view's sort; WS-01 columns | 50 per page, cursor |
| Ended | Ended time, newest first | 50 per page, cursor |
| Counts on the tabs | All = open chats in scope + tickets in the list; Chats; Tickets. Exact up to 999 | With each read and each poke |
| Earlier chats in the panel | Newest first | 5, then a link to all |

Also for the architect: ADR 0009 allows a socket to watch 50 rooms. Each colleague's chat an agent
keeps open as a tab is one watch; the design closes the watch when the tab closes and needs a cap.
Answered: 20 (ADR 0009 amendment, accepted at G0); 03.1 says what the agent sees at the limit.

## 14. Left out, and why

| Left out | Why |
| --- | --- |
| Sound, browser notification, their settings | Privacy and a possible new dependency; decision D4 |
| "Create ticket" dialog, transfer dialog, end-chat confirmation | Out of scope in the story; entry points only |
| Notification list (WS-06) | Not in the acceptance criteria; `gap-notification-list`. Its way in is the Notifications item of `nav-rail-bottom` |
| Pictures of the chat-loading skeleton, of the message at the 20-chat limit, and of option B of D6 and D7 | Specified in words (03.22, 03.1). Option B of both was what the 10 Dec pictures showed; those pictures are being replaced, so B has no picture. One is drawn only if Mohsin asks to see B |
| The ticket view and the ticket's link back to its chat | Separate package; the tab strip and notice slot are designed to carry it |
| Status menu, list picker menu, sort menu, "More actions" menu as pictures | Standard menus; specified in words (01.6, 02.1, 02.5, 03.7) to keep to the budget |
| Customer side sheet, details form and ended state at 375 as pictures | Specified in words (04.4, 04.10); same components as the pictured screens |
| Read receipts, a preview of what the visitor is typing, a lead joining or taking over, visitor location and device | Not in the PRD; the research found them in one or two vendors only, or the PRD puts them out of scope |
| Dark mode, right-to-left | Not in DESIGN.md at launch |
| File messages in the thread (CHT-06) | Not in this story's references; "Attach" is an entry point only |

Research used as a problem-finder (`docs/planning/research/chat-agent-screens.md`, read 10 Dec 2026):

| Observation (source, confidence) | Problem it points to | Does a 2 to 25 agent team have it | Our simplest answer |
| --- | --- | --- | --- |
| Missed new-chat alerts: 12 items, 5 of 7 vendors (practitioner summaries, Low to Medium) | An offer nobody notices | Yes, more so: agents do other jobs between chats | Offer bar that stays 30 s, with a count-down in words; sound and notification under D4 |
| One inbox with customer history beside the chat praised: 5 items, 4 vendors (Low) | Switching tools loses context | Yes | Shared list; panel with earlier chats and tickets |
| Dense, admin-heavy screens: 4 items, 2 vendors (Low) | New agents learn slowly | Yes | Two labels only (Waiting, a name); one primary button per card |
| Seeing who else is in a chat: 3 items, 1 vendor (Low) | Double replies | Partly: the PRD prevents double replies by design (only the assignee can reply) | "Lee has this chat." and a note-only box |
| Zendesk shows accepted chats as tabs; six others show a list (vendor docs, Medium) | Getting between live chats | Yes, with 3 to 10 open | Both: rows in the list and pinned tabs |
| Sneak peek of unsent text: 1 vendor (Medium) | Slow first replies | Unproven for us | Left out |

Unsourced, so an assumption: that agents prefer Enter to send in chat (G10) and that a repeating
tone is noticed more than one chime (D4, option A).

## 15. Changes needed outside `docs/design/**`

| Where | Change | Owner |
| --- | --- | --- |
| `docs/design/DESIGN.md` | Nothing from proposal 1 (superseded). After D4: remove `gap-chat-components` and add the offer bar and the chat form of `comp-item-tabs` from proposal 2. After this package is approved: retire `gap-phone-status` (01.10 answers it). If D6 is answered B: a count component. If Q7 is answered "a clause": `comp-alert-bar`. Each in a commit of its own that raises the version (`doc-change-process`) | product-designer, only after Mohsin's approval is recorded in `decisions.md` |
| PRD CHT-02b | The scenario for the standing "Not verified" line (ADR 0016 R13; Q9) | orchestrator proposes, Mohsin approves |
| `docs/architecture/repo-structure.md` | Its "one difference left open" about routes can be closed: this package now uses `/agent/inbox`, `/agent/conversations/<id>` and `/agent/tickets/<number>` | architect |
| Pull request #268 | Its description still shows the five decisions of 10 Dec and links pictures on the old branch `design/ARCH-03-shared-inbox`. It needs the three decisions above and the pictures of 18 Dec; three of them wait for one more run of `render.sh` | docs-writer, orchestrator |
| PRD WS-09 | Say which chats a list (view) shows (Q2); say whether notes can be added to waiting and ended chats (Q4) | orchestrator proposes, Mohsin approves |
| PRD CHT-09 | Define "chat panel" as the tab strip of the shared inbox (C6) | same |
| PRD CHT-04 | Say what "a sound" is: repeating or once, mute, default (D4) | same |
| PRD WS-06 | Whether the chat offer is announced assertively (Q1); where the notification list opens (Q5) | same |
| PRD CHT-11 | Whether an ended chat can still make a ticket (Q3) | same |
| ADR 0014, 0015, 0016 | Done (ARCH-05, accepted at G0). Still open: Q8 | architect |
| `packages/i18n` | The keys in section 9 | frontend-dev |
| `e2e/`, component tests | The hooks and assertions in section 10 | test-engineer |
| `.claude/agents/product-designer.md` | Done: the standing brief now describes the shared inbox and no home page (C1, C7) | none |

## How the mockups were rendered

`mockups/build_mockups.py` writes the HTML (standard library only); `mockups/render.sh` renders
each file with the installed Google Chrome in headless mode. The repository's Playwright is not
installed in this worktree and nothing was installed. Headless Chrome will not lay a page out
narrower than 500 px, so each 375 px file is rendered inside a 375 × 812 frame. Inter is not
installed on this machine; the screenshots use the system fallback font (assumption A9).

**18 Dec 2026: HTML redrawn; rendered by Mohsin three times; reviewed; 19 pictures current, three waiting.**
`build_mockups.py` was rewritten for DESIGN.md 1.0 and writes 22 pages (9 at 1280, 1 at 1024, 2 at
1000, 10 at 375). `render.sh` cannot run inside the agent sandbox: Chrome 159 is refused when it
binds the socket of its process lock ("Failed to bind() … SingletonSocket: Operation not
permitted"), Playwright is not in `node_modules`, no other browser is installed, and nothing was
installed. Mohsin ran it outside the sandbox at 01:33 and the designer looked at all 22 pictures.

What the pictures showed (measured on them, in the fallback font):

- **Widths.** At 1,280 px the rail, list, open item and panel are 72, 380, 464 and 300 px with
  16 px after each; at 1,024 px the open item is 524 px and the panel is behind "Customer"; at
  1,000 px one region is 896 px wide; at 375 px one region fills the width above a 64 px bottom
  bar. In 21 of the 22 pictures nothing is cut off at the end edge; in `busy-375` a tab of "Your
  chats" was, which the first look missed (see "One new fault" below). `render.sh` hides
  scrollbars, so "no sideways scrolling" itself is not proved by a picture; it is for
  test-engineer to assert.
- **Thirteen pictures passed** with no fault: default at 1000 (list) and 375, the chat at 375
  (default, busy, offer, colleague's chat, reconnecting), and empty, loading and error at 1280
  and 375.
- **Faults, each fixed in the HTML and the generator.** (1) At 1,280 px "Enter to send" wrapped
  onto two lines beside "Send": the three tools and "Send" take 333 of the 424 px and the hint
  needs about 100. It now shares the line of the mode switch (03.16, G53); this changes the
  1,024 and 1,000 px chat pages too. (2) In "busy" the 60-character name and the unbroken URL
  were on a waiting row that the offer bar covers at both widths, so no picture showed their
  ellipsis; they are now on one of the agent's own rows below the bar. (3) In "busy" at 1,280 px
  the open chat's row said "3 unread" with its newest message in view (02.9). (4) Previews read
  "You  You: …" and "Sam  Sam: …" (02.6, G54). (5) In the colleague's chat the tab said
  "1 unread" and the row did not. (6) In the customer panel a page address broke inside a word,
  leaving "t" and "y" alone on a line (04.2, G55).
- **Seen and accepted, not changed.** The list name is cut to "Unassigned in my …" at 375 px
  (the full name is in the list picker). On a phone the offer bar covers the open chat's name and
  status for its 30 seconds; it covers that and not the newest messages on purpose. The offer bar
  and the selected row under it share `accent` and `selected-border`, so the bar is told apart by
  its shadow and its words; that is a reason the sound of D4 matters. In the sample data the row
  of Tom's chat previews his first message, not his last; 02.6 is right and the sample is not,
  and it is left so that the pictures of the default list at 1,000 and 375 px stay current.
- **Second render, 02:03, of the nine fixed pages; each picture checked against its fault.**
  (1) "Enter to send" is one line at the end of the line of the mode switch at 1,280, 1,024 and
  1,000 px. (2) In `busy-1280`, and in the rows of `busy-375`, the 60-character name ends in an
  ellipsis before the time ("Maximiliana Konstantinopoulou-Feathe…") and the URL preview ends in
  one before "1 unread"; neither widens its row. (3) At 1,280 px the open chat's row and tab
  carry no count. (4) No preview has a sender in front of it. (5) In the colleague's chat the row
  and the tab of Tom's chat both say "1 unread". (6) Page addresses break after a "/":
  "shop.example.com/orders/" then "5521", "shop.example.com/" then "account/reset" and then
  "delivery". Eight pictures pass and are committed: default at 1280 and 1024, the chat at 1000,
  busy, offer, colleague's chat, reconnecting and ended at 1280.
- **One new fault, in `busy-375`, seen on the second look.** The "Your chats" strip held three
  tabs in 343 px and the second was cut off at the end edge, against 03.3 and DESIGN.md
  `a11y-reflow`. A tab and the "+n more" button cannot both fit there: the words take 64 px, Tom's
  tab with its badge and count 235, the button about 155, and 271 are free. The strip now shows
  one menu button when the tabs do not all fit (03.25, G57). `busy-375.html` and the generator
  were changed by hand and in step; the generator was not run in that session, so the comparison
  of its output with all 22 pages is to be repeated before "ready to build". The picture is not
  committed.
- **Third render, 02:20, of `busy-375`: the strip passed and one more fault was seen.** "Your
  chats", "3 open", "3 unread" and the arrow sit on one line, from 16 to about 233 of the 375 px,
  and nothing is cut off at the end edge (03.25). The button is 44 px high in `mockup.css` and
  about that on the picture. The rows are as the second render showed them: an ellipsis on the
  long name and on the URL, no sender in a preview, "3 unread", "99+ unread" and "1 unread". The
  fault: Tom's row was drawn as the open row (`accent`, `selected-border`, the 3 px bar,
  `aria-current`) on a screen where the list is alone and nothing is open, and with "3 unread" on
  it, which the row of an open chat never has (02.9). Under the offer bar, which has the same
  colours, it read as part of the offer. The default list at 1,000 and 375 px had the same mark
  on Tom's row, and the first look passed it. 02.11 now says the rule in words (G58). The three
  pages and the generator were changed by hand and in step. No picture is committed from this
  render: `busy-375.png` is still the 10 Dec render, and `default-375.png` and `default-1000.png`
  are the 01:33 render, with the mark.
- **Generator against pages, by reading.** The generator writes beside itself and has no option
  for another folder, so it was not run. Read in full against it, before and after this change:
  `busy-375`, `default-375` and `default-1000`. Each has the elements, attributes and words the
  generator writes, in its order. The other 19 pages were not compared in this pass. A byte
  comparison of all 22 is still to be done before "ready to build".
- **Still not checked by eye:** `busy-375`, `default-375` and `default-1000` after this change:
  that no row carries the open-row mark and nothing else moved.

What was checked without a browser, by script: every page parses with no unclosed or mismatched tag and
has exactly one `h1`; every class a page uses exists in `mockup.css`; `mockup.css` holds no hex
value and uses only custom properties that `theme.css` defines; every badge has its dot; the
contrast ratios in section 8. `render.sh` now puts its wrapper page under `TMPDIR`, renders the
1,024 px file, and prints "NOT RENDERED" for a PNG it did not write.
