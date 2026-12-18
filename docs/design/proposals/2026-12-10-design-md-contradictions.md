# Proposal 1: one navigation rail, and the places where DESIGN.md disagrees with itself or the PRD

Date: 10 Dec 2026 · Author: product-designer · Story: ARCH-03 (#207, now #337) · Status: **superseded by DESIGN.md 1.0 (11 Dec 2026). Do not apply.**

> **Superseded.** DESIGN.md version one (pull request #267, in force by decision 18) was written
> from version 0.1 and took in every problem listed here. Nothing below is to be applied, and no
> version 0.2 was made. Where each point went:
>
> | Point of this proposal | Where it is settled in DESIGN.md 1.0 |
> | --- | --- |
> | One rail, no Home; the third item's name (D1) | `nav-rail-order`, `nav-rail-bottom`, `nav-landing`; "Knowledge base" by decision 17 |
> | "All / Chats / Tickets / Ended" in place of "Open / Later / Done" (D2) | `inbox-filters` |
> | Widths that needed 1,308 px; nothing folding between 1,024 and 1,275 px | `layout-width-budget` (the sum is 1,276, at most 1,280), `layout-fold-xl`, `layout-fold-lg`, `layout-fold-md` (decision 19); the gap is `spacing.workspace-gap` at every width |
> | Colours named with no token | `token-names-only`, `color-pairs`; the alert bar is `components.alert-*` |
> | A selected row or tab that differs by a faint fill only | `a11y-state-indicator`, `components.row-selected`, `components.tabs` (an outline in `input`) |
>
> D1 and D2 are closed in `docs/design/decisions.md`. The text below is kept as it was written, as
> the record of what was found on 10 Dec 2026.

Nothing in `DESIGN.md` or `theme.css` is changed by this proposal. If approved, the edits below go
in as a separate commit that bumps DESIGN.md to version 0.2.

## For Mohsin, in short

DESIGN.md describes the left rail twice, and the two lists differ. It also still describes a Home
dashboard, which you dropped on 10 Dec. This proposal picks one rail, removes Home, and tidies six
smaller places where the document cannot be followed as written. No new colour, no new token.

## The problems, with evidence

| # | DESIGN.md says | It also says, or the PRD says | Why it blocks a build |
| --- | --- | --- | --- |
| 1 | Layout, Rail: "Order: Inbox, Customers, Help centre, Reports, Settings" | Components, Layouts: "Home first, then Inbox, Customers, Knowledge base, Reports, Settings… Home is a dashboard" | Two orders, two names for one item, and a Home that PRD WS-09 removes ("there is no home dashboard in the MVP", Mohsin, 10 Dec 2026) |
| 2 | Ticket list: "segmented tabs Open / Later / Done with counts" | PRD WS-09: type filter "All, Chats, Tickets" and an "Ended" filter; lists are views (RUL-01). The PRD never defines "Later" or "Done" | Two rows of tabs, one of them with no behaviour behind it |
| 3 | Rail 72 + list 380 + conversation min 460 + panel 300, with "24 px page gutter and gaps" | That sums to 1,308 px. The stated desktop width is 1,280 px | At 1,280 the conversation would be 432 px, under its own minimum |
| 4 | "Below 1024 px: customer panel moves behind a Customer button" | With 16 px gaps the four regions need 1,276 px | Between 1,024 and 1,275 px nothing fits and nothing folds |
| 5 | Alert bar: "error red 50…, info blue 50, warning amber 50"; badges "#334155 text"; switch "slate 400" | `theme.css` has no token for any of these | "Use only these values" cannot be obeyed; blue would be a second accent |
| 6 | "Selected row: `accent` background with `selected-border`" | Computed contrast against white: accent 1.05:1, selected-border 1.28:1 | WCAG 1.4.11 asks 3:1 for the thing that shows a state |
| 7 | Rail has no place for notifications | PRD WS-06: "the notification is waiting in my notification list" | The list has no way in |

## What I tried first

Following the first rail list as written (no Home) solves problem 1 only by ignoring the second
list, which is choosing silently. Keeping "Open / Later / Done" under the type filter (not
mocked, worked out from the sizes) adds a second 44 px row of tabs above the list, which costs a
little over half of one 76 px row at every height, and "Later" still has no meaning in the PRD.

## The proposed text

### 1. Rail (replaces both descriptions)

> **Rail:** icons only (Lucide, 20 px, 1.8 stroke), 44 px targets, the name as a tooltip on hover
> and focus and as the accessible name. Order: Inbox, Customers, Knowledge base, Reports, Settings.
> At the bottom: Notifications, then the agent's avatar with a status dot and the status word
> under it. Items a role may not use are not drawn. The current item has the `accent` background,
> `accent-foreground` icon and a 3 px `primary` bar at the start edge. There is no Home item:
> agents land in the Inbox (PRD WS-09).

"Knowledge base" is chosen over "Help centre" because the help centre is the public site customers
read; the rail item is where agents write articles. Option B keeps "Help centre".

Below 768 px the rail becomes a bottom bar, 64 px high, four items with a 12 px label under each
icon: Inbox, Customers, Notifications, More. "More" opens Knowledge base, Reports and Settings.

### 2. List tabs

> **Inbox list:** list picker and "New ticket" button, search (Ctrl K from anywhere), then
> segmented tabs **All / Chats / Tickets / Ended** with counts on the first three, then a 40 px
> status row, then items.

Ticket status ("open", "pending", "solved") is chosen through lists (views), which already exist.

### 3 and 4. Widths

> 24 px page gutter and gaps from 1,308 px wide; 16 px from 768 to 1,307 px. The customer panel is
> open from 1,276 px. Below 1,276 px it moves behind a "Customer" button and opens as a side sheet.
> Below 768 px the list and the open item are separate screens.

### 5. Tokens that already exist do the job

| Use | Was | Becomes |
| --- | --- | --- |
| Error alert bar | red 50 with `destructive` text | `danger-soft` with `danger-soft-foreground` (6.80:1) |
| Warning alert bar | amber 50 | `warning` with `warning-foreground` (6.37:1) |
| Information alert bar | blue 50 | `muted` with a `border` and `foreground` text (17.06:1). No blue anywhere |
| Neutral badge text | #334155 | `secondary-foreground` on `secondary` (16.30:1) |
| Switch, off | slate 400 | `input` (3.36:1 against white) |

### 6. Selected state

> Selected row: `accent` background, `selected-border`, and a 3 px `primary` bar at the start edge
> (5.21:1 on accent, 5.48:1 on white). The row also carries `aria-current`.

The same weakness exists in segmented tabs (white tab on the `background` track is 1.09:1). The
selected tab already differs by text colour and `aria-selected`. I have left the tabs as they are
and flag it for test-engineer and axe; a 2 px `primary` underline is the fix if it fails review.

## Role, keyboard, contrast

Rail: `nav` named "Main", a list of links, `aria-current="page"` on the current one. Tab moves
through items in order; tooltips appear on focus and can be dismissed with Esc (WCAG 1.4.13).
Contrast ratios above were computed with a script from the hex values in DESIGN.md, not by eye.

## Do and don't

- Do hide a rail item the role cannot use. Don't draw it disabled.
- Do show the status word under the avatar. Don't rely on the dot.
- Don't add a second row of tabs to the list; make a list (view) instead.

## Copy keys

`shell.nav.label`, `shell.nav.inbox`, `shell.nav.inboxUnread`, `shell.nav.customers`,
`shell.nav.knowledgeBase`, `shell.nav.reports`, `shell.nav.settings`, `shell.nav.notifications`,
`shell.nav.more`. English text is in the WS-09 spec's copy table.

## Impact

Existing screens: none are built yet. `packages/ui`: the rail, bottom bar, list header and alert
bar are built once from this text. The design canvas artboards that show Home and
"Open / Later / Done" become out of date and should be marked so.

## Alternatives not taken

- Keep Home as an empty link to the Inbox: a dead icon.
- Keep "Open / Later / Done" as a second row: no PRD behaviour for "Later"; costs 44 px of every list.
- Fold the customer panel into a 44 px strip (DESIGN.md mentions this once): a third panel state to
  build and test, for the same result as the "Customer" button.
- Add a blue information colour: breaks "one accent".

## Before and after

After: `docs/design/specs/WS/WS-09-shared-inbox/mockups/default-1280.png` (rail, tabs, 16 px gaps,
selected bar), `default-1000.png` (panel behind "Customer") and `default-375.png` (bottom bar).
Before: the "Chosen" artboard on the design canvas linked from DESIGN.md. That link is private and
I did not open it, so there is no before image in the repository.
