# Colours and status symbols

Proposal, 11 Dec 2026 (ARCH-04b, issue #215). Owner: product-designer. Status: **decided 11 Dec 2026**.

**Mohsin chose option 2 with 1b** (decisions 22 and 23 in `docs/planning/chat-redesign-decisions.md`): the calm badge with a vivid dot, and softer words on Pending and Solved. Both are applied in `DESIGN.md` 1.0 and `theme.css`: rule `comp-badge`, tokens `accent-dot`, `warning-dot`, `secondary-dot` and `sizes.badge-dot`. One thing differs from the picture: the gap between the dot and the word is 4 px, a step of the spacing scale, where the picture draws 6 px, so a badge is 12 px wider and not 14. Everything below is kept as it was proposed and is no longer the text to follow; the palette sheet shows the 26 tokens from before the decision, and the three dot colours it added are in the second picture, under option 2. Later the same day decision 26 gave Pending and Waiting a badge of their own (`../2026-12-11-blue-purple-status/`), so the softer words of 1b are now Solved's alone and Waiting no longer shares the amber badge of Due soon.

## 1. Every colour in the product

![The 26 colour tokens DESIGN.md 1.0 had when this was proposed, before the dot tokens, grouped by job](palette.png)

26 tokens, 19 different colours, every pair that carries text at 4.5:1 or better. The picture was made before the
dot tokens and is not redrawn. `DESIGN.md` 1.0 now has 35 colour tokens and 28 different colours: these 26, the three
dot colours of decision 22, and the six colours of the Pending and Waiting badges (decision 26).

## 2. Status symbols, three ways

![Open, Pending, Solved, Due soon, Waiting and Overdue drawn three ways in an inbox](status-options.png)

| | What it means for calm direction A | New colours | Rules that change |
| --- | --- | --- | --- |
| **1. Calm, as built** | Nothing changes. Colour is a tint; the word does the work. Under red-green colour blindness Open and Overdue come closest (ΔE 16). | 0 | None. Choice 1b (softer Pending and Solved words) changes one line, `components.badge-neutral`, adds one pair to the contrast table (6.92:1) and closes `gap-badge-neutral-text`. |
| **2. Calm badge, vivid dot** | Stays calm: the fill and the word are as built, and one 8 px dot adds the colour. Same "dot and word" pattern the agent's own status already uses. The four are easier to tell apart for colour-blind agents (closest pair ΔE 25). | 3, plus `destructive` reused for the red dot | `comp-badge` and `components.badge` gain a dot; `color-status-map` names it; 3 rows added to the roles table and 1 widened; 4 pairs added to the contrast table. Each badge is 14 px wider, so a row shows about two fewer characters of the message. |
| **3. Vibrant** | Leaves direction A. A waiting queue becomes a column of solid amber, which is the "loud all day" list decision 14 turned down. A solid emerald Open looks like the main button and a solid red Overdue looks like the delete button, so the one obvious action is harder to find. | 4 | As option 2, and: all four `components.badge-*` entries, `color-accent-use`, the calm principle, and the roles of `foreground` and `primary-foreground`. White on slate (4.76:1) and white on red (4.83:1) pass with little to spare. |

In all three the word stays, so `color-never-alone` holds. Every ratio is printed under its option in the picture.

## Recommendation

**Option 2**, with the softer Pending and Solved words (1b). It is the only option that gives you more colour and
keeps the inbox calm, and it is the only one with a measured gain: colour-blind separation rises from 16 to 25.
Its honest limit: on the soft amber fill a true amber dot fails 3:1 (1.93:1), so the amber dot is a burnt orange
(`#D76F04`, 3.06:1, the thinnest margin in the set).

**Runner-up: option 1 with 1b.** No new colours, and it fixes the one thing that reads wrong today: Pending and
Solved, the two least urgent statuses, carry the strongest text in the list (16.30:1).

**Not option 3.** If you want it anyway, the colours in the picture pass AA.

**Default if you have no preference:** `DESIGN.md` 1.0 stays as written (option 1, near-black words).

## Notes

- **Geist** (the page you sent): its solid amber and red sit close to the ones in option 3. Its green is a leaf
  green, a second green beside the brand emerald, so emerald is kept. Its green, amber and grey fail as dots on
  our soft fills. Values read from the page's light theme on 11 Dec 2026.
- **Live** is not a status in `DESIGN.md` 1.0 (`inbox-row-chat`: a chat row shows "Waiting" or the agent's name),
  so no blue is proposed. `color-one-accent` also rules out an information colour.
- Assumptions: the status badge in the customer panel's recent tickets is my illustration; dark words in option 3
  use `foreground` (`#0F172A`), not pure black; the ΔE bar is a working measure, not a WCAG criterion; the type is
  the system font standing in for Inter.
- The HTML pages are throwaway documents, not code to copy.
