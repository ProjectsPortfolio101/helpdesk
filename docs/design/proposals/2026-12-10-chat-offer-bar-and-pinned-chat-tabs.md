# Proposal 2: the chat offer bar and pinned chat tabs

Date: 10 Dec 2026 · Author: product-designer · Story: ARCH-03 (#207, now #337) · Status: **awaiting Mohsin (D4)**
Two variants of components DESIGN.md already has. No new colour, no new token, no new component.

> **Aligned with DESIGN.md 1.0 on 18 Dec 2026.** DESIGN.md lists both variants under
> `gap-chat-components` ("Do not build them") until D4 is answered. Six things in the text below
> were written against version 0.1 and are read as follows; the WS-09 package and its mock-ups
> already draw them this way.
>
> | Below | Read it as | Why |
> | --- | --- | --- |
> | "Ticket tabs" | `comp-item-tabs` | The component's name in version one |
> | `reminder-badge` with a clock icon | `components.badge-warning`: a dot, then "{n} min" | `comp-badge`: a badge is a dot and a word |
> | `unread-badge` on `primary` | Words in `caption`, `foreground`: "{n} unread", "99+" above 99 | `primary` has no role as the fill of a count (`color-roles`); decision D6 |
> | The tab strip "above the open item at 1,280" spanning the customer panel | Above the open item, inside its region | `color-surfaces-workspace`; decision D7 |
> | `heading: { type: body, weight: 600 }`, `text: { type: secondary }` | `field-label` and `body-sm` | `type-scale-only`: version one has no 15 px semibold and names the 14 px entry `body-sm` |
> | "+{n} more offered" | Withdrawn | An agent holds one offer at a time (ADR 0015 item 2, accepted at G0) |
>
> If Mohsin approves D4, the change to DESIGN.md is: remove `gap-chat-components`, add
> `components.offer-bar` and one rule each for the offer bar and the chat form of `comp-item-tabs`,
> in a commit of its own that raises `version` and `updated` (`doc-change-process`).

## For Mohsin, in short

Chat needs two things the helpdesk did not: a way to offer an agent a new chat for 30 seconds
without interrupting what they are typing, and a way to keep an agent's three to ten live chats one
click away. Both are built from pieces DESIGN.md already has (the alert bar and ticket tabs).

## A. Offer bar (a variant of Alert bar)

**Problem.** PRD CHT-04 needs "a sound and a visual alert" with Accept and Decline, a 30-second
limit, and an announcement for screen readers. The research's most common complaint (12 items
across 5 of 7 vendors, `chat-agent-screens.md`, read 10 Dec 2026, Low to Medium confidence) is
new-chat alerts that are missed. Screens that need it: the inbox list at 1,280 and 375, and the
open chat at 375.

**What I tried first.**

| Existing component | Why it does not do the job |
| --- | --- |
| Alert bar as specified | One action plus dismiss; an offer needs two actions, a second line and a countdown, and has no "dismiss" |
| Toast | 4 seconds, no actions |
| Dialog | Takes focus: it would steal the keyboard from a reply being typed to another customer |
| A row at the top of the list | Pushes every row down 76 px under the pointer |

**The addition, in DESIGN.md's format.**

```yaml
components:
  alert-bar-offer:
    extends: alert-bar (success colours)
    bg: "{colors.accent}"
    border: "1px {colors.selected-border}"
    radius: "{rounded.base}"
    padding: 12px
    gap: 8px
    elevation: shadow-md        # floating layer: it overlays, it never shifts content
    heading: { type: body, weight: 600, fg: "{colors.accent-foreground}" }
    text: { type: secondary, fg: "{colors.foreground}", lines: 2 }
    actions: [button-primary sm, button-outline sm]   # 44 px high below 768 px
    countdown: { type: label, fg: "{colors.accent-foreground}", figures: tabular }
```

**Anatomy.** Heading "New chat · {queue}"; the visitor's name or "Visitor {number}"; the first
message, two lines at most; "Accept" (primary), "Decline" (outline); "Offer ends in 24 s".

**Placement.** From 768 px: over the top of the list's rows, 8 px inside the list card. Below
768 px: under the screen header, on the list screen and on an open chat alike.

**States.** Open; accepting ("Accepting…", both buttons busy); taken ("This chat was taken", 4 s);
ended ("The offer ended", 4 s); visitor left ("The visitor left before the chat started", 4 s);
more than one ("+1 more offered" badge).

**Role and keyboard.** `role="region"`, name "Chat offer". Not modal; focus never moves to it by
itself. One announcement on arrival: "New chat offered from {name} in {queue}. 30 seconds to
accept." It is polite, because PRD WS-06 says notifications are; the WS-09 spec's question Q1 asks
whether the offer alone should be assertive. The countdown text is not a live region. Alt+Shift+A accepts and Alt+Shift+D declines
from anywhere, including while typing. In Tab order the bar comes straight after the list's status
row. The 30-second limit is a real-time event (WCAG 2.2.1 exception); it cannot be extended because
a visitor is waiting.

**Motion.** Appears with a 150 ms opacity change; nothing pulses; the countdown is text.

**Contrast (computed).** `foreground` on `accent` 16.95:1; `accent-foreground` on `accent` 7.29:1;
white on `primary` 5.48:1; `input` border of the outline button on white 3.36:1.

**Do and don't.** Do show one offer at a time. Don't cover the composer. Don't repeat the
announcement. Don't use it for anything but a chat offer.

**Copy keys.** `chat.offer.region`, `chat.offer.heading`, `chat.offer.accept`,
`chat.offer.decline`, `chat.offer.accepting`, `chat.offer.endsIn`, `chat.offer.announce`,
`chat.offer.taken`, `chat.offer.ended`, `chat.offer.visitorLeft`, `chat.offer.more`.

**Sound and browser notification: not decided here.** PRD CHT-04a requires a sound. A sound file
would be a new dependency; a short tone made with the browser's own audio needs no file but must be
confirmed with frontend-dev. A browser notification puts text on the agent's lock screen, so its
wording is a privacy question for the security reviewer. See decision D4 in the WS-09 spec.

## B. Pinned chat tabs (a variant of Ticket tabs)

**Problem.** PRD CHT-09: "she sees both as tabs with unread counts" and "each tab announces the
visitor's name and its unread count". DESIGN.md's Ticket tabs are "number + subject, close with ×".
A live chat must not be closable by accident, has no number or subject, and needs an unread count
and the reminder. Screens: the tab strip above the open item at 1,280; the "Your chats" strip on
the list screen at 375.

**What I tried first.** Showing the agent's chats only as rows in the list: they scroll away, and
vanish when the list is filtered to Tickets. Using Ticket tabs unchanged: a × on a live chat.

**The variant.**

```yaml
components:
  ticket-tabs:
    variant-chat:
      pinned: true             # no close button while the chat is the agent's and open
      order: before every closable tab, by time accepted
      content: [chat icon 16px, visitor name (max 140px, ellipsis), reminder badge, unread badge]
      reminder-badge: { extends: badge, bg: "{colors.warning}", fg: "{colors.warning-foreground}", icon: clock, text: "{n} min" }
      unread-badge: { extends: badge, bg: "{colors.primary}", fg: "{colors.primary-foreground}", max: "99+" }
      selected: { bg: "{colors.accent}", border: "1px {colors.selected-border}", fg: "{colors.accent-foreground}", marker: "3px {colors.primary} bar at the bottom edge" }
      height: "{sizes.tab-height}"   # 44px below 768px
```

**States.** Default; selected; unread; waiting for my reply; both; overflow ("+5 more" menu button
with the number of hidden tabs that have unread messages).

**Role and keyboard.** `role="tablist"` named "Open chats and tickets"; each tab's accessible name
is "Chat, {name}, {n} unread messages, waiting {n} minutes for your reply". Left and Right move
focus, Home and End jump, Enter or Space opens (opening is what clears the unread count, so focus
alone must not open). A tab never shrinks below its content; tabs that do not fit move into
"+n more". The selected tab is always visible.

**Contrast (computed).** `accent-foreground` on `accent` 7.29:1; `warning-foreground` on `warning`
6.37:1; white on `primary` 5.48:1; `primary` marker on `accent` 5.21:1; `muted-foreground` on white
7.58:1.

**Do and don't.** Do keep the agent's own chats first. Don't pin a colleague's chat or an ended
chat (they are closable). Don't show a count of zero.

**Copy keys.** `chat.tabs.label`, `chat.tab.name`, `chat.tab.unread`, `chat.tab.waiting`,
`chat.tabs.more`, `chat.tabs.yours`.

## Impact

`packages/ui`: Alert bar gains an "offer" variant; Ticket tabs gain a "chat" variant. Existing
screens: none built. Ticket tabs keep their own look and behaviour.

## Alternatives not taken

- A separate "My chats" column: a fourth column breaks "no more than three columns of content".
- A modal offer: steals focus (see above).
- A new colour for chat: breaks "one accent"; type is shown by an icon and a word instead.

## In context

Offer bar: `docs/design/specs/WS/WS-09-shared-inbox/mockups/offer-1280.png`, `busy-1280.png`,
`busy-375.png`, `offer-chat-375.png`. Tabs: `default-1280.png` (one chat, one ticket),
`busy-1280.png` (reminder, 99+, overflow), `default-375.png` ("Your chats").
Before: `default-1280.png` shows the same screen with no offer.
