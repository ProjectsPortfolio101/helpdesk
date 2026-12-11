---
version: "1.0"
name: Helpdesk
updated: 2026-12-11
status: "in force. Approved by Mohsin on 10 and 11 Dec 2026 (decisions 14 to 19 and 21 to 26)"
# Direction A, calm and refined (decision 14): every look value below is the value of
# version 0.1 (8 Dec 2026), confirmed, except these. Decision 21 added brand-foreground-dark.
# Decision 22 added the dot of a badge: accent-dot, warning-dot, secondary-dot and sizes.badge-dot.
# Decision 23 set the words of the neutral badge in muted-foreground (components.badge-neutral).
# Decision 26 added two badges, components.badge-pending and components.badge-waiting, and the
# six colours they are made of.
# Decisions: docs/planning/chat-redesign-decisions.md.
colors:                                   # hex is the master (token-hex-master)
  background: "#F1F5F9"
  foreground: "#0F172A"
  card: "#FFFFFF"
  card-foreground: "{colors.foreground}"
  popover: "{colors.card}"
  popover-foreground: "{colors.foreground}"
  muted: "#F8FAFC"
  muted-foreground: "#475569"
  primary: "#047857"
  primary-foreground: "#FFFFFF"
  secondary: "#F1F5F9"
  secondary-foreground: "#0F172A"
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
  brand-foreground-dark: "#000000"          # the dark choice of text on a tenant's brand colour (widget-brand-contrast)
  accent-dot: "#059669"                     # the dot of the positive badge (comp-badge)
  warning-dot: "#D76F04"                    # the dot of the warning badge (comp-badge)
  secondary-dot: "#64748B"                  # the dot of the neutral badge (comp-badge)
  pending: "#DBEAFE"                        # the fill of the pending badge (comp-badge)
  pending-foreground: "#1E40AF"             # the word of the pending badge (comp-badge)
  pending-dot: "#2563EB"                    # the dot of the pending badge (comp-badge)
  waiting: "#FAE8FF"                        # the fill of the waiting badge (comp-badge)
  waiting-foreground: "#701A75"             # the word of the waiting badge (comp-badge)
  waiting-dot: "#7E2998"                    # the dot of the waiting badge (comp-badge)
typography:
  family: "Inter, ui-sans-serif, system-ui, sans-serif"   # Inter is served by the app itself (type-font-source)
  family-widget: "ui-sans-serif, system-ui, sans-serif"   # the system font: the widget loads no font file (widget-font)
  weights: { regular: 400, medium: 500, semibold: 600 }
  scale:
    help-centre-title: { size: 30px, line: 1.2, weight: 600 }
    page-title: { size: 24px, line: 1.25, weight: 600 }
    ticket-subject: { size: 20px, line: 1.3, weight: 600 }
    card-heading: { size: 18px, line: 1.4, weight: 600 }
    body: { size: 15px, line: 1.5, weight: 400 }
    body-sm: { size: 14px, line: 1.5, weight: 400 }
    field-label: { size: 14px, line: 1.5, weight: 500 }
    label: { size: 13px, line: 1.4, weight: 400 }
    caption: { size: 12px, line: 1.4, weight: 500 }
rounded:
  base: 8px
  sm: 4.8px
  md: 6.4px
  full: 9999px
  widget: 16px
  widget-bubble: 12px     # message bubbles, the main button and fields of the widget (widget-shape)
shadows:
  floating: "shadow-md" # Tailwind's shadow-md; the only shadow in the product
spacing:
  scale: [4, 8, 12, 16, 20, 24, 32, 40, 48, 64]
  within-group: 8-12px
  between-groups: 16-24px
  card-padding: 20px
  page-gutter: 24px
  workspace-gap: 16px   # bound by layout-width-budget
icons:
  set: Lucide
  size: 20px
  stroke: 1.8
sizes:
  # Density.
  control-sm: 36px
  control: 40px
  control-lg: 44px
  tab-height: 36px
  table-header: 44px
  table-row: 52px
  inbox-list-item: 76px
  switch-width: 44px
  switch-height: 26px
  badge-dot: 8px
  # Layout. The first four are bound by layout-width-budget.
  rail: 72px
  inbox-list: 380px
  open-item-min: 460px
  customer-panel: 300px
  bottom-bar: 64px
  side-sheet: 480px
  dialog-min: 480px
  dialog-max: 520px
  settings-menu: 240px
  settings-column-max: 760px
  settings-table-max: 1040px
  auth-card: 440px
  customer-header: 72px
  reading-max: 720px
  email-max: 600px
  # Accessibility: floors set by WCAG 2.2 (a11y-targets, a11y-focus-ring, a11y-state-indicator).
  target-min: 24px
  target-touch: 44px
  focus-ring: 2px
  focus-offset: 2px
  state-bar: 3px
breakpoints:              # Tailwind's own md, lg and xl; no others (layout-breakpoints)
  md: 768px
  lg: 1024px
  xl: 1280px
motion:
  duration: 120-150ms
  easing: ease-out
  properties: [opacity, transform]
  toast-visible: 4s
components:               # the one home of every colour and size composition (doc-one-home)
  button-primary: { bg: "{colors.primary}", fg: "{colors.primary-foreground}", height: "{sizes.control}", radius: "{rounded.base}" }
  button-secondary: { bg: "{colors.secondary}", fg: "{colors.secondary-foreground}", height: "{sizes.control}", radius: "{rounded.base}" }
  button-outline: { bg: "{colors.card}", fg: "{colors.foreground}", border: "1px {colors.input}", height: "{sizes.control}", radius: "{rounded.base}" }
  button-ghost: { bg: "none", fg: "{colors.foreground}", height: "{sizes.control}", radius: "{rounded.base}" }
  button-destructive: { bg: "{colors.destructive}", fg: "{colors.primary-foreground}", height: "{sizes.control}", radius: "{rounded.base}" }
  button-done: { bg: "{colors.accent}", fg: "{colors.accent-foreground}", height: "{sizes.control}", radius: "{rounded.base}" }
  link: { fg: "{colors.primary}" }
  input: { bg: "{colors.card}", fg: "{colors.foreground}", border: "1px {colors.input}", height: "{sizes.control}", radius: "{rounded.base}" }
  field-label: { fg: "{colors.foreground}", type: "{typography.scale.field-label}" }
  field-help: { fg: "{colors.muted-foreground}", type: "{typography.scale.label}" }
  field-error: { fg: "{colors.destructive}", border: "1px {colors.destructive}", type: "{typography.scale.label}" }
  card: { bg: "{colors.card}", border: "1px {colors.border}", radius: "{rounded.base}", padding: "{spacing.card-padding}" }
  tabs: { track: "{colors.background}", active: "{colors.card}", height: "{sizes.tab-height}", radius: "{rounded.md}", active-outline: "1px {colors.input}" }
  badge: { radius: "{rounded.full}", type: "{typography.scale.caption}", dot-size: "{sizes.badge-dot}", dot-radius: "{rounded.full}", dot-gap: "4px, a step of {spacing.scale}" }
  badge-positive: { bg: "{colors.accent}", fg: "{colors.accent-foreground}", dot: "{colors.accent-dot}" }
  badge-neutral: { bg: "{colors.secondary}", fg: "{colors.muted-foreground}", dot: "{colors.secondary-dot}" }
  badge-warning: { bg: "{colors.warning}", fg: "{colors.warning-foreground}", dot: "{colors.warning-dot}" }
  badge-danger: { bg: "{colors.danger-soft}", fg: "{colors.danger-soft-foreground}", dot: "{colors.destructive}" }
  badge-pending: { bg: "{colors.pending}", fg: "{colors.pending-foreground}", dot: "{colors.pending-dot}" }
  badge-waiting: { bg: "{colors.waiting}", fg: "{colors.waiting-foreground}", dot: "{colors.waiting-dot}" }
  alert-success: { bg: "{colors.accent}", fg: "{colors.accent-foreground}", radius: "{rounded.base}" }
  alert-error: { bg: "{colors.danger-soft}", fg: "{colors.danger-soft-foreground}", radius: "{rounded.base}" }
  alert-warning: { bg: "{colors.warning}", fg: "{colors.warning-foreground}", radius: "{rounded.base}" }
  alert-info: { bg: "{colors.muted}", fg: "{colors.foreground}", border: "1px {colors.border}", radius: "{rounded.base}" }
  tooltip: { bg: "{colors.foreground}", fg: "{colors.background}", type: "{typography.scale.label}", radius: "{rounded.base}", shadow: "{shadows.floating}" }
  toast: { bg: "{colors.foreground}", fg: "{colors.background}", radius: "{rounded.base}", shadow: "{shadows.floating}" }
  switch: { width: "{sizes.switch-width}", height: "{sizes.switch-height}", on: "{colors.primary}", off: "{colors.input}", thumb: "{colors.card}", radius: "{rounded.full}" }
  row-selected: { bg: "{colors.accent}", border: "1px {colors.selected-border}", bar: "{sizes.state-bar} {colors.primary}, start edge" }
  rail: { bg: "{colors.card}", border: "1px {colors.border}, end edge", width: "{sizes.rail}" }
  bottom-bar: { bg: "{colors.card}", border: "1px {colors.border}, top edge", height: "{sizes.bottom-bar}" }
  rail-item: { fg: "{colors.muted-foreground}", size: "{sizes.target-touch}", radius: "{rounded.base}" }
  rail-item-current: { bg: "{colors.accent}", fg: "{colors.accent-foreground}", bar: "{sizes.state-bar} {colors.primary}, start edge" }
  focus: { outline: "{sizes.focus-ring} {colors.ring}", offset: "{sizes.focus-offset}" }
  internal-note: { bg: "{colors.note}", border: "1px {colors.note-border}", fg: "{colors.foreground}" }
  message-customer: { bg: "{colors.muted}", fg: "{colors.foreground}" }
  table: { header-bg: "{colors.muted}", header-height: "{sizes.table-header}", row-height: "{sizes.table-row}", divider: "1px {colors.border}", type: "{typography.scale.body-sm}" }
  empty-icon: { bg: "{colors.accent}", fg: "{colors.accent-foreground}", radius: "{rounded.full}" }
  skeleton: { bg: "{colors.secondary}", radius: "{rounded.sm}" }
  thumb-up-chosen: { fg: "{colors.primary}" }
  thumb-down-chosen: { fg: "{colors.destructive}" }
  chart-series: { fill: "{colors.primary}", bar-top-radius: "{rounded.sm}" }
  widget-panel: { bg: "{colors.card}", radius: "{rounded.widget}", shadow: "{shadows.floating}" }
  widget-bubble: { radius: "{rounded.widget-bubble}" }
  widget-launcher: { bg: "tenant brand colour", fg: "brand text (widget-brand-contrast)", radius: "{rounded.full}", size: "at least {sizes.target-touch}" }
  widget-header: { bg: "tenant brand colour", fg: "brand text (widget-brand-contrast)" }
  widget-message-visitor: { bg: "tenant brand colour", fg: "brand text (widget-brand-contrast)" }
  widget-message-agent: { bg: "{colors.card}", fg: "{colors.foreground}", border: "1px {colors.border}" }
  widget-button-main: { bg: "tenant brand colour", fg: "brand text (widget-brand-contrast)", height: "{sizes.control-lg}", radius: "{rounded.widget-bubble}" }
  widget-field: { bg: "{colors.card}", fg: "{colors.foreground}", border: "1px {colors.input}", height: "{sizes.control-lg}", radius: "{rounded.widget-bubble}" }
---


# Helpdesk DESIGN.md

The rules every screen follows. An agent building UI reads "How to read this file" first, then the section for
what it is building, and uses only the values in the front matter above. Code version of the
tokens: [`theme.css`](theme.css) (Tailwind 4 + shadcn/ui). Words: [`glossary.md`](glossary.md).
The format follows the open DESIGN.md spec: YAML tokens above, sections below.

## How to read this file

### The three strength words

| Word | Means | If a screen breaks it |
| --- | --- | --- |
| **MUST** | Required. | It fails review. The only way round is to change this file first (`doc-change-process`). |
| **SHOULD** | The default. | It passes only if the PR gives the rule ID and the reason under "Deviations from DESIGN.md". |
| **NEVER** | Banned. As strong as MUST. | It fails review. No reason is accepted; if it seems necessary, stop and ask (`doc-stop-and-ask`). |

Every rule is a table row with an ID and one of these words in its Strength column. A NEVER written
inside a MUST row is part of that rule and binds as strongly. A line outside a rule row is context,
not a rule, and nothing may be built or refused on the strength of it.

### Rules about the rules

| ID | Strength | Rule |
| --- | --- | --- |
| `doc-one-home` | MUST | Every rule has one ID and is stated in one place: its row. Other sections, screen specs, PRs and reviews cite the ID and NEVER restate the rule in other words. Design values (colours, sizes, spacing, radii, type, timings) live only in the front matter, and rules name the token. A threshold set by WCAG or by the PRD is written in the one rule that cites it. |
| `doc-precedence` | MUST | If two parts of this file seem to disagree, the order is: front matter value, then rule row, then example pair, then context prose. The disagreement is a defect: report it to the orchestrator in the same PR. |
| `doc-sources` | MUST | Above this file rank the story, `docs/prd/PRD.md`, accepted ADRs and `CLAUDE.md`. An approved screen spec in `docs/design/specs/` adds detail to this file and NEVER overrides one of its MUST or NEVER rules. If any of them disagree with this file, stop and report; do not choose. |
| `doc-stop-and-ask` | MUST | If a screen needs a value, component, state or pattern this file does not give, or anything listed under Known gaps, stop and ask the orchestrator. NEVER fill the gap with a new value or with a pattern from another product or design guide. |
| `doc-report-deviations` | MUST | The PR body lists every place the build differs from this file or from the screen spec, each with the rule ID and the reason, under the heading "Deviations from DESIGN.md". "None" is written out when there are none. |
| `doc-ids-stable` | MUST | A rule ID is never renamed and never reused. A rule that is removed is listed under "Retired IDs" at the end of this file with the version that removed it. |
| `doc-change-process` | MUST | This file and `theme.css` change only through a proposal in `docs/design/proposals/` that Mohsin has approved, in a commit of their own that raises `version` and `updated`. |
| `doc-shadcn-defaults` | MUST | Where this file is silent on a property inside a shadcn/ui component (the padding of a menu item, the caret of a select), the shadcn default stands as themed by `theme.css`. Where it is silent on which component or pattern to use, `doc-stop-and-ask` applies. |

### Tokens

| ID | Strength | Rule |
| --- | --- | --- |
| `token-hex-master` | MUST | The hex values in the front matter are the master copy of every colour. Contrast is computed from the hex. |
| `token-css-derived` | MUST | `theme.css` holds the same colours converted to OKLCH, under the same names, each with its hex in a comment on the same line. A colour changes in the front matter first and `theme.css` is derived from it in the same commit. NEVER edit an OKLCH value by hand, and NEVER leave a variable in one file that the other does not have. |
| `token-names-only` | NEVER | Write a hex value, a palette name or a shade name (a colour word, with or without a number) in a rule, a screen spec or a component. Name the token. The front matter is the only place a colour value is written. The one exception: the words PRD CHT-01 fixes for a tenant's brand colour are quoted, in quotation marks, in `widget-brand-contrast` and nowhere else. |
| `token-no-new` | NEVER | Add a token, or a value outside the front matter, without an approved proposal. A new status is shown with a word, an icon and the existing meanings (`color-meaning`), not a new colour. |
| `token-in-use` | MUST | Every token in the front matter is used by at least one rule or component entry. A token with no use is removed in the next version. |

### The visual direction

Mohsin chose direction A, calm and refined, on 10 Dec 2026 (decision 14; decisions are numbered as
in `docs/planning/chat-redesign-decisions.md`). It confirms the look values of version 0.1: every
colour, the type family and scale, the radii, the one shadow, the spacing scale, the icon style and
the density heights. Decision 21 added one colour, `brand-foreground-dark`. Decision 22 added the
dot of a badge: three colours (`accent-dot`, `warning-dot`, `secondary-dot`) and one size
(`sizes.badge-dot`); decision 24 set the gap between the dot and the word. Decision 23 set the
words of the neutral badge in `muted-foreground`. Decisions 25 and 26 gave Pending and Waiting a
badge each, made of six colours (`pending`, `pending-foreground`, `pending-dot`, `waiting`,
`waiting-foreground`, `waiting-dot`); since then the neutral badge of decision 23 is used for
Solved and no longer for Pending. Nothing in this file is waiting for a decision except what is
listed under Known gaps, and a value changes only as `doc-change-process` says.

### `theme.css` follows this file

`theme.css` is derived (`token-css-derived`). It holds every colour as a variable with its hex in a
comment on the same line, and gives every other token a Tailwind utility, so that no rule needs a
value in square brackets (`code-no-arbitrary-values`):

| Token | Utility | Example |
| --- | --- | --- |
| `colors.<name>` | the colour utilities of that name | `bg-card`, `text-muted-foreground`, `border-input` |
| `typography.scale.<name>` | `text-<name>`, which sets size, line height and weight together | `text-body`, `text-page-title` |
| `typography.family`, `typography.family-widget` | `font-sans`, `font-widget` | |
| `sizes.<name>`, and the named values of `spacing` | the width, height and spacing utilities of that name | `w-rail`, `h-control`, `min-w-open-item-min`, `p-card-padding`, `px-page-gutter` |
| `spacing.scale` | Tailwind's own spacing steps, one step for every 4 px | `p-2` (8 px), `p-4` (16 px) |
| `rounded.base`, `rounded.md`, `rounded.sm`, `rounded.full` | `rounded-lg`, `rounded-md`, `rounded-sm`, `rounded-full` | |
| `rounded.widget`, `rounded.widget-bubble` | `rounded-widget`, `rounded-widget-bubble` | |
| `shadows.floating` | `shadow-floating` | |
| `sizes.state-bar` | the border utility of that thickness, at the edge the component entry names | `border-s-3` |
| `sizes.focus-ring`, `sizes.focus-offset` | none: `theme.css` draws `components.focus` on every focused element | |
| `breakpoints.*` | Tailwind's own `md:`, `lg:` and `xl:` | |

Lengths in `theme.css` are written in rem, with the px of this file beside them, so that the
regions and the breakpoints they are measured against (`layout-width-budget`) grow together when a
person has set a larger text size in their browser. These utilities were written before Tailwind
was installed in the repository and have not been compiled. If one does not exist when
`packages/ui` is built, that is a defect in `theme.css` to report (`doc-precedence`), not a reason
to write a value by hand.

## Overview

This section is context, not rules. Each idea names the rules that enforce it.

Agents (the people) work in this product all day, between a dozen other jobs, so nothing on a
screen competes with the customer's message. The look is direction A, calm and refined: light
first, neutral surfaces, one accent, comfortable spacing (decision 14).

1. **One main task per screen.** One obvious primary action (`comp-button-one-primary`).
2. **Colour means something.** One accent for action, selection and focus; one colour family for
   "time is running out" and for a lost connection; one for "overdue, failed, destructive"; one
   for a ticket that is waiting for the customer and one for a chat that no agent has yet, each
   only inside its badge; everything else neutral, and never colour alone (`color-one-accent`,
   `color-meaning`, `color-never-alone`).
3. **Space separates, lines don't.** Gaps first, a thin border second, no heavy boxes
   (`elev-flat`, `layout-spacing`).
4. **Details on the side, never in the way.** Customer details sit in the panel at the end edge,
   suggestions inside the reply box, admin explanations beside the fields
   (`layout-customer-panel`, `comp-ai-suggestions`, `layout-settings`).
5. **Words over icons,** except in the rail (`comp-words-over-icons`, `nav-rail-items`).
6. **The unhappy states are designed first.** Empty, loading, error and lost connection each have
   one named component (the States section).
7. **Chat and tickets are one family.** One rail, one inbox, one set of tokens, one thread anatomy
   (`nav-landing`, `inbox-filters`, `layout-thread`).

## Colors

| ID | Strength | Rule |
| --- | --- | --- |
| `color-roles` | MUST | Each colour token is used only for the role in the roles table below. A token is NEVER used for another role because its value happens to fit. |
| `color-one-accent` | NEVER | Introduce a second accent. The accent family is `primary`, `accent`, `accent-foreground`, `accent-dot`, `selected-border` and `ring`. The pending family and the waiting family (`color-meaning`) are status colours, not accents: each appears only inside its own badge (`comp-badge`), NEVER on a link, a button, an alert bar, an icon or any other part of a screen. There is no information colour: information is neutral (`components.alert-info`). |
| `color-accent-use` | MUST | The accent family is used only for: the primary action; links; the focus ring; the selected, current or on state; positive status ("Open", success, a completed action); the one series of a chart; and the icon circle of the Empty component. NEVER for anything else: no accent headers, large fills, illustrations or decorative icons. |
| `color-meaning` | MUST | The warning family (`warning`, `warning-foreground`, `warning-dot`) has two meanings and no other: time is running out (due soon, a customer waiting for a reply), and the app has lost its live connection, so what is on screen may be out of date (`state-connection-lost`). The danger family (`destructive`, `danger-soft`, `danger-soft-foreground`) means overdue, failed or destructive. The pending family (`pending`, `pending-foreground`, `pending-dot`) has one meaning and no other: a ticket that is waiting for the customer (the status Pending). The waiting family (`waiting`, `waiting-foreground`, `waiting-dot`) has one meaning and no other: a chat that no agent has yet (the status Waiting), which is NEVER shown in the warning family. Everything else is neutral. NEVER use any of these four families for anything else. |
| `color-never-alone` | MUST | Colour is never the only signal. Every status colour is paired with a word, and every state also has its attribute in the accessibility tree (`a11y-state-indicator`). WCAG 1.4.1. |
| `color-status-map` | MUST | A status uses the badge entry with its meaning, which gives the badge its fill, the colour of its word and the colour of its dot (`comp-badge`): Open uses `components.badge-positive`; Pending uses `components.badge-pending`; Solved uses `components.badge-neutral`; Waiting uses `components.badge-waiting`; Due soon uses `components.badge-warning`; Overdue uses `components.badge-danger`. A status not listed here uses `components.badge-neutral` until a proposal maps it. |
| `color-text` | MUST | Running text is `foreground`. Secondary text, labels, metadata and placeholders are `muted-foreground`. Any other text colour comes from a `components.*` entry. NEVER introduce a lighter neutral for text. |
| `color-surfaces` | MUST | The app canvas is `background`. Content sits on `card` surfaces with a `border`. Customer messages sit on `muted` (`components.message-customer`). |
| `color-surfaces-workspace` | MUST | In the agent workspace `background` shows only between and around the regions. The rail is `components.rail` and the bottom bar is `components.bottom-bar`: each is `card` with a line in `border` on the edge that faces the content, and neither has a radius. The inbox list is one `components.card` that fills its region, with its header, filters and rows inside it. The open item is one `components.card` that fills its region below the tabs of `comp-item-tabs`, which sit on `background`; the thread and the reply box are inside that card. Shown as a region (`layout-fold-xl`), the customer panel has no surface of its own: its cards (`layout-customer-panel`) sit on `background`, one `spacing.workspace-gap` apart; opened as a side sheet, they sit on the `popover` of the sheet. NEVER give a region another surface. |
| `color-field-border` | MUST | The boundary of a control a person types in or switches (input, select, textarea, outline button, switch when off) is `input`. Card borders and dividers are `border`. NEVER use `border` as the only boundary of a control. WCAG 1.4.11. |
| `color-pairs` | MUST | Text and icons are set only in a pair listed in the contrast table below. A pair that is not in the table is not allowed until it is added by a proposal with its computed ratio. The one pair the table cannot hold is text on a tenant's brand colour, which is not a token: `widget-brand-contrast` sets it. |
| `color-no-opacity-shades` | NEVER | Make a new shade by putting opacity on a colour token (`bg-primary/10`, `text-foreground/60`, `outline-ring/50`). The contrast table no longer applies to the result. The one exception is the generated hover, pressed and disabled classes that `comp-generated-source` leaves in place. |

### Roles table (part of `color-roles`)

| Token | Role | Sits on, or carries |
| --- | --- | --- |
| `background` | App canvas; the track of segmented tabs; the thread of the widget | carries `foreground`, `muted-foreground` |
| `card` | Content surface; the rail and the bottom bar; inputs; the selected tab; the thumb of a switch | carries `card-foreground`, `muted-foreground`, `primary` |
| `card-foreground`, `popover-foreground` | Text on `card` and on `popover`; each refers to `foreground` | on its own surface |
| `popover` | Menus, popovers, dialogs, side sheets | carries `popover-foreground`, `muted-foreground` |
| `muted` | Customer messages; table headers; the information alert bar | carries `foreground`, `muted-foreground` |
| `foreground` | Text; the surface of tooltips and toasts | on every surface; carries `background` |
| `muted-foreground` | Secondary text, labels, metadata, placeholders, resting rail icons; the words of the neutral badge | on `background`, `card`, `muted`, `accent`, `note`, `secondary` |
| `primary` | Primary action fill; links; the state bar; the switch when on; one chart series | carries `primary-foreground` |
| `primary-foreground` | Text and icons on `primary` and on `destructive`; the light choice of text on a tenant's brand colour (`widget-brand-contrast`) | on those three only |
| `brand-foreground-dark` | The dark choice of text, icons and focus ring on a tenant's brand colour (`widget-brand-contrast`) | on a tenant's brand colour only |
| `secondary` | Secondary button fill; neutral badge; skeleton blocks | carries `secondary-foreground` on the button, `muted-foreground` on the badge |
| `secondary-dot` | The dot of the neutral badge | on `secondary` only; never text |
| `accent` | Fill of the selected row, the current rail item, positive badge, success alert bar, empty-state icon circle | carries `accent-foreground`, `foreground` |
| `accent-foreground` | Text and icons on `accent` | on `accent` only |
| `accent-dot` | The dot of the positive badge | on `accent` only; never text |
| `selected-border` | Border of the selected row | on `accent`; decorative, never the indicator |
| `border` | Card borders, dividers | decorative, never the boundary of a control |
| `input` | Boundary of controls; the switch when off; the outline of the selected tab | on `card`, `background`, `muted` |
| `ring` | Focus ring | on every surface |
| `destructive` | Destructive button fill; field error text and outline; chosen thumb down; the dot of the danger badge | carries `primary-foreground`; as text on `card`, `background`, `muted`; as the dot on `danger-soft` |
| `warning`, `warning-foreground` | Warning badge and alert bar | always as this pair |
| `warning-dot` | The dot of the warning badge | on `warning` only; never text |
| `danger-soft`, `danger-soft-foreground` | Danger badge and error alert bar | always as this pair |
| `pending`, `pending-foreground` | Pending badge | always as this pair |
| `pending-dot` | The dot of the pending badge | on `pending` only; never text |
| `waiting`, `waiting-foreground` | Waiting badge | always as this pair |
| `waiting-dot` | The dot of the waiting badge | on `waiting` only; never text |
| `note`, `note-border` | Internal notes | carries `foreground`, `muted-foreground` |

### Contrast table (part of `color-pairs`)

Computed from the front matter hex with the WCAG 2.2 formula, by script, on 11 Dec 2026. Any
proposal that changes a hex carries this table recomputed.

| Foreground token | On token | Ratio | Needs | Use |
| --- | --- | --- | --- | --- |
| `foreground` | `background` / `card` / `muted` / `accent` / `note` | 16.30 / 17.85 / 17.06 / 16.95 / 17.22 | 4.5 | Text |
| `muted-foreground` | `background` / `card` / `muted` / `accent` / `note` | 6.92 / 7.58 / 7.24 / 7.19 / 7.31 | 4.5 | Secondary text |
| `muted-foreground` | `secondary` | 6.92 | 4.5 | The words of the neutral badge |
| `primary` | `card` / `background` / `muted` / `accent` | 5.48 / 5.01 / 5.24 / 5.21 | 4.5 | Links; also the state bar and focus ring (need 3) |
| `primary-foreground` | `primary` | 5.48 | 4.5 | Primary button |
| `primary-foreground` | `destructive` | 6.47 | 4.5 | Destructive button |
| `secondary-foreground` | `secondary` | 16.30 | 4.5 | Secondary button |
| `accent-foreground` | `accent` | 7.29 | 4.5 | Positive badge, success alert bar, current rail icon |
| `destructive` | `card` / `background` / `muted` | 6.47 / 5.91 / 6.18 | 4.5 | Field error text |
| `warning-foreground` | `warning` | 6.37 | 4.5 | Warning badge and alert bar |
| `danger-soft-foreground` | `danger-soft` | 6.80 | 4.5 | Danger badge, error alert bar |
| `pending-foreground` | `pending` | 7.15 | 4.5 | Pending badge |
| `waiting-foreground` | `waiting` | 8.62 | 4.5 | Waiting badge |
| `background` | `foreground` | 16.30 | 4.5 | Tooltip, toast |
| `input` | `card` / `background` / `muted` | 3.36 / 3.07 / 3.22 | 3 | Control boundary, switch when off, outline of the selected tab |
| `card` | `primary` / `input` | 5.48 / 3.36 | 3 | The thumb of a switch, on and off |
| `accent-dot` | `accent` | 3.58 | 3 | The dot of the positive badge |
| `secondary-dot` | `secondary` | 4.34 | 3 | The dot of the neutral badge |
| `warning-dot` | `warning` | 3.06 | 3 | The dot of the warning badge |
| `destructive` | `danger-soft` | 5.30 | 3 | The dot of the danger badge |
| `pending-dot` | `pending` | 4.24 | 3 | The dot of the pending badge |
| `waiting-dot` | `waiting` | 6.79 | 3 | The dot of the waiting badge |

Fills that do **not** reach 3:1 and so can never be the thing that shows a state
(`a11y-state-indicator`): `accent` on `card` 1.05, `selected-border` on `card` 1.28, `card` on
`background` 1.10, `border` on `card` 1.23, `secondary` on `card` 1.10.

A tenant's brand colour is not a token, so it has no row. Whatever the colour, the better of
`primary-foreground` and `brand-foreground-dark` on it is never under 4.58:1
(`widget-brand-contrast`).

## Typography

| ID | Strength | Rule |
| --- | --- | --- |
| `type-family` | MUST | One family, `typography.family`, in the three weights of `typography.weights`. NEVER add a family or a weight. The widget is the one exception (`widget-font`). |
| `type-font-source` | MUST | The first face of `typography.family` is served by the app itself, bundled when the app is built, for the agent app, admin, portal and help centre (decision 15). NEVER load a font from a font service or from any other host, on any surface: no stylesheet link, no `@import`, no script. Where a bundled file cannot reach (an email), the fallbacks in `typography.family` are used. The widget follows `widget-font`. |
| `type-scale-only` | MUST | Every piece of text uses one named entry of `typography.scale`, which fixes its size, line height and weight together. NEVER set a font size, line height or weight that is not one of those entries. |
| `type-scale-use` | MUST | `body` is the default for messages and paragraphs. `body-sm` is for table cells and secondary lines. `field-label` is for the label above a field. `label` is for help text, metadata and tooltips (it is not the label of a field). `caption` is for badges and the words under bottom-bar icons. `page-title` is the one `h1` of a screen; `card-heading` heads a card; `ticket-subject` is the title of the open item; `help-centre-title` is used only on the customer side. |
| `type-tabular` | MUST | Numbers that line up or change in place use tabular figures: table columns, counts in tabs and badges, timers and wait times. |
| `type-overflow` | MUST | Text never spills out of its container. A one-line field (a name, a subject, a tab) truncates with an ellipsis and keeps its full text as the accessible name. A message body wraps and breaks long words and addresses anywhere. Check with a 60-character name, a 2,000-character message and an unbroken 200-character address. |

## Layout

Positions are written as start and end, never left and right (`a11y-logical-sides`).

### Widths and folds

| ID | Strength | Rule |
| --- | --- | --- |
| `layout-breakpoints` | MUST | Layout changes at three widths only: `breakpoints.md`, `breakpoints.lg` and `breakpoints.xl`. NEVER add a breakpoint. |
| `layout-regions` | MUST | The agent workspace has four regions, in this order from the start edge: the rail (`sizes.rail`), the inbox list (`sizes.inbox-list`), the open item (all remaining width, never less than `sizes.open-item-min`) and the customer panel (`sizes.customer-panel`). From `breakpoints.md` up, one `spacing.workspace-gap` follows each region shown. |
| `layout-width-budget` | MUST | `sizes.rail` + `sizes.inbox-list` + `sizes.open-item-min` + `sizes.customer-panel` + 4 × `spacing.workspace-gap` is at most `breakpoints.xl`. A proposal that changes any of those six values shows the new sum and the worked check below. |
| `layout-fold-xl` | MUST | At `breakpoints.xl` and wider: all four regions are shown and the customer panel is open. |
| `layout-fold-lg` | MUST | From `breakpoints.lg` to just under `breakpoints.xl`: the rail, the inbox list and the open item are shown. The customer panel is closed; a "Customer" button in the open item's header opens it as a side sheet (`comp-side-sheet`). |
| `layout-fold-md` | MUST | From `breakpoints.md` to just under `breakpoints.lg`: the rail and one region are shown. The inbox list and the open item are separate screens: opening an item replaces the list, and "Back to inbox" returns to the list with focus on the row that was opened. The customer panel opens as in `layout-fold-lg`. |
| `layout-fold-sm` | MUST | Below `breakpoints.md`: as `layout-fold-md`, and the rail becomes the bottom bar (`nav-bottom-bar`). The one region shown fills the width with no gap at either side, and a side sheet fills the width. Back from an item opened by a direct link goes to the inbox list, not out of the app. |
| `layout-no-page-scroll` | MUST | The agent workspace fills the height of the viewport and the page itself never scrolls; each region scrolls inside itself. (A page scrollbar would take width the budget does not have.) |
| `layout-three-cards` | NEVER | Put more than three cards side by side. The rail is not a card. |
| `layout-spacing` | MUST | Every gap and padding is a value of `spacing.scale`: `spacing.within-group` inside a group, `spacing.between-groups` between groups, `spacing.card-padding` inside a card, `spacing.workspace-gap` in the agent workspace and `spacing.page-gutter` at the edges of every other page. |

Worked check for `layout-width-budget` and the folds, with today's values. Recompute it whenever
one of the tokens changes; if it and the front matter differ, the front matter is right
(`doc-precedence`).

| Viewport | Regions shown | Fixed parts | Open item gets | Passes |
| --- | --- | --- | --- | --- |
| 1,280 px | rail, list, open item, panel | 72 + 380 + 300 + 4 × 16 = 816 | 464 | yes: at least 460 |
| 1,279 px | rail, list, open item | 72 + 380 + 3 × 16 = 500 | 779 | yes |
| 1,024 px | rail, list, open item | 500 | 524 | yes |
| 1,023 px | rail, one region | 72 + 2 × 16 = 104 | 919 | yes |
| 768 px | rail, one region | 104 | 664 | yes |
| 375 px | one region, bottom bar | 0 | the full width | yes |

The budget itself: 72 + 380 + 460 + 300 + 4 × 16 = 1,276, which is at most 1,280.

### Navigation

| ID | Strength | Rule |
| --- | --- | --- |
| `nav-landing` | MUST | After signing in, an agent lands in the shared inbox. There is NEVER a Home item, a home page or a dashboard to land on (PRD WS-09). |
| `nav-rail-order` | MUST | The rail holds, from the top: Inbox, Customers, Knowledge base, Reports, Settings. NEVER add, remove, rename or reorder a rail item without a proposal. |
| `nav-rail-bottom` | MUST | At the bottom of the rail sit Notifications and, under it, the agent's avatar with a status dot and the status word. Notifications opens the agent's notification list (PRD WS-06) and is its way in at every width (`nav-bottom-bar`). |
| `nav-rail-items` | MUST | A rail item is an icon (`icons`) in a target of `sizes.target-touch`, with its name as a tooltip on hover and on focus and as its accessible name. A count on an item is part of that name ("Inbox, 3 unread") and shows "99+" above 99. |
| `nav-rail-current` | MUST | Exactly one rail item is current. It uses `components.rail-item-current` and carries `aria-current="page"`. |
| `nav-rail-permission` | MUST | An item the signed-in role may not use is not drawn. NEVER draw a rail item disabled or leading nowhere. |
| `nav-bottom-bar` | MUST | Below `breakpoints.md` the rail is replaced by a bottom bar `sizes.bottom-bar` high with four items, each a target of at least `sizes.target-touch` with its word under the icon in `typography.scale.caption`: Inbox, Customers, Notifications, More. More opens Knowledge base, Reports and Settings. |
| `nav-search` | MUST | Search opens with Ctrl K (Cmd K on a Mac) from anywhere in the agent app. NEVER give that shortcut to anything else. |

### Inbox

| ID | Strength | Rule |
| --- | --- | --- |
| `inbox-filters` | MUST | The inbox list has one row of filters above its items, in this order: All, Chats, Tickets, Ended (`comp-tabs`). NEVER show Open / Later / Done, and NEVER add a second row of filters: a ticket's status is chosen through lists (the PRD's views). |
| `inbox-header` | MUST | Above the filters, in this order: the list's title with the "New ticket" button, then search. |
| `inbox-row-ticket` | MUST | A ticket row is `sizes.inbox-list-item` high and shows: subject (one line, `type-overflow`), time, customer and channel, and the SLA badge (`color-status-map`). |
| `inbox-row-chat` | MUST | A chat row is the same height and shows who has the chat: "Waiting" with its queue and wait time, or the name of the agent who has it. NEVER show any other chat status (PRD WS-09). |
| `inbox-row-selected` | MUST | The row of the open item uses `components.row-selected` and carries `aria-current="true"`. |
| `inbox-live-stable` | MUST | A live list NEVER inserts, removes or reorders a row under the pointer or the keyboard focus. New rows wait behind a count ("3 new chats") that the agent chooses to show; a row's label changes in place. |

### Open item and customer panel

| ID | Strength | Rule |
| --- | --- | --- |
| `layout-thread` | MUST | A ticket and a chat share one anatomy, top to bottom: title, a row of labelled facts, the thread, the reply box. A ticket's facts are Status, Priority, Assignee and First reply due. Customer messages use `components.message-customer`; internal notes use `comp-internal-note`. |
| `layout-reply-box` | MUST | The reply box stays at the bottom of the open item, stays above the on-screen keyboard on touch devices, and NEVER covers the element that has focus (WCAG 2.4.11). |
| `layout-thread-scroll` | MUST | The thread stays at its newest message unless the agent has scrolled up; then new messages wait behind a "New messages" button and the thread does not move. |
| `layout-customer-panel` | MUST | The customer panel holds, in this order: the profile card (name, location, email, phone, customer since, orders, tags), tickets raised (open and solved counts, recent tickets), suggested articles. Nothing that belongs in it is shown in the thread or over it. |

### Other layouts

| ID | Strength | Rule |
| --- | --- | --- |
| `layout-settings` | MUST | A settings page is the rail, the settings menu (`sizes.settings-menu`) and one column up to `sizes.settings-column-max` wide (a table may reach `sizes.settings-table-max`). Each group of fields is a card with its plain-language explanation beside it at the start edge. One job per page, and at most two levels of navigation. The chat widget page is the only two-pane page (settings and a live preview). |
| `layout-auth` | MUST | Sign in and sign up are one centred card `sizes.auth-card` wide on `background`, with the product's or the tenant's logo above it. |
| `layout-customer-side` | MUST | The help centre, web form, requests and profile pages have no rail: a `card`-coloured page, a header `sizes.customer-header` high carrying the tenant's logo and brand colour (`primary` when the tenant has set none), and one centred reading column up to `sizes.reading-max` wide. |
| `layout-email` | MUST | Emails are text first and up to `sizes.email-max` wide, with the tenant's name and logo at the top, at most one button, and a "Reply above this line" marker on emails that accept replies. |

## Elevation & Depth

| ID | Strength | Rule |
| --- | --- | --- |
| `elev-flat` | MUST | A card is separated by the border of `components.card` and by space. NEVER put a shadow on a card, and NEVER use a gradient, a glow or a decorative illustration in the agent app. |
| `elev-floating` | MUST | Only floating layers (menus, popovers, dialogs, side sheets, tooltips, toasts and the widget panel) carry a shadow, and it is always `shadows.floating`. |

## Shapes

| ID | Strength | Rule |
| --- | --- | --- |
| `shape-radius` | MUST | Cards, buttons, inputs, menus, alert bars, dialogs and side sheets use `rounded.base`. A tab inside a track uses `rounded.md`. Badges and the dot inside them, avatars, status dots and switches use `rounded.full`. Skeleton blocks and the tops of chart bars use `rounded.sm`. The widget uses `widget-shape`. NEVER use another radius. |

## Motion & Micro-interaction

| ID | Strength | Rule |
| --- | --- | --- |
| `motion-change-only` | MUST | Motion is used only to show that something appeared, left or changed (a tooltip, a menu, a sheet, an alert bar). It lasts `motion.duration`, uses `motion.easing` and animates only `motion.properties`. |
| `motion-never` | NEVER | Bounce, parallax, pulse, shimmer, or any animation that loops, except the spinner inside a busy button (`state-loading-action`). Urgency is carried by words, by order and by `color-meaning`, NEVER by motion. |
| `motion-reduced` | MUST | When the person has asked for reduced motion, every transition and animation is removed, including the spinner; the words carry the state. |

## Voice & Content Strategy

| ID | Strength | Rule |
| --- | --- | --- |
| `voice-sentence-case` | MUST | Every label, heading, tab, button, badge, menu item and tooltip is in sentence case. NEVER use Title Case, all capitals or the `uppercase` utility, whatever another design guide does. |
| `voice-action-labels` | MUST | A button says what will happen, as a verb or a verb and a noun ("Send and close", "Create ticket"). NEVER "Submit", "OK", "Yes", "Continue" or "Click here". |
| `voice-i18n` | MUST | Every string comes from `packages/i18n` by key, and counts use ICU plurals. NEVER hard-code text in a component. |
| `voice-glossary` | MUST | Interface text, i18n keys and test names use the words in `docs/design/glossary.md`. NEVER use a word from its "Never say" column. |
| `voice-errors` | MUST | An error says what happened and what to do next, in one or two sentences. NEVER show an error code, a stack trace or "Something went wrong" on its own. |
| `voice-plain` | SHOULD | One idea per sentence, in words a new agent or a shopper would use. Internal names (IDs, field names, engineering words such as "conversation") stay out of the interface. |
| `voice-demo-data` | MUST | Example people in mockups, seeds, fixtures and screenshots are synthetic: `@example.com` addresses and `+44 7700 900xxx` numbers. |

## Components

Every colour and size of a component is in its `components.*` entry in the front matter. The rows
below say when a component is used and how it behaves.

| ID | Strength | Rule |
| --- | --- | --- |
| `comp-source` | MUST | Screens are built from the shadcn/ui (Radix) components in `packages/ui`, themed only through `theme.css`. On one of those components, `className` sets layout only (size, position, gap). NEVER set a colour, radius, shadow or type size on a component from inside a feature. |
| `comp-generated-source` | MUST | A shadcn/ui component is generated source, and once it is in `packages/ui` every rule of this file applies to it. Whoever adds one edits that source before it is committed: (1) the component's own focus styling is removed, that is `outline-none`, `outline-hidden` and every `focus:` or `focus-visible:` class that sets an outline, a ring, a border or a shadow (`ring-ring/50` is one), so that the `:focus-visible` rule of `theme.css` is the only thing that draws focus (`a11y-focus-ring`); (2) every other class that breaks a rule of this file is removed, or replaced with the utility of the component's entry (`comp-entries`); the likeliest are `color-no-opacity-shades`, `code-no-manual-dark`, `code-no-arbitrary-values`, `layout-breakpoints`, `type-scale-only`, `shape-radius`, `elev-floating` and `a11y-logical-sides`. Two things stay as generated: `outline-none` on a container that takes focus only so that reading starts there (the content of a dialog, a side sheet, a popover or a menu), and the hover, pressed and disabled classes, until `gap-hover-pressed` is closed. NEVER add other focus styling in its place. The PR that adds the component lists what was removed. |
| `comp-entries` | MUST | A component takes its colours, heights, radius and border from its `components.*` entry, and from nowhere else. |
| `comp-button-variants` | MUST | A button is one of five variants (`components.button-primary`, `components.button-secondary`, `components.button-outline`, `components.button-ghost`, `components.button-destructive`) at one of three heights (`sizes.control-sm`, `sizes.control`, `sizes.control-lg`); `sizes.control` is the default. |
| `comp-button-one-primary` | MUST | An area (a page, a card, a dialog, a side sheet, a bar) has at most one primary button. Every other action in it is secondary, outline or ghost. |
| `comp-words-over-icons` | MUST | A control carries a visible word. An icon may sit beside the word. Icon-only controls are allowed in four places only: rail items; close and dismiss buttons, including the close button of a tab; the two thumbs of `comp-thumbs`; and the widget launcher. Each has a tooltip and an accessible name (`comp-tooltip`, `a11y-names`). |
| `comp-field` | MUST | An input, select or textarea uses `components.input` (in the widget, `components.widget-field`: `widget-surfaces`) and has a visible label above it (`components.field-label`) and, where needed, help text below it (`components.field-help`). NEVER use the placeholder as the label. |
| `comp-field-error` | MUST | A field error is shown under its field with `components.field-error`; the field carries `aria-invalid="true"` and points to the message with `aria-describedby`. NEVER collect errors in a summary at the top of a form. |
| `comp-link` | MUST | A link uses `components.link`. A link inside a sentence is also underlined, so that it does not differ from the words around it by colour alone; a link that stands alone (in a list, a table cell or a menu) need not be. |
| `comp-tabs` | MUST | Tabs are segmented (`components.tabs`). A count is part of the tab's label. The selected tab carries the outline from `components.tabs` and `aria-selected="true"`. |
| `comp-badge` | MUST | A badge is `components.badge` in one of the six variants named by `color-status-map`. It always contains a dot and then a word, in that order from the start edge. The dot takes its size, radius and gap from `components.badge` and its colour from the entry of its variant. The dot is decoration: it carries `aria-hidden="true"`, and the word alone is what the badge says (`color-never-alone`). NEVER draw a badge without its word or without its dot. |
| `comp-card` | MUST | Content sits in `components.card`. |
| `comp-table` | MUST | A table uses `components.table`. |
| `comp-tooltip` | MUST | A tooltip (`components.tooltip`) only names an icon-only control. It NEVER holds information the person needs and cannot get another way. It appears on hover and on focus, stays while the pointer is on it, and closes with Esc (WCAG 1.4.13). |
| `comp-switch` | MUST | A switch (`components.switch`) always has a visible label and carries `aria-checked`. The switch of a newly created rule, trigger or automation starts off. |
| `comp-side-sheet` | MUST | A side sheet is `sizes.side-sheet` wide, comes from the end edge, and is for adding or editing one item, reading one article, or showing the customer panel where `layout-fold-lg` closes it, while the page stays visible behind it. It has a title, Esc closes it, and focus returns to what opened it (`a11y-focus-return`). |
| `comp-side-sheet-first` | SHOULD | Prefer a side sheet to navigating away from the page. |
| `comp-dialog` | MUST | A dialog is between `sizes.dialog-min` and `sizes.dialog-max` wide, has a title, and asks for one decision. |
| `comp-dialog-destructive` | MUST | In a dialog that destroys something, the confirming button is `components.button-destructive`, the person types a confirmation, and focus starts on Cancel. |
| `comp-alert-bar` | MUST | The alert bar is the default way to tell people something. It sits next to what they just did, across the full width of that area: an icon, one sentence, at most one action (such as Undo) and a dismiss button. It has four variants: `components.alert-success`, `components.alert-error`, `components.alert-warning` and `components.alert-info`. An error stays until it is fixed; a success stays until it is dismissed or the next action. |
| `comp-toast` | MUST | A toast (`components.toast`) is only for a confirmation that has no place on screen to be shown (a settings save). It appears at the top centre for `motion.toast-visible`. NEVER place it at the bottom, and NEVER use it for an error or for anything the person must act on. |
| `comp-completed-action` | MUST | A button that has done its job changes to `components.button-done` with a tick icon and a word in the past tense ("Copied", "Linked"); where it cannot be used again it is removed. A next step stays disabled until the step it needs is done. |
| `comp-item-tabs` | MUST | Tickets an agent has opened stay as tabs above the open item, each showing its number and subject and closed with its own close button. The tab of the open item is marked as `a11y-state-indicator` requires. The chat form of these tabs is `gap-chat-components`. |
| `comp-internal-note` | MUST | An internal note uses `components.internal-note` and is labelled "Internal note" in words, visibly and in its accessible name. |
| `comp-status-words` | MUST | Presence and live states always show their word beside the dot (the words are in the glossary), and a one-line meaning wherever the person sets the state. NEVER show a dot alone. |
| `comp-thumbs` | MUST | For thumbs feedback, the chosen thumb fills (`components.thumb-up-chosen` or `components.thumb-down-chosen`), then both are replaced by "Thanks for the feedback". |
| `comp-empty` | MUST | The Empty component is a centred icon in a circle (`components.empty-icon`), one line saying why there is nothing here, an optional second line saying what will appear or what to do, and at most one action. When to use it: the States section. |
| `comp-skeleton` | MUST | The Skeleton component is a set of `components.skeleton` blocks with the shape and height of the content that is loading, inside the card that will hold it. It does not move (`motion-never`). |
| `comp-spinner` | MUST | A spinner appears only inside a busy button (`state-loading-action`). NEVER show a spinner for a page, a card, a list or a panel. |
| `comp-rule-builder` | MUST | Rules are built as rows of field, operator and value, with a plain-English sentence above that reads the rule back. Triggers, automations, lists (views), macros and SLA policies share this one builder. |
| `comp-charts` | MUST | A chart of one series uses `components.chart-series`, shows a tooltip on hover and on focus, has a "Show as table" switch, and has no legend. More than one series: `gap-charts-multi`. |
| `comp-ai-suggestions` | MUST | AI suggestions live inside the reply box and appear when the agent asks for them. NEVER show an AI feature as a banner, a pop-up or an alert bar. |

## States

One table for every screen. Each situation has one named component; a screen that is in one of
these situations and shows anything else breaks the rule in that row.

| ID | Strength | Situation | Component | What it shows | Announced |
| --- | --- | --- | --- | --- | --- |
| `state-empty-first` | MUST | Nothing has ever been here | Empty (`comp-empty`) | Why it is empty, what will appear, and at most one action that makes the first item | Read in order; no live region |
| `state-empty-filter` | MUST | A filter or a search matches nothing | Empty (`comp-empty`) | The first line names the filter or the search text; the one action clears it | Politely, once: the first line |
| `state-loading-first` | MUST | A list, table, card or panel is loading for the first time | Skeleton (`comp-skeleton`) | Blocks in the shape of the content; the region carries `aria-busy="true"`. NEVER a spinner (`comp-spinner`) | Politely, once: "Loading" and the name of the thing |
| `state-loading-refresh` | MUST | Content already on screen is being refreshed | None: the content stays | The content that is there, with `aria-busy="true"` on its region. NEVER replace shown content with a skeleton or a spinner | Nothing |
| `state-loading-action` | MUST | A button's action is in progress | Button with a spinner | The button keeps its width; its label becomes the action in progress ("Saving…"); a spinner sits at its start; it carries `aria-busy="true"` and a second press does nothing | The new label, politely |
| `state-error-load` | MUST | Content failed to load and trying again may work | Alert bar, error (`comp-alert-bar`) | In the place of the content: what failed, and "Try again". Content that was already shown stays, with the bar above it | Assertively, once |
| `state-error-action` | MUST | An action failed (a send, a save) | Alert bar, error (`comp-alert-bar`) | Next to the control: what failed, what to do, and "Try again". What the person typed is kept. NEVER a toast (`comp-toast`) | Assertively, once |
| `state-error-field` | MUST | A field's value is not accepted | Field error (`comp-field-error`) | The message under the field | With the field, when it takes focus |
| `state-error-denied` | MUST | The person may not see this, or it no longer exists | Empty (`comp-empty`) | One line saying they cannot open it and a link back to the inbox. NEVER anything about the item itself | Read in order |
| `state-connection-lost` | MUST | The app has lost its live connection | Alert bar, warning (`comp-alert-bar`) | "Reconnecting…" in words, for as long as it lasts. NEVER leave live data on screen looking current without it | Assertively when lost; politely when back |
| `state-message-send` | MUST | A message in a thread is being sent, was sent, or failed | The message itself, with a status line | The status in words with an icon: "Sending…", then "Sent", or "Not sent" with "Try again". The text of a failed message is kept. NEVER show the state by colour or opacity alone | A failure assertively; "Sending…" and "Sent" not at all |
| `state-success` | MUST | An action worked | Alert bar, success (`comp-alert-bar`); or `comp-completed-action` on the button itself; or a toast only where `comp-toast` allows | One sentence in the past tense | Politely, once |

## Accessibility

Each rule names the WCAG 2.2 success criteria it serves and how it is checked. "Component" is a
component test; "Playwright" is an end-to-end test; "manual" is a person with a screen reader. No
rule here depends on a linter.

| ID | Strength | Rule | WCAG | Checked by |
| --- | --- | --- | --- | --- |
| `a11y-standard` | MUST | Every screen of the agent app, admin, portal, help centre and widget meets WCAG 2.2 AA, and axe reports no serious or critical violation on it in each of its states. | all AA | axe in Playwright |
| `a11y-contrast-method` | MUST | Contrast is a WCAG 2.2 ratio computed from the front matter hex. NEVER use APCA, or a contrast value taken from another design guide. | 1.4.3 | script; review |
| `a11y-contrast-text` | MUST | All text, at every size, has at least 4.5:1 against what it sits on. Only the pairs of `color-pairs` are used. | 1.4.3 | axe |
| `a11y-contrast-nontext` | MUST | The boundary of a control, an icon that carries meaning, the dot of a badge (`comp-badge`) and the focus ring each have at least 3:1 against what they sit on. | 1.4.11 | Component |
| `a11y-state-indicator` | MUST | The mark that shows a state has at least 3:1 against what it sits on. For a selected row, the current rail item and the tab of the open item (`comp-item-tabs`), that mark is a bar `sizes.state-bar` thick in `primary`; for the selected tab of `comp-tabs` it is an outline in `input`; for a switch it is the thumb. A fill listed in Colors as not reaching 3:1 is NEVER the only mark of a state. The state is also set in the accessibility tree (`aria-current`, `aria-selected`, `aria-checked`, `aria-expanded` or `aria-pressed`). | 1.4.11, 4.1.2 | Component; axe |
| `a11y-focus-ring` | MUST | Every interactive element shows `components.focus` when it has keyboard focus, at full opacity (on a tenant's brand colour the ring's colour is set by `widget-brand-contrast`). NEVER remove the outline without this ring replacing it, and NEVER let the reply box, the bottom bar or a sticky header cover the focused element. | 2.4.7, 2.4.11, 1.4.11 | Playwright |
| `a11y-keyboard` | MUST | Everything a pointer can do, a keyboard can do, in an order that follows the screen from start to end and top to bottom, with no trap. Esc closes every tooltip, menu, popover, dialog and side sheet. | 2.1.1, 2.1.2, 2.4.3 | Playwright |
| `a11y-focus-return` | MUST | When a layer closes, focus returns to the control that opened it. When the focused thing disappears (a colleague took the row), focus moves to the next one and the change is announced. Focus NEVER falls back to the top of the page. | 2.4.3 | Playwright |
| `a11y-shortcuts` | NEVER | Give a shortcut to a single character key, or to a combination the browser, a screen reader or `nav-search` already uses. Every shortcut has a modifier key. | 2.1.4 | Manual |
| `a11y-targets` | MUST | Every target is at least `sizes.target-min` in both directions, and at least `sizes.target-touch` in the rail, in the bottom bar, in the widget and everywhere below `breakpoints.md`. The target is the area that responds; a control may be drawn smaller than its target. Where it is (a button `sizes.control` high, a tab `sizes.tab-height` high), `packages/ui` extends the area that responds beyond the drawn edge, without moving anything and without overlapping a neighbour's target. | 2.5.8 | Component |
| `a11y-no-drag-only` | MUST | Anything that can be done by dragging can also be done with buttons (Move up, Move down). | 2.5.7 | Playwright |
| `a11y-names` | MUST | Every interactive element has a role and an accessible name that comes from an i18n key. The name of an icon-only control is the text of its tooltip. NEVER add `aria-label` to a control whose visible text already says it. | 4.1.2, 2.5.3 | Playwright `getByRole`; axe |
| `a11y-landmarks` | MUST | Each screen has a skip link to its main region, one `main`, a `nav` named "Main" for the rail or the bottom bar, and exactly one `h1`. Headings do not skip a level. | 2.4.1, 1.3.1 | axe |
| `a11y-live` | MUST | A change the person did not cause is announced through a live region without moving focus: politely for an arrival or a success, assertively only for an error or a lost connection. Several arrivals at once are one count ("3 new chats"), NEVER one announcement each. Typing indicators and countdowns are NEVER announced. | 4.1.3 | Playwright; manual |
| `a11y-thread` | MUST | A thread is a log (`role="log"`). The accessible name of each message starts with its sender and its time. | 1.3.1, 4.1.2 | Playwright; manual |
| `a11y-reflow` | MUST | At 320 px wide and at 200% zoom, nothing needs horizontal scrolling except a data table, and nothing is cut off when text spacing is raised to the values of WCAG 1.4.12. | 1.4.10, 1.4.4, 1.4.12 | Playwright at 320 px; manual |
| `a11y-logical-sides` | MUST | Specs and code place things at the start and the end, using logical utilities (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `border-s`, `border-e`, `text-start`, `text-end`). NEVER `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left` or `text-right`. | none | Review |
| `a11y-no-retype` | NEVER | Ask for something the person already gave in the same flow. Carry it over: a visitor's name and email go into "Create ticket" already filled. | 3.3.7 | Playwright |

## Chat widget

The widget sits on a tenant's own website, in front of visitors on phones with weak signals. It has
its own rules where it differs; every other rule of this file applies to it as written.

| ID | Strength | Rule |
| --- | --- | --- |
| `widget-stack` | MUST | The widget is Preact with its own stylesheet and its own components in `apps/widget`. It NEVER imports `@helpdesk/ui`, React, shadcn/ui or Radix. |
| `widget-tokens` | MUST | Tokens reach the widget only through `@helpdesk/ui/theme.css`, under the same names. Every colour, radius, size and shadow in its stylesheet is one of those tokens, and the four banned patterns in Do's and Don'ts apply to it. The one value that is not a token is the tenant's brand colour, which reaches the widget as a setting (`widget-brand`). |
| `widget-budget` | MUST | Everything the widget needs to show the launcher and open the panel stays under 60 KB gzipped (PRD PERF-05). Anything added for looks alone (an illustration, an icon set, an animation) is checked against that budget with frontend-dev, through the orchestrator, before a spec asks for it. |
| `widget-font` | MUST | The widget's text uses `typography.family-widget`. It NEVER downloads a font file, which keeps it inside `widget-budget` (decision 15). |
| `widget-brand` | MUST | The tenant's brand colour appears in four places in the widget and nowhere else: the launcher, the header, the visitor's own messages and the main button, which is the one primary button of a widget screen (`components.widget-launcher`, `components.widget-header`, `components.widget-message-visitor`, `components.widget-button-main`; PRD CHT-01, decision 16). When the tenant has set none, it is `primary`. Agents' messages and everything else in the widget stay neutral and use this file's tokens. NEVER derive a tint, a shade or a hover colour from the brand colour. |
| `widget-brand-contrast` | MUST | Text and icons on the brand colour take one of two values, whichever has the higher WCAG 2.2 contrast ratio with the brand colour; PRD CHT-01 names the two "white or black". The light value is `primary-foreground` and the dark value is `brand-foreground-dark` (decision 21). NEVER use `foreground` as the dark value: on some brand colours the better of the two would then fall under `a11y-contrast-text`. The focus ring of a control that sits on the brand colour takes the same value as the text. The widget settings page warns, in the PRD's words, when the brand colour has less than 3:1 against what PRD CHT-01 calls "a white page". The warning NEVER stops the admin saving the colour. |
| `widget-surfaces` | MUST | The widget's panel is `card` (`components.widget-panel`). Its thread sits on `background`, and an agent's message sits on that as `components.widget-message-agent` (decision 14, board A). A field in the widget is `components.widget-field`, in place of `components.input`. The visitor's own messages and the main button follow `widget-brand`. |
| `widget-shape` | MUST | The panel (`components.widget-panel`) uses `rounded.widget`. Message bubbles (`components.widget-bubble`), the main button (`components.widget-button-main`) and fields (`components.widget-field`) use `rounded.widget-bubble`. The launcher uses `rounded.full`. NEVER use these two widget radii in the agent app, admin or customer-side pages. |
| `widget-isolation` | MUST | The widget runs in an iframe. No style of the host page reaches it, none of its styles reaches the host page, and it NEVER moves or resizes anything on the host page (PRD PERF-05). |
| `widget-focus` | MUST | Opening the launcher moves focus into the panel. Esc closes the panel and returns focus to the launcher (PRD CHT-01). |
| `widget-rating` | MUST | The rating shows its three choices in the glossary's order, each a face with its word visible beside or under it; the word is the accessible name, and the choice made is announced (PRD CHT-12). The artwork of the faces is `gap-rating-faces`. |

## Do's and Don'ts

### Four banned code patterns

| ID | Strength | Rule |
| --- | --- | --- |
| `code-no-raw-palette` | NEVER | Use a colour utility whose name is not a colour token of this file (every class of Tailwind's built-in palette is one), or write a colour value in a class, a style or a stylesheet: a hex value, `rgb()`, `oklch()` or a CSS colour name. Use the utility of the token (`bg-primary`, `text-muted-foreground`, `bg-card`). `transparent` and `current` are not colours and are allowed. `theme.css` is the only file that holds colour values. Pairs 1, 3 and 4 show the pattern. |
| `code-no-arbitrary-values` | NEVER | Use a value in square brackets: `w-[380px]`, `rounded-[10px]`, `p-[18px]`, `text-[13px]`, `min-[1280px]:`. Use the named utility of the token. If no token fits, `doc-stop-and-ask`. |
| `code-no-manual-dark` | NEVER | Write a `dark:` variant, or choose any colour for a dark theme. Dark mode is `gap-dark-mode`; when it comes it will be a second set of token values, not classes on components. |
| `code-no-custom-z` | NEVER | Write a `z-` utility or a `z-index`: `z-10`, `z-50`, `z-[999]`. Layers come from the overlay components (dialog, side sheet, popover, tooltip, toast), which stack themselves, and from the order of elements. |

### Ten wrong and right pairs

These are the ten rules an agent is likeliest to break. A pair shows a rule; it does not add one
(`doc-precedence`). Component names, props and i18n keys in the examples are illustrative:
`packages/ui` and the screen spec give the real ones.

**1. `code-no-raw-palette`**

```tsx
// Wrong: palette colours, and the status is a hand-made pill
<span className="rounded-full bg-green-100 px-2 text-green-800">{t('ticket.status.open')}</span>
// Right: the badge variant that color-status-map names
<Badge variant="positive">{t('ticket.status.open')}</Badge>
```

**2. `code-no-arbitrary-values`**

```tsx
// Wrong: values that are not tokens
<section className="rounded-[10px] border p-[18px] text-[13px]">…</section>
// Right: the card brings its own radius, border and padding from components.card
<Card>…</Card>
```

**3. `code-no-manual-dark`**

```tsx
// Wrong: a hand-picked dark colour
<div className="bg-card dark:bg-slate-900 dark:text-slate-100">…</div>
// Right: tokens only; there is no dark theme yet
<div className="bg-card text-card-foreground">…</div>
```

**4. `code-no-custom-z`**

```tsx
// Wrong: a home-made overlay with its own layer
<div className="fixed inset-0 z-[999] bg-black/50">…</div>
// Right: the dialog stacks itself
<Dialog><DialogContent><DialogTitle>{t('ticket.delete.title')}</DialogTitle>…</DialogContent></Dialog>
```

**5. `color-never-alone`**

```tsx
// Wrong: a coloured dot is the whole message
<span className="size-badge-dot rounded-full bg-warning-dot" />
// Right: the badge brings the dot and its word
<Badge variant="warning">{t('ticket.sla.dueSoon')}</Badge>
```

**6. `a11y-state-indicator`**

```tsx
// Wrong: the selected row differs only by a fill that is 1.05:1 against the card
<li className={selected ? 'bg-accent' : undefined}>…</li>
// Right: the bar shows it, and the accessibility tree says it (components.row-selected)
<li
  aria-current={selected ? 'true' : undefined}
  className={selected ? 'border-s-3 border-primary bg-accent' : 'border-s-3 border-transparent'}
>…</li>
```

**7. `state-loading-first`**

```tsx
// Wrong: a spinner where a list will be
{isLoading && <Spinner className="mx-auto" />}
// Right: a skeleton in the shape of the rows, and the region says it is busy
<ul aria-busy={isLoading}>{isLoading ? <InboxListSkeleton rows={8} /> : rows}</ul>
```

**8. `voice-action-labels`, with `voice-sentence-case` and `voice-i18n`**

```tsx
// Wrong: hard-coded, Title Case, and it does not say what happens
<Button>Submit</Button>
<Button>Save Changes</Button>
// Right: a key whose English text is "Save changes"
<Button>{t('settings.profile.save')}</Button>
```

**9. `comp-button-one-primary`**

```tsx
// Wrong: two primary buttons in one footer
<Button>{t('common.cancel')}</Button>
<Button>{t('ticket.reply.sendAndClose')}</Button>
// Right: one primary; the other is outline
<Button variant="outline">{t('common.cancel')}</Button>
<Button>{t('ticket.reply.sendAndClose')}</Button>
```

**10. `state-error-action`**

```tsx
// Wrong: an error in a toast that is gone in four seconds
toast.error('Failed to send')
// Right: an alert bar beside the reply box that stays until it is fixed, with a way to retry
<Alert variant="error" role="alert">
  {t('chat.message.notSent')}
  <Button variant="outline" size="sm">{t('common.tryAgain')}</Button>
</Alert>
```

## Known gaps

This file does not cover the things below. If a screen needs one of them, `doc-stop-and-ask`
applies: stop, and ask the orchestrator. The third column is the only thing an agent may do in the
meantime.

| ID | Not designed or not decided | Until it is |
| --- | --- | --- |
| `gap-dark-mode` | There is no dark theme | `code-no-manual-dark` |
| `gap-hover-pressed` | Hover, pressed and disabled colours have not been designed. The shadcn defaults apply as themed (`doc-shadcn-defaults`), and their generated classes stay (`comp-generated-source`) | Do not design a hover treatment |
| `gap-scrim` | The dimmed layer behind a dialog or side sheet has no token | The shadcn default stands |
| `gap-wide-screens` | Above 1,536 px the open item takes all spare width; no maximum line length is set for the thread | Build as written |
| `gap-settings-narrow` | Settings pages below `breakpoints.lg` | Stop and ask |
| `gap-phone-status` | Where the agent's status control and account menu sit below `breakpoints.md` | The WS-09 screen spec, once approved |
| `gap-chat-components` | The chat offer bar and the pinned chat tabs (proposal 2 of ARCH-03, awaiting decision D4) | Do not build them |
| `gap-chat-alert` | The sound and the browser notification for a new chat (decision D4) | Do not build them |
| `gap-row-wait-block` | A block showing the wait time at the start of each inbox row. It was drawn on board B of the mood board and saved by decision 14 as a later proposal, to be written after the inbox is built | `inbox-row-chat` as written. Do not build it |
| `gap-notification-list` | The notification list that opens from Notifications (PRD WS-06 has no screen spec yet) | Stop and ask |
| `gap-shortcuts` | The keyboard shortcuts of each screen. Only `nav-search` is fixed here | Each screen spec gives its own map, within `a11y-shortcuts` |
| `gap-loading-timing` | How long to wait before showing a skeleton, and the shortest time to show one | Show it at once |
| `gap-charts-multi` | Charts with more than one series: there is no second series colour | Stop and ask |
| `gap-density` | A compact or comfortable setting | There is one density |
| `gap-widget-size` | The widget panel's width and height, its place on the host page and its layout below `breakpoints.md` | The CHT-01 screen spec |
| `gap-customer-header-brand` | How text and icons are chosen on a tenant's brand colour outside the widget (the header of `layout-customer-side`), and what that header does with a colour the widget settings page has warned about. Decision 16 covers the widget only | Stop and ask |
| `gap-font-loading` | What text looks like before the type family has loaded, and any character set beyond the one English needs | The framework's default; English only (`voice-i18n`) |
| `gap-rating-faces` | The artwork of the three rating faces (emoji or drawn icons); it counts against `widget-budget` | Stop and ask |
| `gap-rtl` | Right-to-left layouts are not designed at launch | `a11y-logical-sides` keeps them possible |
| `gap-format-lint` | This file has not been run through a DESIGN.md linter, so the property names in `components` (`bg`, `fg`) are unchecked. INFRA-06 (issue 213) | Nothing depends on it |

## Retired IDs

No rule that was in force has been retired: version 0.1 had no rule IDs. The IDs below were used in
the proposal of 10 Dec 2026 (`proposals/2026-12-10-design-md-v1.md`) or in the review of version
1.0, and were settled before version 1.0 took force. They are listed so that a citation in a
review can be followed, and they are never reused (`doc-ids-stable`).

| Retired ID | What it was | Settled by | Removed in version |
| --- | --- | --- | --- |
| `doc-pending-direction` | The rule for values that were waiting for the visual direction | Decision 14: direction A confirms the values of version 0.1 | 1.0 |
| `gap-direction` | The visual direction had not been chosen | Decision 14 | 1.0 |
| `gap-rail-third-name` | The name of the third rail item | Decision 17; `nav-rail-order` | 1.0 |
| `gap-theme-utilities` | `theme.css` had no utilities for the type scale and the sizes, and a focus outline at half opacity | Decision 18; "`theme.css` follows this file" | 1.0 |
| `gap-widget-font` | Whether the widget may load the product's type family | Decision 15; `widget-font` | 1.0 |
| `gap-widget-actions` | The colour of the widget's main button and of the visitor's own messages | Decision 16; `widget-brand` | 1.0 |
| `gap-brand-low-contrast` | Whether a brand colour that fails the contrast check can be saved | Decision 16; `widget-brand-contrast`. What remains is `gap-customer-header-brand` | 1.0 |
| `gap-brand-text-dark` | The dark choice of text on a tenant's brand colour had no token | Decision 21; `widget-brand-contrast` and the token `brand-foreground-dark` | 1.0 |
| `gap-widget-agent-message` | Which neutral surface an agent's message sits on in the widget | Decision 14, board A; `widget-surfaces` | 1.0 |
| `gap-badge-neutral-text` | The words of the neutral badge were stronger than board A of the mood board draws them, and no token had been chosen for them | Decision 23; `components.badge-neutral` | 1.0 |
