---
version: 0.1
name: Helpdesk
updated: 2026-12-08
status: approved first draft (Mohsin, 8 Dec 2026), subject to change
colors:
  background: "#F1F5F9"
  foreground: "#0F172A"
  card: "#FFFFFF"
  muted: "#F8FAFC"
  muted-foreground: "#475569"
  primary: "#047857"
  primary-foreground: "#FFFFFF"
  primary-dark: "#065F46"
  accent: "#ECFDF5"
  accent-foreground: "#065F46"
  selected-border: "#A7F3D0"
  border: "#E2E8F0"
  input: "#7F8DA3"
  ring: "{colors.primary}"
  destructive: "#B91C1C"
  warning: "#FEF3C7"
  warning-foreground: "#92400E"
  danger-soft: "#FEE2E2"
  danger-soft-foreground: "#991B1B"
  note: "#FFFBEB"
  note-border: "#FDE68A"
typography:
  family: "Inter, ui-sans-serif, system-ui, sans-serif"
  weights: { regular: 400, medium: 500, semibold: 600 }
  scale:
    help-centre-title: { size: 30px, line: 1.2, weight: 600 }
    page-title: { size: 24px, line: 1.25, weight: 600 }
    ticket-subject: { size: 20px, line: 1.3, weight: 600 }
    card-heading: { size: 18px, line: 1.4, weight: 600 }
    body: { size: 15px, line: 1.5, weight: 400 }
    secondary: { size: 14px, line: 1.5, weight: 400 }
    label: { size: 13px, line: 1.4, weight: 400 }
    caption: { size: 12px, line: 1.4, weight: 500 }
rounded:
  base: 8px
  sm: 4.8px
  md: 6.4px
  full: 9999px
  widget: 16px   # chat widget panel and its bubbles only (Mohsin, 8 Dec 2026)
spacing:
  scale: [4, 8, 12, 16, 20, 24, 32, 40, 48, 64]
  within-group: 8-12px
  between-groups: 16-24px
  card-padding: 20px
  page-gutter: 24px
sizes:
  control-sm: 36px
  control: 40px
  control-lg: 44px
  tab-height: 36px
  table-header: 44px
  table-row: 52px
  ticket-list-item: 76px
  rail: 72px
  ticket-list: 380px
  customer-panel: 300px
  conversation-min: 460px
  reading-max: 720px
motion:
  duration: 120-150ms
  easing: ease-out
  properties: [opacity, transform]
components:
  button-primary: { bg: "{colors.primary}", fg: "{colors.primary-foreground}", height: "{sizes.control}", radius: "{rounded.base}" }
  input: { border: "1px {colors.input}", height: "{sizes.control}", radius: "{rounded.base}" }
  card: { bg: "{colors.card}", border: "1px {colors.border}", radius: "{rounded.base}", padding: "{spacing.card-padding}" }
  tabs: { track: "{colors.background}", active: "{colors.card}", height: "{sizes.tab-height}" }
---

# Helpdesk DESIGN.md

The rules every screen follows. Agents building UI read this first and use only these values.
Code version of the tokens: [`theme.css`](theme.css) (Tailwind 4 + shadcn/ui). Visual reference: the
[design canvas](https://claude.ai/artifact/CRMGKsevGRbiseA9KDBaWc) ("Chosen" and "Theme sample"
artboards). Format follows the open DESIGN.md spec (YAML tokens above, prose below).

Location: this file moves to `packages/ui/DESIGN.md` when that package is scaffolded.

## Overview

Calm, neutral and light, with one emerald accent and comfortable spacing. Agents work in it all
day, so nothing competes with the ticket they are answering. The look came from Mohsin's choices
on 8 Dec 2026: calm and neutral (B), light first (A), 8 px corners (B), one accent `#047857` (A).

Principles:

1. **One main task per screen.** Each screen has one obvious primary action.
2. **Space separates, lines don't.** Use gaps first, a 1 px border second, never heavy boxes or shadows.
3. **Colour means something.** Emerald is for primary actions, links, focus and "active".
   Amber means "due soon", red means "overdue" or "destructive". Everything else is grey.
   Colour is never the only signal: always pair it with a word.
4. **Details on the side, never in the way.** Customer details live in the right panel,
   suggestions sit inside the reply box, and admin explanations sit beside the fields.
5. **Words over icons,** except in the left rail, where icons show their name as a tooltip.

## Colors

- App background is `background` (#F1F5F9). Content sits on white `card`s with a `border`.
- Text is `foreground`; secondary text, labels and metadata are `muted-foreground` (#475569).
  Never use lighter grey for text: #64748B fails contrast on the app background.
- Field borders use `input` (#7F8DA3, 3.4:1) so fields are visible to everyone (WCAG 1.4.11).
  Card borders and dividers use the lighter `border` (#E2E8F0).
- Selected row: `accent` background with `selected-border`. Active rail item: `accent` with
  `accent-foreground`.
- Status badges: Open = accent; Pending and Solved = background with #334155 text;
  Due soon = warning; Overdue = danger-soft.
- Internal notes: `note` background with `note-border`, labelled "Internal note".
- All text pairs above meet WCAG 2.2 AA (4.5:1); primary on white is 5.5:1.

## Typography

Inter only, three weights. Use the scale names, not ad hoc sizes. Body text is 15 px on 1.5 line
height. Sentence case everywhere; no all-caps labels. Numbers in tables use tabular figures.

## Layout

- **Agent workspace:** icon rail (72 px) · ticket list card (380 px) · conversation card (flexible,
  min 460 px) · customer panel (300 px, always open on desktop). 24 px page gutter and gaps.
- **Rail:** icons only (Lucide, 20 px, 1.8 stroke), 44 px targets, name as a tooltip on hover and
  focus, and as the accessible name. Order: Inbox, Customers, Help centre, Reports, Settings;
  avatar with status dot at the bottom.
- **Ticket list:** title and "New ticket" button, search (Ctrl K from anywhere), then segmented
  tabs **Open / Later / Done** with counts, then items: subject (one line, ellipsis), time,
  customer · channel, SLA badge.
- **Ticket view:** subject, then a row of labelled facts (Status, Priority, Assignee, First reply
  due), then the thread, then the reply box. Customer messages on `muted`, notes on `note`.
- **Customer panel:** profile card (name, location, email, phone, customer since, orders, tags),
  tickets raised (open and solved counts, recent tickets), suggested articles.
- **Admin settings:** explanation on the left, fields in a card on the right; at most two levels
  of navigation.
- **Help centre and portal:** one centred column, max 720 px reading width.
- **Below 1024 px:** customer panel moves behind a "Customer" button; below 768 px the list and
  ticket become separate screens and the rail becomes a bottom bar.

## Elevation & Depth

Flat. Cards use a 1 px `border`, no shadow. Only floating layers (menus, popovers, dialogs,
tooltips) get a shadow (`shadow-md`). Tooltips are #0F172A with white 13 px text.

## Shapes

8 px radius on cards, buttons, inputs and menus; 6 px on segmented-tab buttons inside a track;
fully round on badges, avatars and status dots.

One exception: the customer-facing chat widget uses 16 px on its panel and 12 px on message
bubbles, with a round launcher, because it sits on the customer's own site and should read as
friendly there. Everything inside the agent app and admin stays at 8 px.

## Motion & Micro-interaction

Default to stillness. 120 to 150 ms ease-out, on opacity and transform only, to show a change
(tooltip, menu, panel). No bounce, no parallax, no pulsing. Respect reduced motion.

## Voice & Content Strategy

Plain English, sentence case, short labels that say what happens ("Send and close", not
"Submit"). Every UI string goes through `packages/i18n`. Demo data uses synthetic people at
`@example.com` and `+44 7700 900xxx`.

## Components

shadcn/ui on Radix, themed only through `theme.css`. Changes from shadcn defaults:

| Component | Rule |
| --- | --- |
| Button | Default height 40 px (shadcn's is 36); sm 36, lg 44. Variants: primary, secondary, outline, ghost, destructive. One primary per area. |
| Input, Select, Textarea | 40 px high, `input` border, label above (14 px medium), help text below (13 px muted), error text in `destructive` with `aria-invalid`. |
| Tabs | Segmented: `background` track, white active tab, 36 px buttons, counts in the label. |
| Badge | 12 px medium, fully round, colours per Colors section. |
| Card | White, 1 px border, 8 px radius, 20 px padding. |
| Table | 44 px header on `muted`, 52 px rows, 1 px dividers, 14 px text. |
| Tooltip | Used for icon-only controls; never hides essential information. |
| Focus | 2 px `ring` outline with 2 px offset on every interactive element. |
| Switch | 44 x 26 px, `primary` when on, slate 400 when off, always with a visible label. New rules start off. |
| Side sheet | 480 px from the right, for adding or editing one item, or reading an article, while the page stays visible. Prefer a side sheet to navigating away. |
| Dialog | 480 to 520 px, one decision. Destructive dialogs: red primary, typed confirmation, focus starts on Cancel. |
| Alert bar | The default way to tell people something (UAT round 1). Shown next to what they just did, full width of that area: icon + one sentence + optional action (Undo) + dismiss. Success `accent` with emerald text, error red 50 with `destructive` text, info blue 50, warning amber 50. Errors stay until fixed; success stays until dismissed or the next action. |
| Toast | Only for confirmations with no on-screen place to show them (a settings save). Top centre, `foreground` background, 4 s. Never at the bottom: on tall pages it is off screen. |
| Field errors | Inline under the field, red text plus red outline and `aria-invalid`. No error summary at the top of a form. |
| Completed action | A button that has done its job changes state (green, "Copied", "Transcript sent!", "Linked") and, where it can't be used again, disappears. Next steps stay disabled until the required step is done. |
| Ticket tabs | Tickets an agent opens stay as tabs above the ticket card: number + subject, close with ×. |
| Thumbs feedback | The chosen thumb fills (green up, red down), then both are replaced by "Thanks for the feedback". |
| Status words | Presence and live states always show a word next to the dot (Live, Online, Away, Offline) and a one-line meaning. |
| Empty state | Centred icon in an `accent` circle, one line saying why it's empty, one line saying what will appear. |
| Rule builder | Rows of field, operator, value; a plain-English sentence above that reads the rule back. Shared by triggers, automations, views, macros and SLA. |
| Charts | One hue (`primary`) for one series, 4 px rounded bar tops, hover tooltip, "Show as table" toggle; no legend for one series. |

### Layouts

- **Agent app:** 72 px icon rail with tooltips (Home first, then Inbox, Customers, Knowledge base, Reports, Settings), then up to three cards (list 380, content, side panel 300). The customer side panel can fold into a 44 px strip. Home is a dashboard: four count tiles, Needs you now, Your views, For you.
- **Settings:** rail, 240 px settings menu, one column up to 760 px (tables up to 1040 px). One job per page; the chat widget page is the only two-pane page (settings plus live preview).
- **Sign in and sign up:** centred 440 px card on `background`, product or tenant logo above.
- **Customer side (help centre, form, requests, profile):** white page, 72 px header with the tenant's logo and brand colour (emerald by default), reading column up to 720 px, no rail.
- **Emails:** text-first, 600 px wide, tenant name and logo at the top, one button at most, "Reply above this line" marker on emails that accept replies.

## Do's and Don'ts

- Do use the tokens above; don't invent spacing, colours, radii or font sizes.
- Do keep touch targets at least 44 px where people tap (rail, mobile, widget).
- Do pair every status colour with a word.
- Don't add shadows to cards, gradients, glows or decorative illustrations in the agent app.
- Don't put more than three columns of content on one screen.
- Don't show AI features as banners; AI suggestions live inside the reply box and appear on request.
