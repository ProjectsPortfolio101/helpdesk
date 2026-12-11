Mohsin chose direction A on 10 Dec 2026 (with Inter, and board B's wait-time row saved as a later proposal); DESIGN.md is the rulebook, this folder is the record of the choice.

# Mood board: four visual directions

ARCH-04a (issue #214). Author: product-designer, 10 Dec 2026. Status: **decided**.
Nothing here changes `DESIGN.md` or `theme.css`. These are throwaway mock-ups, not code to copy.
For any colour, size, font or component, read [`DESIGN.md`](../DESIGN.md) and `theme.css`. The values
on boards B, C and D were not chosen; they are not options and not rules.

## For Mohsin

_Kept as it was put to him before the choice. His answers are under "Four decisions" below._

**What this is.** Four ways the product could look, each on one board with the same seven parts in the
same places. Every board shows real screens from the approved stories: the shared inbox with an open
chat (WS-09, CHT-09) and the visitor's widget asking "How was this chat?" (CHT-12). All four pass the
accessibility contrast rules; the numbers are on each board.

**Start here.** The same inbox list in all four, at real size. Count the rows, and see where your eye lands.

![The same inbox list in four directions](compare/board.png)

| | In one line | What it costs |
| --- | --- | --- |
| **A. Calm, refined** | What you approved on 8 December, done as well as it can be. | It looks like many other tools. Green does six jobs, so it is everywhere. |
| **B. Distinctive: the clock** | Chat is about time, so each row leads with how long someone has waited. A typeface with character and one strong blue. | Two new fonts, a new kind of row to build and test, and a list that is loud all day. |
| **C. Warm and human** | Oat-paper tones, round shapes, faces first, and a typeface made for easy reading. | Fewest rows on screen, least of the customer's message in each row, one new font. |
| **D. Signal** (mine) | The product has no colour of its own. The only colour on screen is a customer waiting, a missed deadline, or the tenant's brand. | Plain to look at; smaller text; reverses your choice of emerald. |

**Why D is the one you may not have considered.** On 8 December the question was "which accent?".
Nobody asked "do we need one?". The agent app is the only place our colour shows: on the widget, the
portal and the help centre the tenant's colour replaces it. And inside the agent app an accent competes
with the two colours that matter, amber for "waiting" and red for "overdue".

**My recommendation: A. Runner-up: D.** The teams this is for answer customers between a dozen other
jobs. They need a tool that is comfortable and familiar more than one that is dense or striking, and A
is that, with nothing to rebuild. D is the better choice if you expect agents to live in chat all day:
it shows 11 rows where A shows 7 and needs no font. I would not choose B or C for the whole product,
but B contains the best single idea on these boards (the wait time leading the row), and it can be
added to any direction later.

**What the aesthetics-first guide changed.** I read it and counted it in (details under "How the
guide was used"). It asks for one bold thing grounded in the subject, and it names two looks as
overused: cream with terracotta, and identical rounded cards. So B spends its boldness on the clock
and nothing else, C is warm without terracotta, and I say plainly that A is the "rounded cards" look
the guide warns about. The guide is written for pages people see once; an agent sees this eight hours a day.

### Four decisions, and Mohsin's answers

All four are answered. Each question and its options are kept as they were asked; the answer follows.

**1. Which direction?**
Why it matters: every screen after this is built in it, and `DESIGN.md` version one (ARCH-04b) is being written for A now.
- A (recommended): keep the 8 December look. Cost: none; work in progress carries on.
- D (runner-up): no accent, system font, compact rows. Cost: `DESIGN.md` version one and the 20 inbox mock-ups from ARCH-03 are redone.
- B or C. Cost: as D, plus new fonts; B also needs a new row component.
- Default if you have no preference: A.

**Answer: direction A** (Mohsin, 10 Dec 2026).

**2. The font.**
Why it matters: every direction but D needs font files the repository does not have yet, and a font is a dependency you must approve.
- A: Inter, 3 files, about 72 KB. Already named in `DESIGN.md`, never added. Recommended with A.
- B: Bricolage Grotesque and JetBrains Mono, 6 files, about 133 KB.
- C: Atkinson Hyperlegible Next, 4 files, about 50 KB; its licence needs a read first.
- D: none.
- Default: the font of the direction you choose, hosted by us, never loaded from a font service in production.

**Answer: Inter, served from the app.**

**3. How far the tenant's colour goes in the widget.**
The PRD says the launcher and the header use it. The boards also use it for the visitor's own messages and the "Send rating" button.
Why it matters: it decides how much of the widget looks like the tenant and how much looks like us.
- A (recommended, as drawn): header, launcher, the visitor's messages and the main button. Cost: none beyond the existing contrast warning for pale colours.
- B: header and launcher only; messages and buttons in neutral grey. Cost: the widget looks less like the tenant's own.
- Default: as drawn.

**Answer: as drawn.** The brand colour reaches the launcher, the header, the visitor's own messages and
the main button, with white or black text, whichever contrasts more (PRD PR #224). The boards draw
white text only, so the yellow marked "fails" on each widget strip now takes black text.

**4. Keep B's clock as a later idea?**
Whichever direction you choose, the row could lead with the wait time, as B's does.
- A (recommended): yes, as a design-system proposal after the inbox is built. Cost: one new component later.
- B: no. Cost: none.
- Default: no action now.

**Answer: yes.** B's wait-time row is kept as a later proposal.

## The four boards

Each is one PNG, 1600 × 1200, built from one HTML file. Open the image for full size.

### A. Calm, refined
![Board A](a-calm-refined/board.png)

### B. Distinctive: the clock
![Board B](b-distinctive/board.png)

### C. Warm and human
![Board C](c-warm-human/board.png)

### D. Signal
![Board D](d-signal/board.png)

## Comparison

Every number is computed by a script in this folder (`colour.py`, `measure.py`) or counted on the
rendered boards; none is judged by eye. "Rows" are inbox rows fully visible in 830 px of list height
on the comparison sheet.

| Direction | Contrast | Density | Eye strain over a shift (proxies) | Brand-colour fit | Build cost | Risk |
| --- | --- | --- | --- | --- | --- | --- |
| **A. Calm, refined** | All pairs pass AA. Body text 17.8:1. Lowest text pair 5.0:1 (emerald on grey). Lowest border 3.07:1. Colour-blind closest pair ΔE 16 by text or fill (fill alone 4.1). | Rows 76 px: **7 rows**. 23 characters of a waiting customer's message. 464 px left for the chat at 1280. | Body 15 px, smallest 12 px. 57% of the screen pure white. One hue at rest (emerald), used for six things. | Canvas has a slight cool tint (chroma 2.5). Sits well with cool brands, a little cold beside warm ones. 16 px widget corners. | Lowest. Add Inter (72 KB). One fix found here: the selected tab needs a border (below). | Looks like many other tools. Green everywhere weakens green as a signal. |
| **B. Distinctive** | All pairs pass. Body 18.8:1. Lowest text pair 5.7:1. Lowest border 3.87:1. Closest pair ΔE 16 (fill alone 5.8). | Rows 64 px: **9 rows**. 32 characters of the message, but ticket subjects lose 76 px to the clock. 524 px for the chat. | Body 15 px, smallest 12 px. 40% pure white. Amber and red blocks sit on screen all day (1.3% of the screen saturated, against 0.9% in A). A characterful face for long reading is untested. | Neutral canvas (chroma 0): any brand colour sits on it. Square 8 px widget suits formal brands, not playful ones. | Highest. Two fonts (133 KB), a new row component with its own screen-reader wording, panes in place of cards, every token. | Personality can tire and date. The loudest list of the four. Most new design debt. |
| **C. Warm and human** | All pairs pass. Body 15.2:1 (softest). Lowest text pair 5.5:1. Lowest border 3.45:1. Closest pair ΔE 14 (fill alone 1.8). | Rows 84 px: **6 rows**. 12 characters of the message. 464 px for the chat. | **Lowest strain on these measures:** body 16 px, smallest 13 px, no pure white at all. | Warm canvas (chroma 4.5): flatters warm brands, clashes mildly with cool ones such as the PRD's #1F6FEB. Round 20 px widget adds our personality to the tenant's site. | Medium. One font (50 KB) and a licence check, every token, card shadows (reverses "flat"), 44 px controls. | Most scrolling on a busy morning. The typeface's slashed zero makes times and ticket numbers look technical. Plum is unusual. |
| **D. Signal** | All pairs pass. Body 17.9:1. Lowest text pair 6.5:1 (highest floor). Lowest border 3.10:1. Closest pair ΔE 14 (fill alone 6.1). | Rows 56 px: **11 rows**. 17 characters of the message (the list is 60 px narrower). **624 px for the chat.** | Body 14 px (smallest of the four), smallest 12 px. 59% pure white. No hue at rest: amber and red are the only colour (1.3% of the screen saturated, all of it "waiting"). | **Best.** Neutral canvas, no accent to compete with the tenant's. | Medium. No font. Every colour token, new sizes (rows 56, controls 32 on desktop, 44 on touch). Needs checking on Mac, Windows and Android, where the system font differs. | Plain; the product has no look of its own to market. Smaller text. Reverses the 8 December emerald. |

Notes on the measures:

- **Contrast** is the WCAG 2.2 ratio. AA needs 4.5:1 for text and 3:1 for borders, focus rings and
  whatever shows a selected state (1.4.3, 1.4.11). No pair on any board is under AA. Run
  `python3 colour.py` for all 24 pairs per direction. The boards print each ratio cut down to one
  decimal (17.85 shows as 17.8), so they never overstate; the text figures in the table are given the
  same way. "Lowest border" is the selected tab's border on its track, which has no chip on the
  boards; it comes from `colour.py` and is given to two decimals because it sits close to 3:1.
- **Colour blindness.** Status colours were simulated for protanopia, deuteranopia and tritanopia
  (Machado, Oliveira and Fernandes, 2009). A badge is a text colour on a fill. The script
  (`badge_distance` in `colour.py`) counts two badges as distinguishable if either their text colour
  or their fill differs by ΔE 10 or more (CIE76). The figure in the table and on each board is the
  larger of those two differences, for the closest pair of badges. That is a lenient rule, and the
  mark of 10 is my assumption, not a WCAG rule. On the fill alone the closest pairs are far closer.
  QA computed them on PR #222: A 4.1 (success and info, deuteranopia), B 5.8 (warning and danger,
  tritanopia), C 1.8 (danger and info, deuteranopia), D 6.1 (success and info, deuteranopia).
  Recomputed with this folder's own `colour.py` functions, the same pairs come to 4.3, 5.8, 1.5 and
  6.3; by either count none reaches 10. So fill alone does not separate every pair in any direction.
  The words and icons on each badge carry the meaning (1.4.1); colour only supports them.
- **Eye strain** cannot be measured from a mock-up. The figures are proxies: text size, how much of
  the screen is pure white (glare in a dim room) and how much is saturated colour. Nobody was tested.
- **Brand-colour fit** was judged with one tenant colour on all four widgets (#C2410C, which is no
  direction's accent) and five more on the strip under each widget, including the PRD's own #1F6FEB
  and its failing #FFFF00. White text on the tenant colour is the same in every direction; what
  differs is the tint of our neutrals and the shape of the widget.

## Recommendation

**A, calm and refined. Runner-up: D, signal.**

Mohsin chose A on 10 Dec 2026. The reasoning below is as it was written before the choice.

1. **It fits the people.** The PRD's teams have 2 to 25 agents who answer customers between other
   jobs. Comfortable type and 40 px controls serve someone who visits ten times a day better than a
   dense screen does. A shows 7 rows before scrolling; whether that is enough depends on queue
   sizes we have no data for yet.
2. **It costs nothing to keep.** ARCH-03's inbox design and `DESIGN.md` version one are both in A.
3. **Its weakness can be fixed inside it.** Emerald does six jobs (buttons, links, focus, selected
   row, active navigation, "Open"). Taking it off status ("Open" becomes a neutral badge) gives amber
   and red more room, which is D's best idea, without changing direction.

Choose **D** instead if you expect full-time chat agents with ten chats open: it shows 11 rows,
gives the conversation 160 px more width, has no font to ship, and lets "waiting" be the only colour
on screen. Its cost is 14 px text and a product with no look of its own.

I do not recommend B or C for the whole product. B's list is loud for eight hours and adds the most
to build; C shows the least per screen. But B's clock (the wait time leading each row) serves the
job "reach the oldest waiting chat" better than any badge, and it uses the same data. It is worth a
proposal later, in whichever direction wins.

## How the guide was used

The Anthropic frontend-design skill (S6 in `docs/planning/research/design-files-for-ai.md`), read at
its source on 10 Dec 2026 through a summarising reader, so the wording below is the reader's.

| What the guide says | What I did with it |
| --- | --- |
| Ground the design in "the most characteristic thing in the subject's world". | In live chat that is the waiting clock. B is built on it. |
| "Spend your boldness in one place." | B is bold in the clock only. Its tabs, buttons and panes are plain. |
| One typeface family or two, "clearly distinct", chosen on purpose. | B pairs a grotesque with a monospace for figures. C uses one family chosen for legibility. D chooses none on purpose. |
| Avoid cream with a terracotta accent, and near-black with acid green. | C is warm with a plum accent. Terracotta would also sit between amber ("due soon") and red ("overdue"). D is light, not near-black. |
| Avoid the broadsheet look and the "identical rounded cards" kit. | B uses toned panes, not hairlines. A is the rounded-cards look; I have left it so, because it is the honest baseline, and say so here. |
| Avoid all-caps labels; write in sentence case. | Every label on every board is sentence case. |
| "Where the brief sets a visual direction, follow it exactly." | The guide itself defers to a brief. It is written for pages seen once; I have applied it where it fits an all-day tool. |

## What each board contains

| Part | Where on the board | Drawn from |
| --- | --- | --- |
| 1. Name and idea | Top strip, with row height, body size, corner and fonts to ship | The brief |
| 2. Palette and contrast | Left column: 12 swatches with hex and role, 16 contrast pairs, status colours under three kinds of colour blindness | A: `DESIGN.md` v0.1; B to D: proposals |
| 3. Type | Second column, top: family, dependency note, page title, section title, body, small, code | A: `DESIGN.md` v0.1 |
| 4. Shape and depth | Second column, bottom: one card with corner, border, shadow, a focused button, a field, the spacing scale | A: `DESIGN.md` v0.1 |
| 5. Components | Third and fourth columns: three inbox rows, buttons, messages, composer, badges | WS-09 (row labels "Waiting", queue, wait; agent name; SLA badge), CHT-09 (composer, macros and articles), decision 8d ("Delete chat") |
| 6. Two crops at real scale | Bottom: the first 1161 × 462 px of the 1280 px inbox; the widget at 375 px | WS-09 (one list, All / Chats / Tickets / Ended), CHT-09 (chat tabs with unread counts, visitor panel, earlier chats), CHT-12 ("How was this chat?", Great, Okay, Not good, optional comment), CHT-01 (tenant colour) |
| 7. Borrows from | Third column, bottom: three products, what is borrowed, the date and whether the page confirmed it | Web pages read 10 Dec 2026 |

People are synthetic (`@example.com`). Tom, Aisha and Lee are the PRD's own names.

## Acceptance criteria

| Criterion (issue #214) | Where it is met |
| --- | --- |
| Four boards, each one 1600 × 1200 PNG from one HTML file, same seven parts in the same places | `a-calm-refined/`, `b-distinctive/`, `c-warm-human/`, `d-signal/`, each `board.html` and `board.png`; one generator places every part at fixed coordinates |
| Every palette shows the contrast of each text pair; every direction passes AA; status colours stay distinguishable under colour blindness | Part 2 of each board; `python3 colour.py` prints all pairs (none under AA) and the closest status pair per simulation (lowest 14, by text or fill; see the colour-blindness note) |
| README with half a page for Mohsin, boards inline, comparison table, recommendation with runner-up; new fonts flagged | This file; fonts under decision 2 and on part 3 of each board |

## Found while drawing

These are for other lanes; I have changed nothing outside this folder.

1. **Selected tab fails 3:1 in `DESIGN.md` v0.1.** A white tab on the grey track is about 1.1:1, the
   same fault as the selected row already reported. On the boards the selected tab has a border in
   the field-border colour (3.07:1 against the track). For ARCH-04b.
2. **Board A adds two things `DESIGN.md` v0.1 does not have:** the 3 px emerald bar on the selected
   row (from the ARCH-03 proposal) and a neutral "info" (decision 12, recommendation 3). Both await
   `DESIGN.md` version one.
3. **Inter is not in the repository.** `DESIGN.md` has named it since 8 December; no font file or
   package exists. It is a dependency someone must add whichever way decision 1 goes, unless D wins.
   Decided since: Inter, served from the app (decision 2).
4. **The widget cannot carry a web font.** A 50 to 130 KB font beside a 60 KB bundle makes no sense,
   so every board draws the widget in the system font. Frontend-dev should confirm.

## What I assumed

1. The navigation rail order (Inbox, Customers, Knowledge base, Reports, Settings) follows ARCH-03's
   default, which you have not yet approved; `DESIGN.md` still lists two different orders.
2. The interface says "chat", as the PRD's strings do; "conversation" stays an engineering word.
3. The tabs are All / Chats / Tickets / Ended (WS-09), not `DESIGN.md`'s Open / Later / Done.
4. The tenant colour also fills the visitor's own messages and the main widget button (decision 3).
   Since confirmed by PRD PR #224.
5. Font sizes are the Latin woff2 files as served by fonts.bunny.net on 10 Dec 2026. The mock-ups
   load fonts from there; production would host its own.
6. System font is shown as San Francisco because the boards were rendered on a Mac.
7. Of the twelve "borrows from" entries, nine were confirmed on the page on 10 Dec 2026 and three are
   from memory (Polaris, Slack, Mailchimp); each board says which.
8. Right-to-left is not designed. A screen reader was not run; nothing here claims it was.

## What I left out, and why

- **Dark mode, hover and pressed states.** Not needed to choose a direction; `DESIGN.md` reserves them.
- **Other screens** (settings, help centre, portal, emails, sign-in) and the 1024 and 768 px
  breakpoints. Those are the key screens of ARCH-04c.
- **Empty, loading, error and offline states.** They are in the ARCH-03 package and do not differ
  enough between directions to help the choice.
- **`glossary.md` and `decisions.md`.** They exist only on the unmerged ARCH-03 branch; creating them
  here would collide with it. Your choice should be recorded there once ARCH-03 merges.
- **A fifth, dark direction.** You chose light first on 8 December and nothing since has reopened it.

## Rebuilding

```sh
python3 build_boards.py   # writes the five HTML files
sh render.sh              # renders each to PNG with the installed Chrome, headless; installs nothing
python3 colour.py         # prints every contrast pair and colour-blindness distance
python3 measure.py        # prints luminance and saturated area of each inbox crop
```

`directions.py` holds the four sets of values. Edit it, not the HTML.
